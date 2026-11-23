package repository

import (
	"gorm.io/gorm"
	"toko/backend/internal/model"
)

type SaleRepository struct{ db *gorm.DB }

func (s SaleRepository) SaleByKey(key string) (model.Penjualan, error) {
	var row model.Penjualan
	err := s.db.Preload("Detail").Where("idempotency_key = ?", key).First(&row).Error
	return row, err
}

func (s SaleRepository) CreateSale(row *model.Penjualan) error {
	return s.db.Omit("Detail").Create(row).Error
}

func (s SaleRepository) ReloadSale(row *model.Penjualan, details bool) error {
	query := s.db
	if details {
		query = query.Preload("Detail")
	}
	return query.First(row, row.ID).Error
}

func (s SaleRepository) CreateSaleDetails(rows []model.DetailPenjualan) error {
	return s.db.Create(&rows).Error
}

func (s SaleRepository) ListSales(filter HistoryFilter) ([]model.Penjualan, error) {
	rows := make([]model.Penjualan, 0)
	err := historyQuery(s.db, filter).Find(&rows).Error
	return rows, err
}

func (s SaleRepository) Sale(id int64) (model.Penjualan, error) {
	row := model.Penjualan{Header: model.Header{Base: model.Base{ID: id}}}
	err := s.ReloadSale(&row, true)
	return row, err
}
