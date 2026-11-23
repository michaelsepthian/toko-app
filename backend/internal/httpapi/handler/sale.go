package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Sale struct{ Service *service.TransactionService }

func (h *Sale) Create(w http.ResponseWriter, r *http.Request) {
	var input dto.TransactionRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.CreateSale(r.Context(), middleware.CurrentUser(r).ID, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.Sale(row))
}

func (h *Sale) List(w http.ResponseWriter, r *http.Request) {
	filter, err := transactionHistory(r, true)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListSales(r.Context(), filter)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.Sale))
}

func (h *Sale) Detail(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.SaleDetail(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.SaleDetailResponse{SaleResponse: dto.Sale(row.Sale), NamaKasir: row.CashierName})
}

func (h *Sale) Cancel(w http.ResponseWriter, r *http.Request) {
	cancelTransaction(w, r, h.Service.CancelSale)
}
