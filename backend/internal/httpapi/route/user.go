package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func User(mux *http.ServeMux, h *handler.User) {
	mux.HandleFunc("GET /api/v1/pengguna", middleware.Owner(h.List))
	mux.HandleFunc("POST /api/v1/pengguna", middleware.Owner(h.Create))
	mux.HandleFunc("PUT /api/v1/pengguna/{id}", middleware.Owner(h.Update))
}
