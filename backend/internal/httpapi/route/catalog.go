package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
)

func Catalog(mux *http.ServeMux, h *handler.Catalog) {
	mux.HandleFunc("GET /api/v1/master-data/version", h.Version)
	mux.HandleFunc("GET /api/v1/master-data", h.MasterData)
	mux.HandleFunc("GET /api/v1/produk/popularitas", h.Popularity)
	mux.HandleFunc("GET /api/v1/katalog/produk", h.Products)
}
