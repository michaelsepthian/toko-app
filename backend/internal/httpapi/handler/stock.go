package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Stock struct{ Service *service.StockService }

func (h *Stock) List(w http.ResponseWriter, r *http.Request) {
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListStocks(r.Context(), limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.Stock))
}

func (h *Stock) Movements(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListMovements(r.Context(), id, limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.Movement))
}

func (h *Stock) Adjust(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var input dto.StockRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.AdjustStock(r.Context(), middleware.CurrentUser(r).ID, id, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.Movement(row))
}

func (h *Stock) Summary(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Service.StockSummary(r.Context())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.StockSummary))
}
