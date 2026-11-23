package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"toko/backend/internal/model"
)

type SourceRepository struct{ db *gorm.DB }

func (s SourceRepository) Source(id int64) (model.SumberPembelian, error) {
	var row model.SumberPembelian
	err := s.db.First(&row, id).Error
	return row, err
}

func (s SourceRepository) ActiveSource(id int64) (model.SumberPembelian, error) {
	var row model.SumberPembelian
	err := s.db.Clauses(clause.Locking{Strength: "SHARE"}).Where("id = ? AND aktif = true", id).Take(&row).Error
	return row, err
}
