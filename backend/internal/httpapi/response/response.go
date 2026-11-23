package response

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"toko/backend/internal/apperror"
	"toko/backend/internal/dto"
	"toko/backend/internal/repository"
)

func JSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(dto.Envelope[any]{Data: data})
}
func Error(w http.ResponseWriter, err error) {
	status, message := http.StatusInternalServerError, "Terjadi kesalahan internal"
	code := ""
	var app *apperror.Error
	var state interface{ SQLState() string }
	switch {
	case errors.As(err, &app):
		status, message = app.Status, app.Message
		code = app.Code
	case repository.IsNotFound(err):
		status, message = 404, "Data tidak ditemukan"
	case errors.As(err, &state):
		switch state.SQLState() {
		case "23505":
			status, message = 409, "Data unik sudah digunakan atau mutasi sudah tercatat"
		case "23503":
			status, message = 400, "Relasi data tidak valid"
		case "23514", "23502", "22003":
			status, message = 400, "Data tidak memenuhi aturan database"
		case "40001", "40P01":
			status, message = 409, "Transaksi bersamaan mengalami konflik; periksa status sebelum mencoba lagi"
		}
	}
	if status >= 500 {
		slog.Error("request failed", "error", err)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(dto.ErrorResponse{Error: dto.ErrorDetail{Message: message, Code: code}})
}
