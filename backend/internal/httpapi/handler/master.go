package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Resource[R interface{ Input() I }, I, M, O any] struct {
	Service    service.MasterService[I, M]
	Output     func(M) O
	Invalidate func()
}

func (h *Resource[R, I, M, O]) List(w http.ResponseWriter, r *http.Request) {
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	filter := service.MasterFilter{Query: r.URL.Query().Get("q"), Barcode: r.URL.Query().Get("barcode"), For: r.URL.Query().Get("untuk"), Limit: limit, Offset: offset}
	rows, err := h.Service.List(r.Context(), filter)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, h.Output))
}

func (h *Resource[R, I, M, O]) Get(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.Get(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, h.Output(row))
}

func (h *Resource[R, I, M, O]) Create(w http.ResponseWriter, r *http.Request) {
	var request R
	if err := decode(w, r, &request); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.Create(r.Context(), middleware.CurrentUser(r).ID, request.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	h.Invalidate()
	response.JSON(w, http.StatusCreated, h.Output(row))
}

func (h *Resource[R, I, M, O]) Update(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var request R
	if err := decode(w, r, &request); err != nil {
		response.Error(w, err)
		return
	}
	if err := h.Service.Update(r.Context(), id, middleware.CurrentUser(r).ID, request.Input()); err != nil {
		response.Error(w, err)
		return
	}
	h.Invalidate()
	// Mutasi sudah tersimpan: invalidasi tetap berlaku jika reload gagal.
	row, err := h.Service.Get(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, h.Output(row))
}
