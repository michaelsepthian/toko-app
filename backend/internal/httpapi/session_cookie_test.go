package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/route"
	"toko/backend/internal/repository"
	"toko/backend/internal/service"
)

func TestRefreshRequiresConfiguredOrigin(t *testing.T) {
	root, api := http.NewServeMux(), http.NewServeMux()
	route.Session(api, root, &handler.Session{Service: service.NewSessionService(&repository.Store{}, nil), CookieSecure: true}, "https://toko.test")
	for _, origin := range []string{"", "https://evil.test", "https://toko.test"} {
		req := httptest.NewRequest("POST", "/api/v1/auth/refresh", nil)
		req.Header.Set("Origin", origin)
		res := httptest.NewRecorder()
		root.ServeHTTP(res, req)
		expected := 403
		if origin == "https://toko.test" {
			expected = 401
		}
		if res.Code != expected {
			t.Fatal(origin, res.Code)
		}
	}
}
