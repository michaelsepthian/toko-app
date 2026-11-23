package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func Stock(mux *http.ServeMux, h *handler.Stock) {
	mux.HandleFunc("GET /api/v1/stok", h.List)
	mux.HandleFunc("GET /api/v1/stok/produk", h.Products)
	mux.HandleFunc("GET /api/v1/produk/{id}/mutasi", h.Movements)
	mux.HandleFunc("POST /api/v1/produk/{id}/mutasi", middleware.Owner(h.Adjust))
	mux.HandleFunc("GET /api/v1/stok/ringkasan", middleware.Owner(h.Summary))
}
