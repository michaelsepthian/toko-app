package handler

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	"toko/backend/internal/apperror"
)

func decode(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if err := d.Decode(dst); err != nil {
		return apperror.Invalid("Body JSON tidak valid atau berisi field yang tidak diizinkan")
	}
	if err := d.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return apperror.Invalid("Body hanya boleh berisi satu objek JSON")
	}
	return nil
}
func pathID(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return 0, apperror.Invalid("ID harus bilangan bulat positif")
	}
	return id, nil
}
func pagination(r *http.Request) (int, int, error) {
	limit, offset := 20, 0
	var err error
	if value := r.URL.Query().Get("limit"); value != "" {
		limit, err = strconv.Atoi(value)
		if err != nil {
			return 0, 0, apperror.Invalid("Limit tidak valid")
		}
	}
	if value := r.URL.Query().Get("offset"); value != "" {
		offset, err = strconv.Atoi(value)
		if err != nil {
			return 0, 0, apperror.Invalid("Offset tidak valid")
		}
	}
	if limit < 1 || limit > 100 || offset < 0 || offset > 1000000 {
		return 0, 0, apperror.Invalid("Limit harus 1–100 dan offset 0–1000000")
	}
	return limit, offset, nil
}
