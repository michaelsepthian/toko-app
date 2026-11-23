// Package repository menampung query yang dipakai berulang.
package repository

import (
	"context"
	"errors"

	"gorm.io/gorm"
)

type Store struct{ DB *gorm.DB }

// ErrNotFound menyembunyikan detail ORM dari service dan transport.
var ErrNotFound = gorm.ErrRecordNotFound

func IsNotFound(err error) bool { return errors.Is(err, ErrNotFound) }

func (s *Store) WithContext(ctx context.Context) *Store {
	return &Store{DB: s.DB.WithContext(ctx)}
}

// Semua repository dalam callback memakai koneksi transaksi yang sama.
// Service menentukan batas unit of work tanpa menerima objek GORM.
func (s *Store) Transaction(ctx context.Context, work func(*Store) error) error {
	return s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return work(&Store{DB: tx})
	})
}

func (s *Store) LockRequest(key string) error {
	return s.DB.Exec("SELECT pg_advisory_xact_lock(hashtextextended(?,0))", key).Error
}

func (s *Store) Ready(ctx context.Context) error {
	pool, err := s.DB.DB()
	if err != nil {
		return err
	}
	return pool.PingContext(ctx)
}

func (s *Store) CashPurchaseNotes() CashPurchaseNoteRepository {
	return CashPurchaseNoteRepository{db: s.DB}
}

func (s *Store) Catalog() CatalogRepository { return CatalogRepository{db: s.DB} }

func (s *Store) DailySummaries() DailySummaryRepository { return DailySummaryRepository{db: s.DB} }

func (s *Store) MasterData() MasterDataRepository { return MasterDataRepository{db: s.DB} }

func (s *Store) Payments() PaymentRepository { return PaymentRepository{db: s.DB} }

func (s *Store) Products() ProductRepository { return ProductRepository{db: s.DB} }

func (s *Store) Purchases() PurchaseRepository { return PurchaseRepository{db: s.DB} }

func (s *Store) Sales() SaleRepository { return SaleRepository{db: s.DB} }

func (s *Store) Sessions() SessionRepository { return SessionRepository{db: s.DB} }

func (s *Store) ShoppingPlans() ShoppingPlanRepository { return ShoppingPlanRepository{db: s.DB} }

func (s *Store) Sources() SourceRepository { return SourceRepository{db: s.DB} }

func (s *Store) Stock() StockRepository { return StockRepository{db: s.DB} }

func (s *Store) Transactions() TransactionRepository { return TransactionRepository{db: s.DB} }

func (s *Store) Units() UnitRepository { return UnitRepository{db: s.DB} }

func (s *Store) Users() UserRepository { return UserRepository{db: s.DB} }
