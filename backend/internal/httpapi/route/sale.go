package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func Sale(mux *http.ServeMux, h *handler.Sale) {
	mux.HandleFunc("POST /api/v1/penjualan", h.Create)
	mux.HandleFunc("GET /api/v1/penjualan", h.List)
	mux.HandleFunc("GET /api/v1/penjualan/{id}", h.Detail)
	mux.HandleFunc("POST /api/v1/penjualan/{id}/batal", middleware.Owner(h.Cancel))
}
