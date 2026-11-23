package model

type Kategori struct {
	Base
	Audit
	Nama      string  `json:"nama"`
	Deskripsi *string `json:"deskripsi"`
}

func (Kategori) TableName() string { return "kategori" }
