package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Product struct {
	Service    *service.CatalogService
	Master     *service.MasterDataService
	Invalidate func()
}

func (h *Product) CreateQuick(w http.ResponseWriter, r *http.Request) {
	var input dto.QuickProductRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Master.CreateQuickProduct(r.Context(), middleware.CurrentUser(r).ID, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	h.Invalidate()
	response.JSON(w, http.StatusCreated, dto.Product(row))
}

func (h *Product) SetFavorite(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var input dto.ProductFavoriteRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.SetProductFavorite(r.Context(), id, middleware.CurrentUser(r).ID, input.IsFavorit)
	if err != nil {
		response.Error(w, err)
		return
	}
	h.Invalidate()
	response.JSON(w, http.StatusOK, dto.Product(row))
}

func (h *Product) UpdatePrices(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var input dto.ProductPricesRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.UpdateProductPrices(r.Context(), id, middleware.CurrentUser(r).ID, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	h.Invalidate()
	response.JSON(w, http.StatusOK, dto.Product(row))
}
