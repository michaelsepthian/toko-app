package handler

import (
	"context"
	"net/http"
	"time"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

func transactionHistory(r *http.Request, filterDate bool) (service.HistoryFilter, error) {
	limit, offset, err := pagination(r)
	if err != nil {
		return service.HistoryFilter{}, err
	}
	filter := service.HistoryFilter{Limit: limit, Offset: offset}
	if filterDate {
		start, end, err := historyDay(r.URL.Query().Get("tanggal"), time.Now())
		if err != nil {
			return service.HistoryFilter{}, err
		}
		filter.Start, filter.End = &start, &end
	}
	return filter, nil
}

func cancelTransaction(w http.ResponseWriter, r *http.Request, cancel func(context.Context, int64, int64, string) error) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var input dto.CancelTransactionRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	if err := cancel(r.Context(), middleware.CurrentUser(r).ID, id, input.Alasan); err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.CancelTransactionResponse{ID: id, Status: "BATAL"})
}
