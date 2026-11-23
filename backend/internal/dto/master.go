package dto

import (
	"toko/backend/internal/service"
)

type NameRequest struct {
	Nama      string  `json:"nama"`
	Deskripsi *string `json:"deskripsi,omitempty"`
}

func (r NameRequest) Input() service.NameInput { return service.NameInput(r) }

type MasterDataResponse struct {
	Version    string             `json:"version"`
	Categories []CategoryResponse `json:"categories"`
	Units      []UnitResponse     `json:"units"`
	Payments   []PaymentResponse  `json:"payments"`
	Sources    []SourceResponse   `json:"sources"`
}

type MasterVersionResponse struct {
	Version string `json:"version"`
}
