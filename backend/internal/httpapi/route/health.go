package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
)

func Health(mux *http.ServeMux, h *handler.Health) {
	mux.HandleFunc("GET /healthz", h.Live)
	mux.HandleFunc("GET /readyz", h.Ready)
}
