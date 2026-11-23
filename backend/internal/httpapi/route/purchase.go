package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func Purchase(mux *http.ServeMux, h *handler.Purchase) {
	mux.HandleFunc("POST /api/v1/pembelian", middleware.Owner(h.Create))
	mux.HandleFunc("GET /api/v1/pembelian", middleware.Owner(h.List))
	mux.HandleFunc("GET /api/v1/pembelian/{id}", middleware.Owner(h.Detail))
	mux.HandleFunc("POST /api/v1/pembelian/{id}/batal", middleware.Owner(h.Cancel))
}
