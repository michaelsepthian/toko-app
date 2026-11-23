package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type DailySummary struct{ Service *service.DailySummaryService }

func (h *DailySummary) Preview(w http.ResponseWriter, r *http.Request) {
	snapshot, err := h.Service.PreviewDailySummary(r.Context(), r.URL.Query().Get("tanggal"))
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.DailySnapshot(snapshot))
}

func (h *DailySummary) List(w http.ResponseWriter, r *http.Request) {
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListDailySummaries(r.Context(), r.URL.Query().Get("tanggal"), limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.DailySummary))
}

func (h *DailySummary) Save(w http.ResponseWriter, r *http.Request) {
	var input dto.DailySummaryRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.SaveDailySummary(r.Context(), middleware.CurrentUser(r), input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.DailySummary(row))
}

func (h *DailySummary) Detail(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.DailySummary(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.DailySummary(row))
}

func (h *DailySummary) Email(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.DailySummary(r.Context(), id)
	if err != nil {
		response.Error(w, err)
		return
	}
	email, err := service.BuildDailySummaryEmail(row)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.DailyEmail(email))
}
