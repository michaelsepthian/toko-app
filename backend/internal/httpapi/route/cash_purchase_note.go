package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func CashPurchaseNote(mux *http.ServeMux, h *handler.CashPurchaseNote) {
	mux.HandleFunc("GET /api/v1/catatan-belanja", middleware.Owner(h.List))
	mux.HandleFunc("POST /api/v1/catatan-belanja", middleware.Owner(h.Create))
	mux.HandleFunc("POST /api/v1/catatan-belanja/{id}/batal", middleware.Owner(h.Cancel))
}
