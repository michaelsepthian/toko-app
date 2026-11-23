package handler

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRefreshCookieAttributes(t *testing.T) {
	res := httptest.NewRecorder()
	setRefreshCookie(res, "secret", time.Now().Add(17*time.Hour), true)
	cookie := res.Result().Cookies()[0]
	if !cookie.Secure || !cookie.HttpOnly || cookie.Path != "/api/v1/auth" || cookie.SameSite != http.SameSiteLaxMode || cookie.Domain != "" {
		t.Fatal(cookie)
	}
}
