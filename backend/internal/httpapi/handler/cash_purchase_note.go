package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type CashPurchaseNote struct {
	Service *service.CashPurchaseNoteService
}

func (h *CashPurchaseNote) List(w http.ResponseWriter, r *http.Request) {
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListCashNotes(r.Context(), r.URL.Query().Get("tanggal"), r.URL.Query().Get("status"), limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.CashPurchaseNote))
}

func (h *CashPurchaseNote) Create(w http.ResponseWriter, r *http.Request) {
	var input dto.CashPurchaseNoteRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.CreateCashPurchaseNote(r.Context(), middleware.CurrentUser(r).ID, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.CashPurchaseNote(row))
}

func (h *CashPurchaseNote) Cancel(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	if err := h.Service.CancelCashPurchaseNote(r.Context(), middleware.CurrentUser(r).ID, id); err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.CancelCashPurchaseNoteResponse{Dibatalkan: true})
}
