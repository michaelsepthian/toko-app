alter table public.metode_pembayaran
    add column if not exists batas_tarif_persen numeric(18,2) not null default 0 check (batas_tarif_persen >= 0);
alter table public.penjualan
    add column if not exists batas_tarif_persen numeric(18,2) not null default 0 check (batas_tarif_persen >= 0);
alter table public.pembelian
    add column if not exists batas_tarif_persen numeric(18,2) not null default 0 check (batas_tarif_persen >= 0);

create or replace function public.hitung_pembayaran_transaksi()
returns trigger language plpgsql set search_path = '' as $$
declare
    v_metode public.metode_pembayaran%rowtype;
    v_salin_tarif boolean;
    v_validasi_metode boolean;
begin
    if TG_OP = 'INSERT' then
        v_salin_tarif := true;
        v_validasi_metode := true;
    else
        v_salin_tarif := new.metode_pembayaran_id is distinct from old.metode_pembayaran_id;
        v_validasi_metode := v_salin_tarif
            or (new.status = 'SELESAI' and old.status is distinct from 'SELESAI');
    end if;

    if v_validasi_metode then
        select * into v_metode from public.metode_pembayaran
        where id = new.metode_pembayaran_id;

        if not found then
            raise exception 'Metode pembayaran tidak ditemukan';
        end if;
        if not v_metode.aktif then
            raise exception 'Metode pembayaran tidak aktif';
        end if;
        if TG_TABLE_NAME = 'penjualan' and not v_metode.untuk_penjualan then
            raise exception 'Metode pembayaran tidak tersedia untuk penjualan';
        end if;
        if TG_TABLE_NAME = 'pembelian' and not v_metode.untuk_pembelian then
            raise exception 'Metode pembayaran tidak tersedia untuk pembelian';
        end if;
    end if;

    if v_salin_tarif then
        new.batas_tarif_persen := v_metode.batas_tarif_persen;
        new.tarif_persen := v_metode.tarif_persen;
        new.tarif_tetap := v_metode.tarif_tetap;
        if TG_TABLE_NAME = 'penjualan' then
            new.penanggung_biaya := v_metode.penanggung_biaya;
        end if;
    elsif TG_OP = 'UPDATE' then
        -- Snapshot tidak boleh diedit langsung jika metode tetap sama.
        new.batas_tarif_persen := old.batas_tarif_persen;
        new.tarif_persen := old.tarif_persen;
        new.tarif_tetap := old.tarif_tetap;
        if TG_TABLE_NAME = 'penjualan' then
            new.penanggung_biaya := old.penanggung_biaya;
        end if;
    end if;

    new.total_belanja := new.subtotal_barang - new.diskon_transaksi;
    new.biaya_pembayaran := round(new.tarif_tetap +
        case when new.total_belanja > new.batas_tarif_persen
            then new.total_belanja * new.tarif_persen / 100 else 0 end, 0);

    if TG_TABLE_NAME = 'penjualan' then
        new.total_tagihan := new.total_belanja
            + case when new.penanggung_biaya = 'PELANGGAN' then new.biaya_pembayaran else 0 end;
        new.kembalian := greatest(new.jumlah_dibayar - new.total_tagihan, 0);
    else
        new.total_pembayaran := new.total_belanja + new.biaya_pembayaran;
    end if;
    return new;
end;
$$;
