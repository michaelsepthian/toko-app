package dto

import (
	"github.com/shopspring/decimal"
	"toko/backend/internal/model"
)

type PurchaseItemResponse struct {
	TransactionItemResponse
	PembelianID int64           `json:"pembelian_id"`
	HargaBeli   decimal.Decimal `json:"harga_beli"`
}

type PurchaseResponse struct {
	TransactionHeaderResponse
	SumberPembelianID *int64                 `json:"sumber_pembelian_id"`
	NomorNota         *string                `json:"nomor_nota"`
	TotalPembayaran   decimal.Decimal        `json:"total_pembayaran"`
	Detail            []PurchaseItemResponse `json:"detail"`
}

func Purchase(row model.Pembelian) PurchaseResponse {
	return PurchaseResponse{
		TransactionHeaderResponse: header(row.Header), SumberPembelianID: row.SumberPembelianID,
		NomorNota: row.NomorNota, TotalPembayaran: row.TotalPembayaran,
		Detail: Map(row.Detail, func(d model.DetailPembelian) PurchaseItemResponse {
			return PurchaseItemResponse{TransactionItemResponse: item(d.Detail), PembelianID: d.PembelianID, HargaBeli: d.HargaBeli}
		}),
	}
}
