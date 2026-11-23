alter table public.produk
    add column if not exists harga_jual_belum_diisi boolean not null default false,
    add column if not exists harga_beli_acuan numeric(18,2) check (harga_beli_acuan >= 0),
    add column if not exists quick_create_key uuid unique,
    add column if not exists quick_create_hash text;
