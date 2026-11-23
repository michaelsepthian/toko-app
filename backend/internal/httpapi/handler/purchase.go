package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Purchase struct{ Service *service.TransactionService }

func (h *Purchase) Create(w http.ResponseWriter, r *http.Request) {
	var input dto.TransactionRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.CreatePurchase(r.Context(), middleware.CurrentUser(r).ID, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.Purchase(row))
}

func (h *Purchase) List(w http.ResponseWriter, r *http.Request) {
	filter, err := transactionHistory(r, r.URL.Query().Has("tanggal"))
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListPurchases(r.Context(), filter)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.Purchase))
}

func (h *Purchase) Detail(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.PurchaseDetail(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Purchase(row))
}

func (h *Purchase) Cancel(w http.ResponseWriter, r *http.Request) {
	cancelTransaction(w, r, h.Service.CancelPurchase)
}
