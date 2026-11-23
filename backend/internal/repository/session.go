package repository

import (
	"context"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"time"
	"toko/backend/internal/model"
)

type SessionRepository struct{ db *gorm.DB }

func (s SessionRepository) CreateSession(session *model.SesiPengguna) error {
	return s.db.Create(session).Error
}

func (s SessionRepository) DeleteExpiredSessions() error {
	return s.db.Where("expires_at <= now()").Delete(&model.SesiPengguna{}).Error
}
func (s SessionRepository) UserBySession(ctx context.Context, sessionID string, userID int64) (model.Pengguna, error) {
	var user model.Pengguna
	err := s.db.WithContext(ctx).Table("public.pengguna AS p").Select("p.*").
		Joins("JOIN public.sesi_pengguna s ON s.pengguna_id = p.id").
		Where("s.id = ? AND p.id = ? AND s.expires_at > now() AND s.revoked_at IS NULL AND p.aktif = true", sessionID, userID).Take(&user).Error
	return user, err
}
func (s SessionRepository) CreateRefreshToken(row *model.RefreshToken) error {
	return s.db.Create(row).Error
}
func (s SessionRepository) RefreshToken(hash string) (model.RefreshToken, error) {
	var row model.RefreshToken
	err := s.db.Where("token_hash = ?", hash).Take(&row).Error
	return row, err
}
func (s SessionRepository) LockSession(id string) (model.SesiPengguna, error) {
	var row model.SesiPengguna
	err := s.db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", id).Take(&row).Error
	return row, err
}
func (s SessionRepository) ConsumeRefreshToken(hash string, now time.Time) error {
	return s.db.Model(&model.RefreshToken{}).Where("token_hash = ?", hash).Update("used_at", now).Error
}
func (s SessionRepository) RevokeSession(id string) error {
	return s.db.Model(&model.SesiPengguna{}).Where("id = ? AND revoked_at IS NULL", id).Update("revoked_at", time.Now().UTC()).Error
}

func (s SessionRepository) RevokeUserSessions(userID int64) error {
	return s.db.Model(&model.SesiPengguna{}).
		Where("pengguna_id = ? AND revoked_at IS NULL AND expires_at > now()", userID).
		Update("revoked_at", time.Now().UTC()).Error
}
