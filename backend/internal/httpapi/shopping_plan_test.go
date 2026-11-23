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

func TestShoppingOwnerRoutesRejectCashierBeforeDatabase(t *testing.T) {
	mux := http.NewServeMux()
	route.ShoppingPlan(mux, &handler.ShoppingPlan{Service: service.NewShoppingPlanService(nil)})
	for _, endpoint := range []struct{ method, path string }{
		{"POST", "/api/v1/rencana-belanja/pindah"},
		{"PUT", "/api/v1/rencana-belanja/1"},
		{"POST", "/api/v1/rencana-belanja/1/hapus"},
	} {
		req := httptest.NewRequest(endpoint.method, endpoint.path, strings.NewReader(`{}`))
		req = middleware.WithUser(req, model.Pengguna{Base: model.Base{ID: 1}, Peran: "KASIR"})
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != http.StatusForbidden {
			t.Fatalf("%s %s: got %d", endpoint.method, endpoint.path, res.Code)
		}
	}
}

func TestShoppingReadFiltersAndChecklistValidation(t *testing.T) {
	mux := http.NewServeMux()
	route.ShoppingPlan(mux, &handler.ShoppingPlan{Service: service.NewShoppingPlanService(nil)})
	for _, path := range []string{"/api/v1/rencana-belanja", "/api/v1/rencana-belanja?tanggal=2026-02-29", "/api/v1/rencana-belanja/kalender?bulan=2026-13"} {
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, httptest.NewRequest("GET", path, nil))
		if res.Code != 400 {
			t.Fatalf("invalid filter accepted: %s, %d", path, res.Code)
		}
	}
	for _, body := range []string{`{}`, `{"dibeli":null}`, `{"dibeli":true,"sumber_pembelian_id":2}`} {
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, httptest.NewRequest("PUT", "/api/v1/rencana-belanja/1/checklist", strings.NewReader(body)))
		if res.Code != 400 {
			t.Fatal("invalid checklist body accepted", body, res.Code)
		}
	}
}
