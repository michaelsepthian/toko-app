package model

import (
	"time"
)

type RefreshToken struct {
	TokenHash string     `json:"-" gorm:"primaryKey"`
	SesiID    string     `json:"-"`
	UsedAt    *time.Time `json:"-"`
	CreatedAt time.Time  `json:"-"`
}

func (RefreshToken) TableName() string { return "refresh_token_pengguna" }
