package handler

import (
	"context"
	"fmt"
	"net/http"
	"sync"
	"time"

	"toko/backend/internal/config"
	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type masterData struct {
	Version    string                   `json:"version"`
	Categories []model.Kategori         `json:"categories"`
	Units      []model.Satuan           `json:"units"`
	Payments   []model.MetodePembayaran `json:"payments"`
	Sources    []model.SumberPembelian  `json:"sources"`
}

// Satu cache per proses API. Snapshot tidak diubah setelah dipublikasikan.
// Mutex juga menggabungkan permintaan serentak saat cache masih kosong.
type catalogCache struct {
	mu       sync.Mutex
	epoch    string
	revision uint64
	value    *masterData
	load     func(context.Context) (masterData, error)
}

func newCatalogCache(load func(context.Context) (masterData, error)) *catalogCache {
	return &catalogCache{epoch: fmt.Sprint(time.Now().UnixNano()), load: load}
}
func (c *catalogCache) versionLocked() string { return fmt.Sprintf("%s-%d", c.epoch, c.revision) }
func (c *catalogCache) version() string       { c.mu.Lock(); defer c.mu.Unlock(); return c.versionLocked() }
func (c *catalogCache) invalidate()           { c.mu.Lock(); defer c.mu.Unlock(); c.revision++; c.value = nil }
func (c *catalogCache) get(ctx context.Context) (masterData, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.value == nil {
		value, err := c.load(ctx)
		if err != nil {
			return masterData{}, err
		}
		value.Version = c.versionLocked()
		c.value = &value
	}
	return *c.value, nil
}
func (data masterData) forUser(owner bool) masterData {
	if !owner {
		data.Sources = []model.SumberPembelian{}
	}
	return data
}

type Catalog struct {
	service  *service.CatalogService
	master   *catalogCache
	products productPageCache
}

func NewCatalog(svc *service.CatalogService, ttl time.Duration) *Catalog {
	if ttl <= 0 {
		ttl = config.DefaultProductCacheTTL
	}
	cache := newCatalogCache(func(ctx context.Context) (masterData, error) {
		data, err := svc.MasterData(ctx)
		return masterData{Categories: data.Categories, Units: data.Units, Payments: data.Payments, Sources: data.Sources}, err
	})
	return &Catalog{service: svc, master: cache, products: productPageCache{ttl: ttl}}
}

func (h *Catalog) Invalidate() { h.master.invalidate() }

func (h *Catalog) Version(w http.ResponseWriter, r *http.Request) {
	response.JSON(w, http.StatusOK, dto.MasterVersionResponse{Version: h.master.version()})
}

func (h *Catalog) MasterData(w http.ResponseWriter, r *http.Request) {
	// Muat ulang eksplisit juga mendukung perubahan langsung melalui SQL Editor.
	if r.URL.Query().Get("refresh") == "true" {
		h.master.invalidate()
	}
	data, err := h.master.get(r.Context())
	if err != nil {
		response.Error(w, err)
		return
	}
	data = data.forUser(middleware.CurrentUser(r).Peran == model.RoleOwner)
	response.JSON(w, http.StatusOK, dto.MasterDataResponse{Version: data.Version, Categories: dto.Map(data.Categories, dto.Category),
		Units: dto.Map(data.Units, dto.Unit), Payments: dto.Map(data.Payments, dto.Payment), Sources: dto.Map(data.Sources, dto.Source)})
}

func (h *Catalog) Popularity(w http.ResponseWriter, r *http.Request) {
	rows, err := h.service.ProductPopularity(r.Context())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, func(row service.ProductPopularity) dto.ProductPopularityResponse {
		return dto.ProductPopularityResponse{ProdukID: row.ProdukID, Transaksi: row.Transaksi}
	}))
}
