package middleware

import (
	"net"
	"net/http"
	"sync"
	"time"

	"toko/backend/internal/apperror"
	"toko/backend/internal/httpapi/response"
)

// Pembatas sederhana untuk endpoint password. Tidak mempercayai X-Forwarded-For.
func AuthLimit(next http.HandlerFunc) http.HandlerFunc {
	type bucket struct {
		count int
		until time.Time
	}
	var mu sync.Mutex
	attempts := map[string]bucket{}
	return func(w http.ResponseWriter, r *http.Request) {
		host, _, _ := net.SplitHostPort(r.RemoteAddr)
		now := time.Now()
		mu.Lock()
		for key, value := range attempts {
			if now.After(value.until) {
				delete(attempts, key)
			}
		}
		value := attempts[host]
		if value.count == 0 {
			value.until = now.Add(time.Minute)
		}
		value.count++
		attempts[host] = value
		mu.Unlock()
		if value.count > 10 {
			w.Header().Set("Retry-After", "60")
			response.Error(w, &apperror.Error{Status: 429, Message: "Terlalu banyak percobaan. Tunggu satu menit"})
			return
		}
		next(w, r)
	}
}

func CookieOrigin(next http.HandlerFunc, origin string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if origin == "" || r.Header.Get("Origin") != origin {
			response.Error(w, apperror.Forbidden())
			return
		}
		next(w, r)
	}
}
