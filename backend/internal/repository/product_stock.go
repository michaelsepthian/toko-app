package repository

import "github.com/shopspring/decimal"

type ProductStockRow struct {
	ID                int64
	Stok              decimal.Decimal
	HargaBeliAcuan    *decimal.Decimal
	HargaBeliTerakhir *decimal.Decimal
}

func (s StockRepository) Products(ids []int64, includeCost bool) ([]ProductStockRow, error) {
	query := s.db.Table("public.produk AS p").
		Select("p.id, COALESCE(m.stok, 0) AS stok").
		Joins(`LEFT JOIN LATERAL (
			SELECT SUM(perubahan) AS stok FROM public.mutasi_stok WHERE produk_id = p.id
		) m ON true`).
		Where("p.id IN ?", ids).
		Order("p.id")
	if includeCost {
		query = query.Select("p.id, COALESCE(m.stok, 0) AS stok, p.harga_beli_acuan, latest.harga_beli AS harga_beli_terakhir").
			Joins(`LEFT JOIN LATERAL (
				SELECT d.harga_beli FROM public.detail_pembelian d
				JOIN public.pembelian b ON b.id = d.pembelian_id
				WHERE d.produk_id = p.id AND b.status = 'SELESAI'
				ORDER BY b.tanggal DESC, b.id DESC, d.id DESC LIMIT 1
			) latest ON true`)
	}
	rows := make([]ProductStockRow, 0)
	err := query.Scan(&rows).Error
	return rows, err
}
