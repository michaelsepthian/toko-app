package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/route"
	"toko/backend/internal/model"
	"toko/backend/internal/service"
)

func TestUserEndpointsDenyCashierBeforeDatabase(t *testing.T) {
	mux := http.NewServeMux()
	route.User(mux, &handler.User{Service: service.NewUserService(nil)})
	for _, endpoint := range []struct{ method, path string }{
		{"GET", "/api/v1/pengguna"},
		{"POST", "/api/v1/pengguna"},
		{"PUT", "/api/v1/pengguna/1"},
	} {
		req := httptest.NewRequest(endpoint.method, endpoint.path, strings.NewReader(`{"nama":"Test","username":"test","password":"password-test","peran":"PEMILIK"}`))
		req = middleware.WithUser(req, model.Pengguna{Peran: "KASIR"})
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != http.StatusForbidden {
			t.Fatalf("%s got %d", endpoint.method, res.Code)
		}
	}
}

func TestUpdateUserRejectsInvalidRequestBeforeDatabase(t *testing.T) {
	mux := http.NewServeMux()
	route.User(mux, &handler.User{Service: service.NewUserService(nil)})
	for _, tc := range []struct {
		id, body string
		status   int
	}{
		{"0", `{}`, http.StatusBadRequest},
		{"2", `{"nama":"Test","username":"test","peran":"KASIR","aktif":false}`, http.StatusBadRequest},
		{"2", `{"nama":"Test","username":"test","peran":"admin"}`, http.StatusBadRequest},
		{"2", `{"nama":"Test","username":"test","peran":"KASIR","password":"short"}`, http.StatusBadRequest},
		{"1", `{"nama":"Test","username":"test","peran":"KASIR"}`, http.StatusForbidden},
	} {
		req := httptest.NewRequest(http.MethodPut, "/api/v1/pengguna/"+tc.id, strings.NewReader(tc.body))
		req = middleware.WithUser(req, model.Pengguna{Base: model.Base{ID: 1}, Peran: model.RoleOwner})
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != tc.status {
			t.Fatalf("got %d, want %d: %s", res.Code, tc.status, res.Body.String())
		}
	}
}

func TestCreateUserRejectsUnexpectedFields(t *testing.T) {
	mux := http.NewServeMux()
	route.User(mux, &handler.User{Service: service.NewUserService(nil)})
	req := httptest.NewRequest("POST", "/api/v1/pengguna", strings.NewReader(`{"nama":"Test","username":"test","password":"password-test","peran":"KASIR","aktif":false}`))
	req = middleware.WithUser(req, model.Pengguna{Peran: "PEMILIK"})
	res := httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	if res.Code != http.StatusBadRequest {
		t.Fatalf("got %d", res.Code)
	}
}
