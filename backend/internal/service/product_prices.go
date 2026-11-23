package service

import (
	"context"

	"github.com/shopspring/decimal"
	"toko/backend/internal/apperror"
	"toko/backend/internal/model"
)

type ProductPricesInput struct {
	HargaBeliAcuan     *decimal.Decimal
	UbahHargaBeliAcuan bool
	HargaJual          *decimal.Decimal
	UbahHargaJual      bool
}

func (s *CatalogService) UpdateProductPrices(ctx context.Context, id, userID int64, in ProductPricesInput) (model.Produk, error) {
	if !in.UbahHargaBeliAcuan && !in.UbahHargaJual {
		return model.Produk{}, apperror.Invalid("Isi harga beli atau harga jual yang ingin diubah")
	}
	if in.HargaBeliAcuan != nil && !Money(*in.HargaBeliAcuan) {
		return model.Produk{}, apperror.Invalid("Harga beli tidak valid")
	}
	if in.HargaJual != nil && !Money(*in.HargaJual) {
		return model.Produk{}, apperror.Invalid("Harga jual tidak valid")
	}
	row := model.Produk{HargaBeliAcuan: in.HargaBeliAcuan, UbahHargaBeliAcuan: in.UbahHargaBeliAcuan}
	if in.HargaJual == nil {
		row.HargaJualBelumDiisi = true
	} else {
		row.HargaJual = *in.HargaJual
	}
	return s.store.WithContext(ctx).Products().UpdatePrices(id, userID, row, in.UbahHargaJual)
}
