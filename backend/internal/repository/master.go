package repository

import (
	"context"
	"strings"

	"gorm.io/gorm/clause"
)

// Master hanya untuk tabel master dengan daftar kolom tulis yang eksplisit.
// Jangan gunakan abstraksi ini untuk transaksi keuangan atau perubahan stok.
type Master[M any] struct {
	Store   *Store
	Path    string
	Columns []string
}

type MasterFilter struct {
	Query, Barcode, For string
	Limit, Offset       int
}

func (m Master[M]) List(ctx context.Context, filter MasterFilter) ([]M, error) {
	query := m.Store.DB.WithContext(ctx).Model(new(M))
	if q := strings.TrimSpace(filter.Query); q != "" {
		if m.Path == "produk" {
			query = query.Where("(nama ILIKE ? OR sku ILIKE ? OR barcode ILIKE ?)", "%"+q+"%", "%"+q+"%", "%"+q+"%")
		} else {
			query = query.Where("nama ILIKE ?", "%"+q+"%")
		}
	}
	if m.Path == "produk" && filter.Barcode != "" {
		query = query.Where("barcode = ?", filter.Barcode)
	}
	if m.Path == "metode-pembayaran" {
		switch filter.For {
		case "penjualan":
			query = query.Where("aktif = true AND untuk_penjualan = true")
		case "pembelian":
			query = query.Where("aktif = true AND untuk_pembelian = true")
		}
	}
	rows := make([]M, 0)
	err := query.Order("id DESC").Limit(filter.Limit).Offset(filter.Offset).Find(&rows).Error
	return rows, err
}

func (m Master[M]) Get(ctx context.Context, id int64) (M, error) {
	var row M
	err := m.Store.DB.WithContext(ctx).First(&row, id).Error
	return row, err
}

func (m Master[M]) Create(ctx context.Context, row *M) error {
	columns := append(append([]string{}, m.Columns...), "created_by", "updated_by")
	return m.Store.DB.WithContext(ctx).Clauses(clause.Returning{}).Select(columns).Create(row).Error
}

func (m Master[M]) Update(ctx context.Context, id int64, row *M) error {
	columns := append(append([]string{}, m.Columns...), "updated_by")
	result := m.Store.DB.WithContext(ctx).Model(new(M)).Where("id = ?", id).Select(columns).Updates(row)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
