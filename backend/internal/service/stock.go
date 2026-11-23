package service

import (
	"context"
	"strings"

	"github.com/shopspring/decimal"
	"toko/backend/internal/apperror"
	"toko/backend/internal/model"
	"toko/backend/internal/repository"
)

type StockService struct{ store *repository.Store }

func NewStockService(store *repository.Store) *StockService {
	return &StockService{store: store}
}

type StockInput struct {
	Jenis     string          `json:"jenis"`
	Perubahan decimal.Decimal `json:"perubahan"`
	Catatan   string          `json:"catatan"`
}

func (s *StockService) AdjustStock(ctx context.Context, userID, productID int64, in StockInput) (model.MutasiStok, error) {
	var result model.MutasiStok
	kind := model.StockKind(in.Jenis)
	if (kind != model.StockInitial && kind != model.StockAdjustment) || !Quantity(in.Perubahan.Abs()) || strings.TrimSpace(in.Catatan) == "" || (kind == model.StockInitial && in.Perubahan.IsNegative()) {
		return result, apperror.Invalid("Jenis AWAL/PENYESUAIAN, perubahan bukan nol maksimal 3 desimal, dan catatan wajib")
	}
	err := s.store.Transaction(ctx, func(tx *repository.Store) error {
		products, err := tx.Products().LockProducts([]int64{productID})
		if err != nil {
			return err
		}
		if len(products) != 1 {
			return repository.ErrNotFound
		}
		if !products[0].Aktif {
			return apperror.Invalid("Produk tidak aktif")
		}
		stock, err := tx.Stock().Stock(productID)
		if err != nil {
			return err
		}
		if stock.Add(in.Perubahan).IsNegative() {
			return apperror.Conflict("Penyesuaian menghasilkan stok negatif")
		}
		result = model.MutasiStok{
			ProdukID:   productID,
			PenggunaID: userID,
			Jenis:      kind,
			Perubahan:  in.Perubahan,
			Catatan:    &in.Catatan,
		}
		return tx.Stock().CreateMovement(&result)
	})
	return result, err
}

type StockRow = repository.StockRow

type ProductStockRow = repository.ProductStockRow

func (s *StockService) ProductStocks(ctx context.Context, ids []int64, includeCost bool) ([]ProductStockRow, error) {
	return s.store.WithContext(ctx).Stock().Products(ids, includeCost)
}

func (s *StockService) ListStocks(ctx context.Context, limit, offset int) ([]StockRow, error) {
	return s.store.WithContext(ctx).Stock().ListStocks(limit, offset)
}

func (s *StockService) StockSummary(ctx context.Context) ([]StockRow, error) {
	return s.store.WithContext(ctx).Stock().StockSummary()
}

func (s *StockService) ListMovements(ctx context.Context, id int64, limit, offset int) ([]model.MutasiStok, error) {
	return s.store.WithContext(ctx).Stock().ListMovements(id, limit, offset)
}
