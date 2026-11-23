package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func DailySummary(mux *http.ServeMux, h *handler.DailySummary) {
	mux.HandleFunc("GET /api/v1/ringkasan-harian/preview", middleware.Owner(h.Preview))
	mux.HandleFunc("GET /api/v1/ringkasan-harian", middleware.Owner(h.List))
	mux.HandleFunc("POST /api/v1/ringkasan-harian", middleware.Owner(h.Save))
	mux.HandleFunc("GET /api/v1/ringkasan-harian/{id}", middleware.Owner(h.Detail))
	mux.HandleFunc("GET /api/v1/ringkasan-harian/{id}/email", middleware.Owner(h.Email))
}
