package dto

import (
	"github.com/shopspring/decimal"
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type PaymentRequest struct {
	Jenis            string          `json:"jenis"`
	Nama             string          `json:"nama"`
	TarifPersen      decimal.Decimal `json:"tarif_persen"`
	BatasTarifPersen decimal.Decimal `json:"batas_tarif_persen"`
	TarifTetap       decimal.Decimal `json:"tarif_tetap"`
	PenanggungBiaya  string          `json:"penanggung_biaya"`
	UntukPenjualan   bool            `json:"untuk_penjualan"`
	UntukPembelian   bool            `json:"untuk_pembelian"`
	Aktif            bool            `json:"aktif"`
}

func (r PaymentRequest) Input() service.PaymentInput { return service.PaymentInput(r) }

type PaymentResponse struct {
	BaseResponse
	AuditResponse
	Jenis            string          `json:"jenis"`
	Nama             string          `json:"nama"`
	TarifPersen      decimal.Decimal `json:"tarif_persen"`
	BatasTarifPersen decimal.Decimal `json:"batas_tarif_persen"`
	TarifTetap       decimal.Decimal `json:"tarif_tetap"`
	PenanggungBiaya  string          `json:"penanggung_biaya"`
	UntukPenjualan   bool            `json:"untuk_penjualan"`
	UntukPembelian   bool            `json:"untuk_pembelian"`
	Aktif            bool            `json:"aktif"`
}

func Payment(row model.MetodePembayaran) PaymentResponse {
	return PaymentResponse{
		BaseResponse: base(row.Base), AuditResponse: audit(row.Audit), Jenis: string(row.Jenis), Nama: row.Nama,
		TarifPersen: row.TarifPersen, BatasTarifPersen: row.BatasTarifPersen, TarifTetap: row.TarifTetap, PenanggungBiaya: string(row.PenanggungBiaya),
		UntukPenjualan: row.UntukPenjualan, UntukPembelian: row.UntukPembelian, Aktif: row.Aktif,
	}
}
