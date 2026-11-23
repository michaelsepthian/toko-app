package dto

import (
	"github.com/shopspring/decimal"
	"toko/backend/internal/service"
)

type ProductStockResponse struct {
	ID   int64           `json:"id"`
	Stok decimal.Decimal `json:"stok"`
}

type OwnerProductStockResponse struct {
	ProductStockResponse
	HargaBeliAcuan    *decimal.Decimal `json:"harga_beli_acuan"`
	HargaBeliTerakhir *decimal.Decimal `json:"harga_beli_terakhir"`
}

func ProductStock(row service.ProductStockRow) ProductStockResponse {
	return ProductStockResponse{ID: row.ID, Stok: row.Stok}
}

func OwnerProductStock(row service.ProductStockRow) OwnerProductStockResponse {
	return OwnerProductStockResponse{
		ProductStockResponse: ProductStock(row),
		HargaBeliAcuan:       row.HargaBeliAcuan, HargaBeliTerakhir: row.HargaBeliTerakhir,
	}
}
