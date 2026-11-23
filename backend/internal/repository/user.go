package repository

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"toko/backend/internal/model"
)

type UserRepository struct{ db *gorm.DB }

func (s UserRepository) UsersExist() (bool, error) {
	var exists bool
	err := s.db.Raw("SELECT EXISTS (SELECT 1 FROM public.pengguna)").Scan(&exists).Error
	return exists, err
}

func (s UserRepository) LockInitialRegistration() error {
	return s.db.Exec("SELECT pg_advisory_xact_lock(726519031)").Error
}

func (s UserRepository) UserByUsername(username string) (model.Pengguna, error) {
	var user model.Pengguna
	err := s.db.Where("lower(username) = ?", username).First(&user).Error
	return user, err
}

func (s UserRepository) UsernameExists(username string) (bool, error) {
	var count int64
	err := s.db.Model(&model.Pengguna{}).Where("lower(username) = ?", username).Count(&count).Error
	return count != 0, err
}

func (s UserRepository) CreateUser(user *model.Pengguna) error {
	return s.db.Create(user).Error
}

func (s UserRepository) UserForUpdate(id int64) (model.Pengguna, error) {
	var user model.Pengguna
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).First(&user, id).Error
	return user, err
}

func (s UserRepository) UsernameTakenByOther(username string, id int64) (bool, error) {
	var count int64
	err := s.db.Model(&model.Pengguna{}).Where("lower(username) = ? AND id <> ?", username, id).Count(&count).Error
	return count != 0, err
}

func (s UserRepository) UpdateUser(user *model.Pengguna, passwordHash *string) error {
	values := map[string]any{"nama": user.Nama, "username": user.Username, "peran": user.Peran}
	if passwordHash != nil {
		values["password_hash"] = *passwordHash
	}
	return s.db.Model(user).Clauses(clause.Returning{}).Updates(values).Error
}

func (s UserRepository) ListUsers(limit, offset int) ([]model.Pengguna, error) {
	rows := make([]model.Pengguna, 0)
	err := s.db.Select("id", "nama", "username", "peran", "aktif").Order("id DESC").Limit(limit).Offset(offset).Find(&rows).Error
	return rows, err
}

func (s UserRepository) CashierName(userID int64) (string, error) {
	var user struct{ Nama string }
	err := s.db.Model(&model.Pengguna{}).Select("nama").Where("id = ?", userID).Scan(&user).Error
	return user.Nama, err
}
