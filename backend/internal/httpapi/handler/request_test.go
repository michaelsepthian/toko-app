package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDecodeRejectsClientTotalsAndTrailingJSON(t *testing.T) {
	for _, body := range []string{`{"nama":"A","total_tagihan":1}`, `{"nama":"A"} {"nama":"B"}`} {
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		var input struct {
			Nama string `json:"nama"`
		}
		if err := decode(httptest.NewRecorder(), r, &input); err == nil {
			t.Fatal("expected rejection")
		}
	}
}
