package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"time"
	"toko/backend/internal/model"
)

type TransactionRepository struct{ db *gorm.DB }

func transactionTable(kind model.TransactionKind) (string, error) {
	if !kind.Valid() {
		return "", ErrInvalidTransactionKind
	}
	return string(kind), nil
}

// Nama tabel berasal dari enum internal yang divalidasi, bukan input HTTP.

func (s TransactionRepository) CompleteTransaction(kind model.TransactionKind, id int64) error {
	if _, err := transactionTable(kind); err != nil {
		return err
	}
	var row any = &model.Penjualan{}
	if kind == model.Purchase {
		row = &model.Pembelian{}
	}
	return s.db.Model(row).Where("id = ?", id).Update("status", model.StatusCompleted).Error
}

func (s TransactionRepository) LockTransactionStatus(kind model.TransactionKind, id int64) (model.TransactionStatus, error) {
	table, err := transactionTable(kind)
	if err != nil {
		return "", err
	}
	var row struct{ Status model.TransactionStatus }
	err = s.db.Table(table).Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", id).Take(&row).Error
	return row.Status, err
}

func (s TransactionRepository) TransactionMovements(kind model.TransactionKind, id int64) ([]model.MutasiStok, error) {
	table, err := transactionTable(kind)
	if err != nil {
		return nil, err
	}
	stockKind := model.StockSale
	if kind == model.Purchase {
		stockKind = model.StockPurchase
	}
	subquery := s.db.Table("detail_"+table).Select("id").Where(table+"_id = ?", id)
	var rows []model.MutasiStok
	err = s.db.Where("detail_"+table+"_id IN (?) AND jenis = ?", subquery, stockKind).Order("produk_id").Find(&rows).Error
	return rows, err
}

func cancellationUpdates(userID int64) map[string]any {
	return map[string]any{
		"status":                model.StatusCancelled,
		"updated_by":            userID,
		"cancel_transaction_at": gorm.Expr("CURRENT_TIMESTAMP"),
		"cancel_transaction_by": userID,
	}
}

func (s TransactionRepository) CancelTransaction(kind model.TransactionKind, id, userID int64) error {
	table, err := transactionTable(kind)
	if err != nil {
		return err
	}
	return s.db.Table(table).Where("id = ?", id).Updates(cancellationUpdates(userID)).Error
}

type HistoryFilter struct {
	Start, End    *time.Time
	Limit, Offset int
}

func historyQuery(db *gorm.DB, filter HistoryFilter) *gorm.DB {
	query := db.Order("id DESC").Limit(filter.Limit).Offset(filter.Offset)
	if filter.Start != nil && filter.End != nil {
		query = query.Where("tanggal >= ? AND tanggal < ?", *filter.Start, *filter.End)
	}
	return query
}
