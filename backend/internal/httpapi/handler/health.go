package handler

import (
	"net/http"
	"toko/backend/internal/dto"

	"toko/backend/internal/apperror"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type Health struct{ Service *service.HealthService }

func (h *Health) Live(w http.ResponseWriter, r *http.Request) {
	response.JSON(w, http.StatusOK, dto.HealthResponse{Status: "ok"})
}

func (h *Health) Ready(w http.ResponseWriter, r *http.Request) {
	if err := h.Service.Ready(r.Context()); err != nil {
		response.Error(w, &apperror.Error{Status: 503, Message: "Database belum siap"})
		return
	}
	response.JSON(w, http.StatusOK, dto.HealthResponse{Status: "ready"})
}
