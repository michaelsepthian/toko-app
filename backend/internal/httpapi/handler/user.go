package handler

import (
	"net/http"

	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type User struct{ Service *service.UserService }

func (h *User) List(w http.ResponseWriter, r *http.Request) {
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListUsers(r.Context(), limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.User))
}

func (h *User) Create(w http.ResponseWriter, r *http.Request) {
	var input dto.CreateUserRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	user, err := h.Service.CreateUser(r.Context(), input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.User(user))
}

func (h *User) Update(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var input dto.UpdateUserRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	user, err := h.Service.UpdateUser(r.Context(), middleware.CurrentUser(r).ID, id, input.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.User(user))
}
