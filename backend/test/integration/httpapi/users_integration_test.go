package httpapi_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
	"toko/backend/internal/config"
	"toko/backend/internal/database"
	"toko/backend/internal/httpapi"
	"toko/backend/internal/model"
	"toko/backend/internal/repository"
	"toko/backend/internal/service"
	"toko/backend/test/testutil"
)

func TestUsersPostgresIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL belum diisi")
	}
	u, err := url.Parse(dsn)
	if err != nil || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") || u.Path != "/toko_test" {
		t.Fatal("test hanya untuk PostgreSQL lokal toko_test")
	}
	ctx := context.Background()
	admin, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	adminPool, _ := admin.DB()
	defer adminPool.Close()
	name := fmt.Sprintf("toko_test_users_%d", time.Now().UnixNano())
	if err := admin.Exec("CREATE DATABASE " + name).Error; err != nil {
		t.Fatal(err)
	}
	defer admin.Exec("DROP DATABASE " + name + " WITH (FORCE)")
	u.Path = "/" + name
	db, err := database.Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	pool, _ := db.DB()
	defer pool.Close()
	schema, err := os.ReadFile(testutil.DatabasePath(t, "schema.sql"))
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(string(schema)).Error; err != nil {
		t.Fatal(err)
	}
	store := &repository.Store{DB: db}
	svc := service.NewSessionService(store, testutil.JWTKey)
	ownerSession, err := svc.RegisterInitialOwner(ctx, "owner", "password-test")
	if err != nil {
		t.Fatal(err)
	}
	handler := httpapi.New(config.Config{JWTKey: testutil.JWTKey, CORSOrigin: "http://localhost:3000"}, store)
	send := func(method, path, token, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		return res
	}
	request := func(method, token, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		res := send(method, "/api/v1/pengguna?limit=100", token, body)
		if res.Code != status {
			t.Fatalf("%s expected %d got %d: %s", method, status, res.Code, res.Body.String())
		}
		return res
	}
	request("GET", "", "", 401)
	accounts := make(map[string]service.LoginResult)
	for _, role := range []string{"KASIR", "PEMILIK"} {
		username := strings.ToLower(role)
		body := fmt.Sprintf(`{"nama":"  Tim Toko  ","username":"  %s  ","password":"password-test","peran":"%s"}`, strings.ToUpper(username), role)
		res := request("POST", ownerSession.AccessToken, body, 201)
		if strings.Contains(res.Body.String(), "password") {
			t.Fatal("password exposed")
		}
		var created struct {
			Data model.Pengguna `json:"data"`
		}
		if err := json.Unmarshal(res.Body.Bytes(), &created); err != nil {
			t.Fatal(err)
		}
		if created.Data.Nama != "Tim Toko" || created.Data.Username != username || created.Data.Peran != model.Role(role) || !created.Data.Aktif {
			t.Fatal("incorrect created user")
		}
		var stored model.Pengguna
		if err := db.First(&stored, created.Data.ID).Error; err != nil {
			t.Fatal(err)
		}
		if stored.PasswordHash == nil || bcrypt.CompareHashAndPassword([]byte(*stored.PasswordHash), []byte("password-test")) != nil {
			t.Fatal("password was not hashed")
		}
		session, err := svc.Login(ctx, username, "password-test")
		if err != nil || session.User.Peran != model.Role(role) {
			t.Fatal("new user cannot login with selected role", err)
		}
		accounts[role] = session
		request("POST", ownerSession.AccessToken, body, 409)
		if role == "KASIR" {
			request("GET", session.AccessToken, "", 403)
			request("POST", session.AccessToken, body, 403)
		}
	}
	res := request("GET", ownerSession.AccessToken, "", 200)
	if strings.Contains(res.Body.String(), "password") {
		t.Fatal("password exposed in list")
	}
	var listed struct {
		Data []model.Pengguna `json:"data"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &listed); err != nil || len(listed.Data) != 3 {
		t.Fatal("incorrect user list", err)
	}

	cashier := accounts["KASIR"]
	otherOwner := accounts["PEMILIK"]
	userPath := func(id int64) string { return fmt.Sprintf("/api/v1/pengguna/%d", id) }
	cashierPath := userPath(cashier.User.ID)
	put := func(path, access, body string, want int) *httptest.ResponseRecorder {
		t.Helper()
		res := send(http.MethodPut, path, access, body)
		if res.Code != want {
			t.Fatalf("PUT %s: expected %d, got %d: %s", path, want, res.Code, res.Body.String())
		}
		return res
	}
	profile := `{"nama":"  Rina  ","username":"  RINA.KASIR  ","peran":"PEMILIK"}`
	put(cashierPath, "", profile, 401)
	put(cashierPath, cashier.AccessToken, profile, 403)
	put(userPath(cashier.User.ID+1000), ownerSession.AccessToken, profile, 404)
	put(userPath(ownerSession.User.ID), ownerSession.AccessToken,
		`{"nama":"Pemilik","username":"owner","peran":"KASIR"}`, 403)
	put(cashierPath, ownerSession.AccessToken,
		`{"nama":"Jangan Disimpan","username":"PEMILIK","peran":"KASIR","password":"rejected-password"}`, 409)
	stillCashier, err := svc.AuthenticateSession(ctx, cashier.AccessToken)
	if err != nil || stillCashier.Nama != cashier.User.Nama || stillCashier.Peran != model.RoleCashier {
		t.Fatalf("rejected edit changed the account or revoked its session: %+v, %v", stillCashier, err)
	}

	edited := put(cashierPath, ownerSession.AccessToken, profile, 200)
	var updated struct {
		Data model.Pengguna `json:"data"`
	}
	if err := json.Unmarshal(edited.Body.Bytes(), &updated); err != nil ||
		updated.Data.ID != cashier.User.ID || updated.Data.Nama != "Rina" ||
		updated.Data.Username != "rina.kasir" || updated.Data.Peran != model.RoleOwner ||
		!updated.Data.Aktif || updated.Data.UpdatedAt.IsZero() ||
		strings.Contains(edited.Body.String(), "password") {
		t.Fatalf("unexpected user response: %s", edited.Body.String())
	}
	request("GET", cashier.AccessToken, "", 200)
	refreshed, err := svc.Refresh(ctx, cashier.RefreshToken)
	if err != nil || refreshed.User.Peran != model.RoleOwner {
		t.Fatal("profile edit revoked the session or did not apply the role", err)
	}
	secondDevice, err := svc.Login(ctx, "rina.kasir", "password-test")
	if err != nil {
		t.Fatal("profile edit changed the password", err)
	}

	reset := `{"nama":"Rina","username":"rina.kasir","peran":"KASIR","password":"new-password"}`
	start := make(chan struct{})
	loginResult := make(chan service.LoginResult, 1)
	loginErrors := make(chan error, 1)
	go func() {
		<-start
		result, err := svc.Login(ctx, "rina.kasir", "password-test")
		loginResult <- result
		loginErrors <- err
	}()
	close(start)
	res = put(cashierPath, ownerSession.AccessToken, reset, 200)
	if strings.Contains(res.Body.String(), "password") {
		t.Fatal("password exposed in update response")
	}
	racingSession, racingErr := <-loginResult, <-loginErrors
	sessions := []service.LoginResult{refreshed, secondDevice}
	if racingErr == nil {
		sessions = append(sessions, racingSession)
	} else if racingErr.Error() != "Username atau password salah" {
		t.Fatal("unexpected error in concurrent login", racingErr)
	}
	for _, session := range sessions {
		request("GET", session.AccessToken, "", 401)
		if _, err := svc.Refresh(ctx, session.RefreshToken); err == nil {
			t.Fatal("reset left a refresh token usable")
		}
	}
	if _, err := svc.Login(ctx, "rina.kasir", "password-test"); err == nil {
		t.Fatal("old password still works")
	}
	afterReset, err := svc.Login(ctx, "rina.kasir", "new-password")
	if err != nil || afterReset.User.Peran != model.RoleCashier {
		t.Fatal("new password or role did not take effect", err)
	}

	// Both requests are valid at authentication time, but only one may commit.
	replies := make(chan int, 2)
	demote := func(actor service.LoginResult, target model.Pengguna) {
		body := fmt.Sprintf(`{"nama":%q,"username":%q,"peran":"KASIR"}`, target.Nama, target.Username)
		replies <- send(http.MethodPut, userPath(target.ID), actor.AccessToken, body).Code
	}
	go demote(ownerSession, otherOwner.User)
	go demote(otherOwner, ownerSession.User)
	first, second := <-replies, <-replies
	if !((first == 200 && second == 403) || (first == 403 && second == 200)) {
		t.Fatalf("concurrent demotions should yield 200 and 403, got %d and %d", first, second)
	}
}
