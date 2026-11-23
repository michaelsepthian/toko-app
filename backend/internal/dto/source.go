package dto

import (
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type SourceRequest struct {
	Nama               string  `json:"nama"`
	Jenis              string  `json:"jenis"`
	NamaTokoPerusahaan *string `json:"nama_toko_perusahaan"`
	NamaKontak         *string `json:"nama_kontak"`
	NomorTelepon       *string `json:"nomor_telepon"`
	Alamat             *string `json:"alamat"`
	Catatan            *string `json:"catatan"`
	Aktif              bool    `json:"aktif"`
}

func (r SourceRequest) Input() service.SourceInput { return service.SourceInput(r) }

type SourceResponse struct {
	BaseResponse
	AuditResponse
	Nama               string  `json:"nama"`
	Jenis              string  `json:"jenis"`
	NamaTokoPerusahaan *string `json:"nama_toko_perusahaan"`
	NamaKontak         *string `json:"nama_kontak"`
	NomorTelepon       *string `json:"nomor_telepon"`
	Alamat             *string `json:"alamat"`
	Catatan            *string `json:"catatan"`
	Aktif              bool    `json:"aktif"`
}

func Source(row model.SumberPembelian) SourceResponse {
	return SourceResponse{
		BaseResponse: base(row.Base), AuditResponse: audit(row.Audit), Nama: row.Nama, Jenis: string(row.Jenis),
		NamaTokoPerusahaan: row.NamaTokoPerusahaan, NamaKontak: row.NamaKontak, NomorTelepon: row.NomorTelepon,
		Alamat: row.Alamat, Catatan: row.Catatan, Aktif: row.Aktif,
	}
}
