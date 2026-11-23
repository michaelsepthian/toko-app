package dto

import (
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type CreateUserRequest struct {
	Nama     string `json:"nama"`
	Username string `json:"username"`
	Password string `json:"password"`
	Peran    string `json:"peran"`
}

func (r CreateUserRequest) Input() service.CreateUserInput { return service.CreateUserInput(r) }

type UpdateUserRequest struct {
	Nama     string `json:"nama"`
	Username string `json:"username"`
	Peran    string `json:"peran"`
	Password string `json:"password,omitempty"`
}

func (r UpdateUserRequest) Input() service.UpdateUserInput { return service.UpdateUserInput(r) }

type UserResponse struct {
	BaseResponse
	Nama     string `json:"nama"`
	Username string `json:"username"`
	Peran    string `json:"peran"`
	Aktif    bool   `json:"aktif"`
}

func User(row model.Pengguna) UserResponse {
	return UserResponse{
		BaseResponse: BaseResponse{ID: row.ID, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt},
		Nama:         row.Nama, Username: row.Username, Peran: string(row.Peran), Aktif: row.Aktif,
	}
}
