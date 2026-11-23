package dto

import (
	"time"
	"toko/backend/internal/service"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	User             UserResponse `json:"user"`
	AccessToken      string       `json:"access_token"`
	ExpiresAt        time.Time    `json:"expires_at"`
	SessionExpiresAt time.Time    `json:"session_expires_at"`
}

func Login(result service.LoginResult) LoginResponse {
	return LoginResponse{User: User(result.User), AccessToken: result.AccessToken, ExpiresAt: result.ExpiresAt, SessionExpiresAt: result.SessionExpiresAt}
}

type SetupResponse struct {
	Initialized      bool `json:"initialized"`
	RegistrationOpen bool `json:"registration_open"`
}

type LogoutResponse struct {
	LoggedOut bool `json:"logged_out"`
}
