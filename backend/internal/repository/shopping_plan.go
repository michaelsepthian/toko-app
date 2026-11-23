package repository

import (
	"gorm.io/gorm"
	"time"

	"gorm.io/gorm/clause"
	"toko/backend/internal/model"
)

type ShoppingPlanRepository struct{ db *gorm.DB }

func (s ShoppingPlanRepository) ShoppingItemsByKey(key string) ([]model.RencanaBelanjaItem, error) {
	rows := make([]model.RencanaBelanjaItem, 0)
	err := s.db.Unscoped().Where("idempotency_key = ?", key).Order("urutan_input").Find(&rows).Error
	return rows, err
}

func (s ShoppingPlanRepository) CreateShoppingItems(rows []model.RencanaBelanjaItem) error {
	return s.db.Create(&rows).Error
}

func (s ShoppingPlanRepository) LockShoppingItem(id int64) (model.RencanaBelanjaItem, error) {
	var row model.RencanaBelanjaItem
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, id).Error
	return row, err
}

func (s ShoppingPlanRepository) ShoppingItem(id int64) (model.RencanaBelanjaItem, error) {
	var row model.RencanaBelanjaItem
	err := s.db.First(&row, id).Error
	return row, err
}

func (s ShoppingPlanRepository) SetShoppingChecklist(id, userID int64, at *time.Time, by *int64) error {
	return s.db.Model(&model.RencanaBelanjaItem{}).Where("id = ?", id).
		Updates(map[string]any{"dibeli_at": at, "dibeli_by": by, "updated_by": userID}).Error
}

func (s ShoppingPlanRepository) LockShoppingItems(ids []int64) ([]model.RencanaBelanjaItem, error) {
	var rows []model.RencanaBelanjaItem
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id IN ?", ids).Order("id").Find(&rows).Error
	return rows, err
}

func (s ShoppingPlanRepository) MoveShoppingItems(ids []int64, sourceID *int64, date string, userID int64) error {
	changes := map[string]any{"sumber_pembelian_id": sourceID, "updated_by": userID}
	if date != "" {
		changes["tanggal"] = date
	}
	return s.db.Model(&model.RencanaBelanjaItem{}).Where("id IN ?", ids).Updates(changes).Error
}

func (s ShoppingPlanRepository) EditShoppingItem(id, userID int64, next model.RencanaBelanjaItem) error {
	return s.db.Model(&model.RencanaBelanjaItem{}).Where("id = ?", id).Updates(map[string]any{
		"produk_id": next.ProdukID, "nama_barang": next.NamaBarang,
		"jumlah": next.Jumlah, "satuan": next.Satuan, "catatan": next.Catatan,
		"updated_by": userID,
	}).Error
}

func (s ShoppingPlanRepository) DeleteShoppingItem(id, userID int64, at time.Time) error {
	result := s.db.Model(&model.RencanaBelanjaItem{}).Where("id = ?", id).
		Updates(map[string]any{"deleted_at": at, "deleted_by": userID, "updated_by": userID})
	if result.Error == nil && result.RowsAffected == 0 {
		return ErrNotFound
	}
	return result.Error
}

type ShoppingCalendarDay struct {
	Tanggal     model.ReportDate
	TotalItem   int64
	SudahDibeli int64
}

func (s ShoppingPlanRepository) ShoppingCalendar(start, end time.Time) ([]ShoppingCalendarDay, error) {
	rows := make([]ShoppingCalendarDay, 0)
	err := s.db.Model(&model.RencanaBelanjaItem{}).
		Select("tanggal, count(*) AS total_item, count(dibeli_at) AS sudah_dibeli").
		Where("tanggal >= ? AND tanggal < ?", start.Format("2006-01-02"), end.Format("2006-01-02")).
		Group("tanggal").Order("tanggal").Scan(&rows).Error
	return rows, err
}

func (s ShoppingPlanRepository) ListShoppingItems(date string, limit, offset int) ([]model.RencanaBelanjaItem, error) {
	rows := make([]model.RencanaBelanjaItem, 0)
	err := s.db.Where("tanggal = ?", date).Order("id").Limit(limit).Offset(offset).Find(&rows).Error
	return rows, err
}

func (s ShoppingPlanRepository) ShoppingSources() ([]model.SumberPembelian, error) {
	rows := make([]model.SumberPembelian, 0)
	err := s.db.Select("id, nama, aktif").Order("nama, id").Find(&rows).Error
	return rows, err
}
