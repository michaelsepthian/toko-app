package service

import (
	"context"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
	"toko/backend/internal/apperror"
	"toko/backend/internal/model"
	"toko/backend/internal/repository"
)

type UserService struct{ store *repository.Store }

func NewUserService(store *repository.Store) *UserService {
	return &UserService{store: store}
}

type CreateUserInput struct {
	Nama     string `json:"nama"`
	Username string `json:"username"`
	Password string `json:"password"`
	Peran    string `json:"peran"`
}

type UpdateUserInput struct {
	Nama     string `json:"nama"`
	Username string `json:"username"`
	Peran    string `json:"peran"`
	Password string `json:"password,omitempty"`
}

func validateUserProfile(name, username string) error {
	if name == "" || utf8.RuneCountInString(name) > 100 {
		return apperror.Invalid("Nama wajib diisi, maksimal 100 karakter")
	}
	if !usernamePattern.MatchString(username) {
		return apperror.Invalid("Username 3–50 huruf, angka, titik, garis bawah, atau tanda hubung")
	}
	return nil
}

func validateUserPassword(password string) error {
	if len(password) < 8 || len(password) > 72 {
		return apperror.Invalid("Password harus 8–72 byte")
	}
	return nil
}

func (s *UserService) CreateUser(ctx context.Context, in CreateUserInput) (model.Pengguna, error) {
	var user model.Pengguna
	in.Nama = strings.TrimSpace(in.Nama)
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	if err := validateUserProfile(in.Nama, in.Username); err != nil {
		return user, err
	}
	if err := validateUserPassword(in.Password); err != nil {
		return user, err
	}
	if !model.Role(in.Peran).Valid() {
		return user, apperror.Invalid("Role harus Pemilik atau Kasir")
	}
	store := s.store.WithContext(ctx)
	// Login ignores username casing, including for legacy accounts.
	exists, err := store.Users().UsernameExists(in.Username)
	if err != nil {
		return user, err
	}
	if exists {
		return user, apperror.Conflict("Username sudah digunakan")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return user, err
	}
	encoded := string(hash)
	user = model.Pengguna{Nama: in.Nama, Username: in.Username, PasswordHash: &encoded, Peran: model.Role(in.Peran), Aktif: true}
	err = store.Users().CreateUser(&user)
	if repository.IsUniqueViolation(err) {
		return model.Pengguna{}, apperror.Conflict("Username sudah digunakan")
	}
	return user, err
}

func (s *UserService) UpdateUser(ctx context.Context, ownerID, id int64, in UpdateUserInput) (model.Pengguna, error) {
	var user model.Pengguna
	in.Nama = strings.TrimSpace(in.Nama)
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	if err := validateUserProfile(in.Nama, in.Username); err != nil {
		return user, err
	}
	role := model.Role(in.Peran)
	if !role.Valid() {
		return user, apperror.Invalid("Role harus Pemilik atau Kasir")
	}
	if ownerID == id && role != model.RoleOwner {
		return user, &apperror.Error{Status: 403, Message: "Anda tidak dapat mengubah role akun sendiri"}
	}
	var passwordHash *string
	if in.Password != "" {
		if err := validateUserPassword(in.Password); err != nil {
			return user, err
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			return user, err
		}
		encoded := string(hash)
		passwordHash = &encoded
	}
	err := s.store.Transaction(ctx, func(tx *repository.Store) error {
		// Serialize owner updates so concurrent demotions cannot remove every owner.
		if err := tx.LockRequest("pengguna:update"); err != nil {
			return err
		}
		users := tx.Users()
		owner, err := users.UserForUpdate(ownerID)
		if repository.IsNotFound(err) {
			return apperror.Forbidden()
		}
		if err != nil {
			return err
		}
		if !owner.Aktif || owner.Peran != model.RoleOwner {
			return apperror.Forbidden()
		}
		user = owner
		if ownerID != id {
			user, err = users.UserForUpdate(id)
			if err != nil {
				return err
			}
		}
		taken, err := users.UsernameTakenByOther(in.Username, id)
		if err != nil {
			return err
		}
		if taken {
			return apperror.Conflict("Username sudah digunakan")
		}
		user.Nama, user.Username, user.Peran = in.Nama, in.Username, role
		if err := users.UpdateUser(&user, passwordHash); err != nil {
			return err
		}
		if passwordHash != nil {
			return tx.Sessions().RevokeUserSessions(id)
		}
		return nil
	})
	if repository.IsUniqueViolation(err) {
		return model.Pengguna{}, apperror.Conflict("Username sudah digunakan")
	}
	if err != nil {
		return model.Pengguna{}, err
	}
	return user, nil
}

func (s *UserService) ListUsers(ctx context.Context, limit, offset int) ([]model.Pengguna, error) {
	return s.store.WithContext(ctx).Users().ListUsers(limit, offset)
}
