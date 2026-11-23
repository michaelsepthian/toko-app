package repository

import (
	"context"
	"database/sql"
	"gorm.io/gorm"
	"toko/backend/internal/model"
)

type MasterDataRepository struct{ db *gorm.DB }

type MasterData struct {
	Categories []model.Kategori
	Units      []model.Satuan
	Payments   []model.MetodePembayaran
	Sources    []model.SumberPembelian
}

func (s MasterDataRepository) MasterData(ctx context.Context) (MasterData, error) {
	data := MasterData{Categories: []model.Kategori{}, Units: []model.Satuan{}, Payments: []model.MetodePembayaran{}, Sources: []model.SumberPembelian{}}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, rows := range []any{&data.Categories, &data.Units, &data.Payments, &data.Sources} {
			if err := tx.Order("id DESC").Find(rows).Error; err != nil {
				return err
			}
		}
		return nil
	}, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	return data, err
}
