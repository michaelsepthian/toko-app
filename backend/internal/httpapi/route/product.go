package route

import (
	"net/http"

	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
)

func Product(mux *http.ServeMux, h *handler.Product) {
	mux.HandleFunc("POST /api/v1/produk/cepat", middleware.Owner(h.CreateQuick))
	mux.HandleFunc("PUT /api/v1/produk/{id}/favorit", middleware.Owner(h.SetFavorite))
	mux.HandleFunc("PUT /api/v1/produk/{id}/harga", middleware.Owner(h.UpdatePrices))
}
