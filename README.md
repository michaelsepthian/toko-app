# Toko App

Toko App adalah aplikasi kasir berbasis web untuk operasional satu toko. Kasir
menggunakannya untuk melayani penjualan dan mencetak struk. Pemilik toko juga
dapat mengelola barang, pembelian, stok, dan laporan harian.

## Kegunaan aplikasi

| Menu | Kegunaan |
| --- | --- |
| **Penjualan** | Cari produk atau pindai barcode, kelola beberapa keranjang transaksi, terima pembayaran, dan cetak struk. Lebar panel dan tinggi area Total Belanja tersimpan di browser per akun. |
| **Produk** | Lihat katalog dan stok. Pemilik dapat menambah produk, memeriksa harga, dan memakai persentase markup sebagai acuan harga jual. |
| **Pembelian** | Catat barang masuk, harga beli, pemasok, metode pembayaran, dan nomor nota. Pembelian menambah stok, sedangkan penjualan menguranginya. |
| **Riwayat** | Cari transaksi berdasarkan tanggal, lihat detail, dan cetak ulang struk penjualan. Pemilik dapat membatalkan transaksi sesuai aturan stok dan membuka ringkasan harian. |
| **Rencana Belanja** | Susun daftar barang berdasarkan tanggal dan tempat beli, lalu tandai barang yang sudah dibeli. Stok dan pengeluaran dicatat melalui transaksi pembelian. |
| **Data Master** | Kelola kategori, satuan, tempat beli, metode pembayaran, dan akun pengguna. |
| **Perangkat** | Atur ukuran teks. Pemilik juga dapat mengatur printer, identitas struk, dan laci USB melalui QZ Tray bila perangkat mendukungnya. |

**Kasir** dapat mencatat penjualan, melihat katalog dan riwayat penjualan, serta
menggunakan daftar belanja. **Pemilik** juga mengelola pembelian, harga, stok, dan
akun. Ringkasan harian membantu pemilik mencocokkan uang tunai, pendapatan, dan
pengeluaran untuk tanggal operasional toko.

## Struktur proyek

- [Frontend](frontend/) menggunakan Next.js dan React untuk tampilan kasir dan pemilik.
- [Backend](backend/) menyediakan API Go untuk autentikasi, transaksi, persediaan, dan laporan.
- [Database](database/) berisi skema dan migrasi PostgreSQL. Mutasi stok dan transaksi disimpan bersama agar keduanya tetap konsisten.
- [Deployment](deploy/) berisi skrip dan konfigurasi untuk menjalankan aplikasi, database, dan proxy. Push ke branch `master` memicu [workflow GitHub Actions](.github/workflows/deploy.yml) yang menguji skrip, menyiapkan image, dan memperbarui aplikasi di VPS. Workflow juga dapat dipicu secara manual.
