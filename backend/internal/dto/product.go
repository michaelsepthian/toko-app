package dto

import (
	"encoding/json"

	"github.com/shopspring/decimal"
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type ProductRequest struct {
	KategoriID      int64               `json:"kategori_id"`
	SatuanID        int64               `json:"satuan_id"`
	SKU             string              `json:"sku"`
	Barcode         *string             `json:"barcode"`
	Nama            string              `json:"nama"`
	HargaJual       decimal.Decimal     `json:"harga_jual"`
	StokMinimum     decimal.Decimal     `json:"stok_minimum"`
	Aktif           bool                `json:"aktif"`
	IsFavorit       bool                `json:"is_favorit"`
	HargaJualTerisi *bool               `json:"harga_jual_terisi"`
	HargaBeliAcuan  optionalProductCost `json:"harga_beli_acuan"`
}

type optionalProductCost struct {
	supplied bool
	value    *decimal.Decimal
}

func (c *optionalProductCost) UnmarshalJSON(data []byte) error {
	c.supplied = true
	return json.Unmarshal(data, &c.value)
}

func (r ProductRequest) Input() service.ProductInput {
	return service.ProductInput{
		KategoriID: r.KategoriID, SatuanID: r.SatuanID, SKU: r.SKU, Barcode: r.Barcode,
		Nama: r.Nama, HargaJual: r.HargaJual, StokMinimum: r.StokMinimum, Aktif: r.Aktif, IsFavorit: r.IsFavorit,
		HargaJualTerisi: r.HargaJualTerisi, HargaBeliAcuan: r.HargaBeliAcuan.value,
		UbahHargaBeliAcuan: r.HargaBeliAcuan.supplied,
	}
}

type ProductResponse struct {
	BaseResponse
	AuditResponse
	KategoriID      int64           `json:"kategori_id"`
	SatuanID        int64           `json:"satuan_id"`
	SKU             string          `json:"sku"`
	Barcode         *string         `json:"barcode"`
	Nama            string          `json:"nama"`
	HargaJual       decimal.Decimal `json:"harga_jual"`
	HargaJualTerisi *bool           `json:"harga_jual_terisi,omitempty"`
	StokMinimum     decimal.Decimal `json:"stok_minimum"`
	Aktif           bool            `json:"aktif"`
	IsFavorit       bool            `json:"is_favorit"`
}

func Product(row model.Produk) ProductResponse {
	var ready *bool
	if row.HargaJualBelumDiisi {
		value := false
		ready = &value
	}
	return ProductResponse{
		BaseResponse: base(row.Base), AuditResponse: audit(row.Audit),
		KategoriID: row.KategoriID, SatuanID: row.SatuanID, SKU: row.SKU, Barcode: row.Barcode,
		Nama: row.Nama, HargaJual: row.HargaJual, HargaJualTerisi: ready,
		StokMinimum: row.StokMinimum, Aktif: row.Aktif, IsFavorit: row.IsFavorit,
	}
}

type ProductFavoriteRequest struct {
	IsFavorit *bool `json:"is_favorit"`
}

type ProductPricesRequest struct {
	HargaBeliAcuan optionalProductCost `json:"harga_beli_acuan"`
	HargaJual      optionalProductCost `json:"harga_jual"`
}

func (r ProductPricesRequest) Input() service.ProductPricesInput {
	return service.ProductPricesInput{
		HargaBeliAcuan: r.HargaBeliAcuan.value, UbahHargaBeliAcuan: r.HargaBeliAcuan.supplied,
		HargaJual: r.HargaJual.value, UbahHargaJual: r.HargaJual.supplied,
	}
}

type QuickProductRequest struct {
	Nama           string           `json:"nama"`
	Barcode        string           `json:"barcode"`
	KategoriID     int64            `json:"kategori_id"`
	SatuanID       int64            `json:"satuan_id"`
	HargaBeliAcuan *decimal.Decimal `json:"harga_beli_acuan"`
	StokAwal       decimal.Decimal  `json:"stok_awal"`
	IdempotencyKey string           `json:"idempotency_key"`
}

func (r QuickProductRequest) Input() service.QuickProductInput { return service.QuickProductInput(r) }
