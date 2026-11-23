package dto

import ()

type ProductPageResponse struct {
	Items           []ProductResponse `json:"items"`
	HasNext         bool              `json:"has_next"`
	NextCursor      *string           `json:"next_cursor"`
	Version         string            `json:"version"`
	CacheTTLSeconds int64             `json:"cache_ttl_seconds"`
}

type ProductPopularityResponse struct {
	ProdukID  int64 `json:"produk_id"`
	Transaksi int64 `json:"transaksi"`
}
