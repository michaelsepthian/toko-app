package service

import (
	"context"
	"strings"

	"github.com/shopspring/decimal"
	"toko/backend/internal/apperror"
	"toko/backend/internal/model"
	"toko/backend/internal/repository"
)

type QuickProductInput struct {
	Nama, Barcode  string
	KategoriID     int64
	SatuanID       int64
	HargaBeliAcuan *decimal.Decimal
	StokAwal       decimal.Decimal
	IdempotencyKey string
}

func (s *MasterDataService) CreateQuickProduct(ctx context.Context, userID int64, in QuickProductInput) (model.Produk, error) {
	in.Nama = strings.TrimSpace(in.Nama)
	in.Barcode = strings.TrimSpace(in.Barcode)
	in.IdempotencyKey = strings.ToLower(in.IdempotencyKey)
	if in.Barcode == "" {
		return model.Produk{}, apperror.Invalid("Barcode wajib diisi")
	}
	if !uuidPattern.MatchString(in.IdempotencyKey) {
		return model.Produk{}, apperror.Invalid("Idempotency key harus UUID")
	}
	if !in.StokAwal.IsZero() && !Quantity(in.StokAwal) {
		return model.Produk{}, apperror.Invalid("Stok awal harus nol atau positif dengan maksimal 3 desimal")
	}
	hargaJualTerisi := false
	row, err := buildProduct(ProductInput{
		Nama: in.Nama, Barcode: &in.Barcode, KategoriID: in.KategoriID, SatuanID: in.SatuanID,
		SKU: "PRD-" + in.IdempotencyKey, Aktif: true, HargaJualTerisi: &hargaJualTerisi,
		HargaBeliAcuan: in.HargaBeliAcuan,
	}, userID)
	if err != nil {
		return row, err
	}
	hash := digest(in)
	row.QuickCreateKey = &in.IdempotencyKey
	row.QuickCreateHash = &hash
	err = s.store.Transaction(ctx, func(tx *repository.Store) error {
		if err := tx.LockRequest("produk:" + in.IdempotencyKey); err != nil {
			return err
		}
		products := repository.NewProductMaster(tx)
		existing, err := products.ByQuickCreateKey(ctx, in.IdempotencyKey)
		if err == nil {
			if existing.CreatedBy == nil || *existing.CreatedBy != userID || existing.QuickCreateHash == nil || *existing.QuickCreateHash != hash {
				return apperror.Conflict("Idempotency key sudah digunakan untuk request lain")
			}
			row = existing
			return nil
		}
		if !repository.IsNotFound(err) {
			return err
		}
		if err := products.Create(ctx, &row); err != nil {
			if repository.IsDuplicateProductBarcode(err) {
				return apperror.Conflict("Barcode sudah digunakan produk lain")
			}
			return err
		}
		if in.StokAwal.IsZero() {
			return nil
		}
		note := "Stok awal saat tambah produk"
		return tx.Stock().CreateMovement(&model.MutasiStok{
			ProdukID: row.ID, PenggunaID: userID, Jenis: model.StockInitial,
			Perubahan: in.StokAwal, Catatan: &note,
		})
	})
	return row, err
}
