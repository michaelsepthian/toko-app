package model

type Satuan struct {
	Base
	Audit
	Nama string `json:"nama"`
}

func (Satuan) TableName() string { return "satuan" }
