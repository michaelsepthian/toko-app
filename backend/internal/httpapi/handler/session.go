package handler

import (
	"context"
	"net/http"
	"time"

	"toko/backend/internal/apperror"
	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/service"
)

const refreshCookieName = "toko_refresh"

func setRefreshCookie(w http.ResponseWriter, value string, expiry time.Time, secure bool) {
	maxAge := int(time.Until(expiry).Seconds())
	if value == "" {
		maxAge = -1
		expiry = time.Unix(1, 0)
	}
	http.SetCookie(w, &http.Cookie{Name: refreshCookieName, Value: value, Path: "/api/v1/auth", HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode, Expires: expiry, MaxAge: maxAge})
}

type Session struct {
	Service      *service.SessionService
	CookieSecure bool
}

func (h *Session) Refresh(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie(refreshCookieName)
	if err != nil || cookie.Value == "" {
		setRefreshCookie(w, "", time.Time{}, h.CookieSecure)
		response.Error(w, &apperror.Error{Status: 401, Code: "SESSION_INVALID", Message: "Sesi berakhir. Silakan masuk kembali"})
		return
	}
	result, err := h.Service.Refresh(r.Context(), cookie.Value)
	if err != nil {
		// Database/network failures must not remove a usable refresh cookie.
		if app, ok := err.(*apperror.Error); ok && app.Status == 401 {
			setRefreshCookie(w, "", time.Time{}, h.CookieSecure)
		}
		response.Error(w, err)
		return
	}
	setRefreshCookie(w, result.RefreshToken, result.SessionExpiresAt, h.CookieSecure)
	response.JSON(w, http.StatusOK, dto.Login(result))
}

func (h *Session) Logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(refreshCookieName); err == nil {
		if err := h.Service.Logout(r.Context(), cookie.Value); err != nil {
			response.Error(w, err)
			return
		}
	}
	setRefreshCookie(w, "", time.Time{}, h.CookieSecure)
	response.JSON(w, http.StatusOK, dto.LogoutResponse{LoggedOut: true})
}

func (h *Session) Me(w http.ResponseWriter, r *http.Request) {
	response.JSON(w, http.StatusOK, dto.User(middleware.CurrentUser(r)))
}

func (h *Session) Setup(w http.ResponseWriter, r *http.Request) {
	initialized, err := h.Service.SetupInitialized(r.Context())
	if err != nil {
		response.Error(w, err)
		return
	}
	response.JSON(w, http.StatusOK, dto.SetupResponse{Initialized: initialized, RegistrationOpen: !initialized})
}

func (h *Session) Register(w http.ResponseWriter, r *http.Request) {
	h.authenticate(w, r, http.StatusCreated, h.Service.RegisterInitialOwner)
}

func (h *Session) Login(w http.ResponseWriter, r *http.Request) {
	h.authenticate(w, r, http.StatusOK, h.Service.Login)
}

func (h *Session) authenticate(w http.ResponseWriter, r *http.Request, status int, authenticate func(context.Context, string, string) (service.LoginResult, error)) {
	var input dto.LoginRequest
	if err := decode(w, r, &input); err != nil {
		response.Error(w, err)
		return
	}
	result, err := authenticate(r.Context(), input.Username, input.Password)
	if err != nil {
		response.Error(w, err)
		return
	}
	if previous, err := r.Cookie(refreshCookieName); err == nil {
		if err := h.Service.Logout(r.Context(), previous.Value); err != nil {
			response.Error(w, err)
			return
		}
	}
	setRefreshCookie(w, result.RefreshToken, result.SessionExpiresAt, h.CookieSecure)
	response.JSON(w, status, dto.Login(result))
}
