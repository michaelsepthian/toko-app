package repository

import (
	"gorm.io/gorm"
	"toko/backend/internal/model"
)

type UnitRepository struct{ db *gorm.DB }

func (s UnitRepository) Unit(id int64) (model.Satuan, error) {
	var row model.Satuan
	err := s.db.First(&row, id).Error
	return row, err
}
