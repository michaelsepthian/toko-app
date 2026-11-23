package handler

import (
	"net/http"

	"toko/backend/internal/apperror"
	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

type ShoppingPlan struct{ Service *service.ShoppingPlanService }

func (h *ShoppingPlan) Sources(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Service.ShoppingSources(r.Context())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.ShoppingSource))
}

func (h *ShoppingPlan) Calendar(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Service.ShoppingCalendar(r.Context(), r.URL.Query().Get("bulan"))
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.ShoppingCalendar))
}

func (h *ShoppingPlan) List(w http.ResponseWriter, r *http.Request) {
	date := r.URL.Query().Get("tanggal")
	if _, err := service.ShoppingDate(date); err != nil {
		response.Error(w, err)
		return
	}
	limit, offset, err := pagination(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.ListShoppingItems(r.Context(), date, limit, offset)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.Map(rows, dto.ShoppingItem))
}

func (h *ShoppingPlan) Create(w http.ResponseWriter, r *http.Request) {
	var in dto.ShoppingBatchRequest
	if err := decode(w, r, &in); err != nil {
		response.Error(w, err)
		return
	}
	rows, err := h.Service.CreateShoppingItems(r.Context(), middleware.CurrentUser(r), in.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, dto.Map(rows, dto.ShoppingItem))
}

func (h *ShoppingPlan) Check(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var in dto.ShoppingChecklistRequest
	if err := decode(w, r, &in); err != nil {
		response.Error(w, err)
		return
	}
	if in.Dibeli == nil {
		response.Error(w, apperror.Invalid("dibeli wajib diisi true atau false"))
		return
	}
	row, err := h.Service.CheckShoppingItem(r.Context(), middleware.CurrentUser(r), id, *in.Dibeli)
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.ShoppingItem(row))
}

func (h *ShoppingPlan) Move(w http.ResponseWriter, r *http.Request) {
	var in dto.ShoppingMoveRequest
	if err := decode(w, r, &in); err != nil {
		response.Error(w, err)
		return
	}
	if err := h.Service.MoveShoppingItems(r.Context(), middleware.CurrentUser(r), in.Input()); err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.ShoppingMoveResponse{Moved: true})
}

func (h *ShoppingPlan) Edit(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	var in dto.ShoppingItemRequest
	if err := decode(w, r, &in); err != nil {
		response.Error(w, err)
		return
	}
	row, err := h.Service.EditShoppingItem(r.Context(), middleware.CurrentUser(r), id, in.Input())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.ShoppingItem(row))
}

func (h *ShoppingPlan) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		response.Error(w, err)
		return
	}
	if err := h.Service.DeleteShoppingItem(r.Context(), middleware.CurrentUser(r), id); err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.ShoppingDeleteResponse{Deleted: true})
}
