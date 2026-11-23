package model

import (
	"time"
)

type SesiPengguna struct {
	ID         string     `json:"-" gorm:"primaryKey"`
	PenggunaID int64      `json:"-"`
	ExpiresAt  time.Time  `json:"expires_at"`
	RevokedAt  *time.Time `json:"-"`
	CreatedAt  time.Time  `json:"created_at"`
}

func (SesiPengguna) TableName() string { return "sesi_pengguna" }
