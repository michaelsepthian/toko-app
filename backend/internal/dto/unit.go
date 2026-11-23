package dto

import (
	"toko/backend/internal/model"
)

type UnitResponse struct {
	BaseResponse
	AuditResponse
	Nama string `json:"nama"`
}

func Unit(row model.Satuan) UnitResponse {
	return UnitResponse{BaseResponse: base(row.Base), AuditResponse: audit(row.Audit), Nama: row.Nama}
}
