package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"toko/backend/internal/model"
)

type PaymentRepository struct{ db *gorm.DB }

func (s PaymentRepository) PaymentForUpdate(id int64) (model.MetodePembayaran, error) {
	var row model.MetodePembayaran
	err := s.db.Clauses(clause.Locking{Strength: "SHARE"}).First(&row, id).Error
	return row, err
}
