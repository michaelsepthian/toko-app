package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func Session(api, root *http.ServeMux, h *handler.Session, origin string) {
	root.HandleFunc("GET /api/v1/setup", h.Setup)
	root.HandleFunc("POST /api/v1/auth/register", middleware.AuthLimit(h.Register))
	root.HandleFunc("POST /api/v1/auth/login", middleware.AuthLimit(h.Login))
	root.HandleFunc("POST /api/v1/auth/refresh", middleware.CookieOrigin(h.Refresh, origin))
	root.HandleFunc("POST /api/v1/auth/logout", middleware.CookieOrigin(h.Logout, origin))
	api.HandleFunc("GET /api/v1/me", h.Me)
}
