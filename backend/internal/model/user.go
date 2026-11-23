package model

type Role string

const (
	RoleOwner   Role = "PEMILIK"
	RoleCashier Role = "KASIR"
)

func (r Role) Valid() bool { return r == RoleOwner || r == RoleCashier }

type Pengguna struct {
	Base
	Nama         string  `json:"nama"`
	Username     string  `json:"username"`
	PasswordHash *string `json:"-"`
	Peran        Role    `json:"peran"`
	Aktif        bool    `json:"aktif"`
}

func (Pengguna) TableName() string { return "pengguna" }
