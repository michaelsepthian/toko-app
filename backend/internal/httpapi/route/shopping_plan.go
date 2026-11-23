package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func ShoppingPlan(mux *http.ServeMux, h *handler.ShoppingPlan) {
	mux.HandleFunc("GET /api/v1/rencana-belanja/sumber", h.Sources)
	mux.HandleFunc("GET /api/v1/rencana-belanja/kalender", h.Calendar)
	mux.HandleFunc("GET /api/v1/rencana-belanja", h.List)
	mux.HandleFunc("POST /api/v1/rencana-belanja", h.Create)
	mux.HandleFunc("PUT /api/v1/rencana-belanja/{id}/checklist", h.Check)
	mux.HandleFunc("POST /api/v1/rencana-belanja/pindah", middleware.Owner(h.Move))
	mux.HandleFunc("PUT /api/v1/rencana-belanja/{id}", middleware.Owner(h.Edit))
	mux.HandleFunc("POST /api/v1/rencana-belanja/{id}/hapus", middleware.Owner(h.Delete))
}
