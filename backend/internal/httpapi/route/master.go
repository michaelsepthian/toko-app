package route

import (
	"net/http"

	"toko/backend/internal/httpapi/middleware"
)

func Master(mux *http.ServeMux, path string, h interface {
	List(http.ResponseWriter, *http.Request)
	Get(http.ResponseWriter, *http.Request)
	Create(http.ResponseWriter, *http.Request)
	Update(http.ResponseWriter, *http.Request)
}) {
	path = "/api/v1/" + path
	mux.HandleFunc("GET "+path, h.List)
	mux.HandleFunc("GET "+path+"/{id}", h.Get)
	mux.HandleFunc("POST "+path, middleware.Owner(h.Create))
	mux.HandleFunc("PUT "+path+"/{id}", middleware.Owner(h.Update))
}
