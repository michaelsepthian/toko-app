package handler

import (
	"net/http"
	"net/url"
	"strconv"

	"toko/backend/internal/apperror"
	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/model"
)

func (h *Stock) Products(w http.ResponseWriter, r *http.Request) {
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(q["produk_id"]) == 0 || len(q["produk_id"]) > 50 {
		response.Error(w, apperror.Invalid("Kirim 1 sampai 50 ID produk"))
		return
	}
	ids := make([]int64, 0, len(q["produk_id"]))
	seen := make(map[int64]bool, len(q["produk_id"]))
	for _, raw := range q["produk_id"] {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id <= 0 {
			response.Error(w, apperror.Invalid("ID produk tidak valid"))
			return
		}
		if !seen[id] {
			ids = append(ids, id)
			seen[id] = true
		}
	}
	owner := middleware.CurrentUser(r).Peran == model.RoleOwner
	rows, err := h.Service.ProductStocks(r.Context(), ids, owner)
	if err != nil {
		response.Error(w, err)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	if owner {
		response.JSON(w, http.StatusOK, dto.Map(rows, dto.OwnerProductStock))
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.ProductStock))
}
