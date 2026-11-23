package dto

import (
	"toko/backend/internal/model"
)

type CategoryResponse struct {
	BaseResponse
	AuditResponse
	Nama      string  `json:"nama"`
	Deskripsi *string `json:"deskripsi"`
}

func Category(row model.Kategori) CategoryResponse {
	return CategoryResponse{BaseResponse: base(row.Base), AuditResponse: audit(row.Audit), Nama: row.Nama, Deskripsi: row.Deskripsi}
}
