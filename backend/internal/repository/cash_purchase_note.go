package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"toko/backend/internal/model"
)

type CashPurchaseNoteRepository struct{ db *gorm.DB }

func (s CashPurchaseNoteRepository) CashNoteByKey(key string) (model.CatatanBelanja, error) {
	var row model.CatatanBelanja
	err := s.db.Where("idempotency_key = ?", key).Take(&row).Error
	return row, err
}

func (s CashPurchaseNoteRepository) LockCashNote(id int64) (model.CatatanBelanja, error) {
	var row model.CatatanBelanja
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, id).Error
	return row, err
}

func (s CashPurchaseNoteRepository) CreateCashNote(row *model.CatatanBelanja) error {
	return s.db.Create(row).Error
}

func (s CashPurchaseNoteRepository) CompleteCashNote(id, purchaseID, userID int64) error {
	return s.db.Model(&model.CatatanBelanja{}).Where("id = ?", id).Updates(map[string]any{
		"status": "SELESAI", "pembelian_id": purchaseID, "updated_by": userID,
	}).Error
}

func (s CashPurchaseNoteRepository) CancelCashNote(id, userID int64) error {
	return s.db.Model(&model.CatatanBelanja{}).Where("id = ?", id).Updates(cancellationUpdates(userID)).Error
}

func (s CashPurchaseNoteRepository) CancelPurchaseNotes(purchaseID, userID int64) error {
	return s.db.Model(&model.CatatanBelanja{}).Where("pembelian_id = ? AND status = 'SELESAI'", purchaseID).
		Updates(cancellationUpdates(userID)).Error
}

func (s CashPurchaseNoteRepository) ListCashNotes(date, status string, limit, offset int) ([]model.CatatanBelanja, error) {
	query := s.db.Order("id DESC").Limit(limit).Offset(offset)
	if date != "" {
		query = query.Where("tanggal = ?", date)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	rows := make([]model.CatatanBelanja, 0)
	err := query.Find(&rows).Error
	return rows, err
}
