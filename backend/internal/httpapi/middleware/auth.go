package middleware

import (
	"context"
	"net/http"
	"strings"

	"toko/backend/internal/apperror"
	"toko/backend/internal/httpapi/response"
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

type userKey struct{}
type Auth struct{ sessions *service.SessionService }

func NewAuth(sessions *service.SessionService) *Auth {
	return &Auth{sessions: sessions}
}
func CurrentUser(r *http.Request) model.Pengguna {
	return r.Context().Value(userKey{}).(model.Pengguna)
}
func (a *Auth) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Fields(r.Header.Get("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			response.Error(w, &apperror.Error{Status: 401, Code: "SESSION_INVALID", Message: "Bearer token diperlukan"})
			return
		}
		user, err := a.sessions.AuthenticateSession(r.Context(), parts[1])
		if err != nil {
			response.Error(w, err)
			return
		}
		next.ServeHTTP(w, WithUser(r, user))
	})
}
func Owner(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if CurrentUser(r).Peran != model.RoleOwner {
			response.Error(w, apperror.Forbidden())
			return
		}
		next(w, r)
	}
}

func WithUser(r *http.Request, user model.Pengguna) *http.Request {
	return r.WithContext(context.WithValue(r.Context(), userKey{}, user))
}
