package service

import (
	"context"
	"toko/backend/internal/apperror"
	"toko/backend/internal/model"
	"toko/backend/internal/repository"
)

// createSale memakai transaksi dan product lock milik CreateTransaction.
// Total final tetap berasal dari trigger database, bukan perhitungan frontend.
func createSale(tx *repository.Store, userID int64, header model.Header, in TransactionInput, products map[int64]model.Produk) (model.Penjualan, error) {
	record := model.Penjualan{Header: header, JumlahDibayar: in.JumlahDibayar}
	if in.TanggalPendapatan != nil {
		record.TanggalPendapatan = model.ReportDate(*in.TanggalPendapatan)
	}
	if err := tx.Sales().CreateSale(&record); err != nil {
		return record, err
	}
	// GORM tidak otomatis memuat semua hasil BEFORE trigger; baca kembali.
	if err := tx.Sales().ReloadSale(&record, false); err != nil {
		return record, err
	}
	if in.JumlahDibayar.LessThan(record.TotalTagihan) {
		return record, apperror.Invalid("Jumlah dibayar kurang dari total tagihan")
	}

	details := make([]model.DetailPenjualan, 0, len(in.Items))
	for _, item := range in.Items {
		details = append(details, model.DetailPenjualan{
			Detail: model.Detail{
				NamaProduk: products[item.ProdukID].Nama,
				ProdukID:   item.ProdukID,
				Jumlah:     item.Jumlah,
				Diskon:     item.Diskon,
			},
			PenjualanID: record.ID,
			HargaJual:   products[item.ProdukID].HargaJual,
		})
	}
	// Satu INSERT untuk seluruh detail; GORM mengisi ID dari PostgreSQL RETURNING.
	if err := tx.Sales().CreateSaleDetails(details); err != nil {
		return record, err
	}

	movements := make([]model.MutasiStok, 0, len(details))
	for i := range details {
		detail := &details[i]
		movements = append(movements, model.MutasiStok{
			ProdukID:          detail.ProdukID,
			PenggunaID:        userID,
			DetailPenjualanID: &detail.ID,
			Jenis:             "PENJUALAN",
			Perubahan:         detail.Jumlah.Neg(),
		})
	}
	if err := tx.Stock().CreateMovements(movements); err != nil {
		return record, err
	}
	if err := tx.Transactions().CompleteTransaction(model.Sale, record.ID); err != nil {
		return record, err
	}
	if err := tx.Sales().ReloadSale(&record, true); err != nil {
		return record, err
	}
	return record, nil
}

func (s *TransactionService) ListSales(ctx context.Context, filter HistoryFilter) ([]model.Penjualan, error) {
	return s.store.WithContext(ctx).Sales().ListSales(filter)
}

type SaleDetail struct {
	Sale        model.Penjualan
	CashierName string
}

func (s *TransactionService) SaleDetail(ctx context.Context, id int64) (SaleDetail, error) {
	store := s.store.WithContext(ctx)
	row, err := store.Sales().Sale(id)
	if err != nil {
		return SaleDetail{}, err
	}
	name, err := store.Users().CashierName(row.PenggunaID)
	return SaleDetail{Sale: row, CashierName: name}, err
}
