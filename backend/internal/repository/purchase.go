package repository

import (
	"gorm.io/gorm"
	"toko/backend/internal/model"
)

type PurchaseRepository struct{ db *gorm.DB }

func (s PurchaseRepository) PurchaseByKey(key string) (model.Pembelian, error) {
	var row model.Pembelian
	err := s.db.Preload("Detail").Where("idempotency_key = ?", key).First(&row).Error
	return row, err
}

func (s PurchaseRepository) CreatePurchase(row *model.Pembelian) error {
	return s.db.Omit("Detail").Create(row).Error
}

func (s PurchaseRepository) ReloadPurchase(row *model.Pembelian) error {
	return s.db.Preload("Detail").First(row, row.ID).Error
}

func (s PurchaseRepository) CreatePurchaseDetails(rows []model.DetailPembelian) error {
	return s.db.Create(&rows).Error
}

func (s PurchaseRepository) ListPurchases(filter HistoryFilter) ([]model.Pembelian, error) {
	rows := make([]model.Pembelian, 0)
	err := historyQuery(s.db, filter).Find(&rows).Error
	return rows, err
}

func (s PurchaseRepository) Purchase(id int64) (model.Pembelian, error) {
	row := model.Pembelian{Header: model.Header{Base: model.Base{ID: id}}}
	err := s.ReloadPurchase(&row)
	return row, err
}
