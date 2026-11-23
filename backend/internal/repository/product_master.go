package repository

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
	"toko/backend/internal/model"
)

type ProductMaster struct {
	Master[model.Produk]
}

func NewProductMaster(store *Store) ProductMaster {
	return ProductMaster{Master[model.Produk]{
		Store: store, Path: "produk",
		Columns: []string{
			"kategori_id", "satuan_id", "sku", "barcode", "nama", "harga_jual",
			"harga_jual_belum_diisi", "stok_minimum", "aktif", "is_favorit",
		},
	}}
}

func (m ProductMaster) Create(ctx context.Context, row *model.Produk) error {
	m.Columns = append(m.Columns, "harga_beli_acuan", "quick_create_key", "quick_create_hash")
	return m.Master.Create(ctx, row)
}

func (m ProductMaster) Update(ctx context.Context, id int64, row *model.Produk) error {
	if row.UbahHargaBeliAcuan {
		m.Columns = append(m.Columns, "harga_beli_acuan")
	}
	return m.Master.Update(ctx, id, row)
}

func (m ProductMaster) ByQuickCreateKey(ctx context.Context, key string) (model.Produk, error) {
	var row model.Produk
	err := m.Store.DB.WithContext(ctx).Where("quick_create_key = ?", key).Take(&row).Error
	return row, err
}

func IsDuplicateProductBarcode(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505" && pg.ConstraintName == "produk_barcode_key"
}
