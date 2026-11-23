package dto

import (
	"github.com/shopspring/decimal"
	"toko/backend/internal/model"
)

type SaleItemResponse struct {
	TransactionItemResponse
	PenjualanID int64           `json:"penjualan_id"`
	HargaJual   decimal.Decimal `json:"harga_jual"`
}

type SaleResponse struct {
	TransactionHeaderResponse
	TanggalPendapatan string             `json:"tanggal_pendapatan"`
	PenanggungBiaya   string             `json:"penanggung_biaya"`
	TotalTagihan      decimal.Decimal    `json:"total_tagihan"`
	JumlahDibayar     decimal.Decimal    `json:"jumlah_dibayar"`
	Kembalian         decimal.Decimal    `json:"kembalian"`
	Detail            []SaleItemResponse `json:"detail"`
}

func Sale(row model.Penjualan) SaleResponse {
	return SaleResponse{
		TransactionHeaderResponse: header(row.Header), TanggalPendapatan: string(row.TanggalPendapatan),
		PenanggungBiaya: string(row.PenanggungBiaya), TotalTagihan: row.TotalTagihan, JumlahDibayar: row.JumlahDibayar, Kembalian: row.Kembalian,
		Detail: Map(row.Detail, func(d model.DetailPenjualan) SaleItemResponse {
			return SaleItemResponse{TransactionItemResponse: item(d.Detail), PenjualanID: d.PenjualanID, HargaJual: d.HargaJual}
		}),
	}
}

type SaleDetailResponse struct {
	SaleResponse
	NamaKasir string `json:"nama_kasir"`
}
