package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"toko/backend/internal/model"
)

type ProductRepository struct{ db *gorm.DB }

func (s ProductRepository) SetProductFavorite(id, userID int64, favorite bool) (model.Produk, error) {
	var row model.Produk
	result := s.db.Model(&row).Clauses(clause.Returning{}).Where("id = ?", id).
		Updates(map[string]any{"is_favorit": favorite, "updated_by": userID})
	if result.Error == nil && result.RowsAffected == 0 {
		return row, ErrNotFound
	}
	return row, result.Error
}

func (s ProductRepository) UpdatePrices(id, userID int64, prices model.Produk, updateSale bool) (model.Produk, error) {
	updates := map[string]any{"updated_by": userID}
	if prices.UbahHargaBeliAcuan {
		updates["harga_beli_acuan"] = prices.HargaBeliAcuan
	}
	if updateSale {
		updates["harga_jual"] = prices.HargaJual
		updates["harga_jual_belum_diisi"] = prices.HargaJualBelumDiisi
	}
	var row model.Produk
	result := s.db.Model(&row).Clauses(clause.Returning{}).Where("id = ?", id).Updates(updates)
	if result.Error == nil && result.RowsAffected == 0 {
		return row, ErrNotFound
	}
	return row, result.Error
}

type ProductPopularity struct{ ProdukID, Transaksi int64 }

func (s ProductRepository) ProductPopularity() ([]ProductPopularity, error) {
	rows := make([]ProductPopularity, 0)
	err := s.db.Raw(`SELECT d.produk_id, COUNT(DISTINCT d.penjualan_id) AS transaksi
FROM public.detail_penjualan d JOIN public.penjualan p ON p.id = d.penjualan_id
WHERE p.status = 'SELESAI' GROUP BY d.produk_id`).Scan(&rows).Error
	return rows, err
}

func (s ProductRepository) ActiveProduct(id int64) (model.Produk, error) {
	var row model.Produk
	err := s.db.Clauses(clause.Locking{Strength: "SHARE"}).Where("id = ? AND aktif = true", id).Take(&row).Error
	return row, err
}

// Semua penulis stok harus mengunci produk lebih dahulu, dalam urutan ID yang sama.
// Lock header/produk hidup sampai callback Transaction selesai (COMMIT/ROLLBACK).
func (s ProductRepository) LockProducts(ids []int64) ([]model.Produk, error) {
	var products []model.Produk
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id IN ?", ids).Order("id").Find(&products).Error
	return products, err
}
