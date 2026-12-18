# Mengelola katalog Cetakin

> **Catatan perubahan:** katalog dulu dibaca dari Google Sheets yang dipublikasikan sebagai CSV. Cara itu **sudah tidak dipakai**. Sekarang produk disimpan di database (Supabase di produksi) dan dikelola lewat portal admin. Jangan mengisi atau menyambungkan Google Sheet lagi.

## Alur data

```
Portal admin (/admin) ──simpan──▶ API Express (/api/admin/catalog) ──▶ database
                                                                       │
Halaman robotika.html, gantungan-kunci.html, produk.html ◀── /api/catalog?format=csv
```

- Produk ditambah, diubah, disembunyikan, dan stoknya diatur di tab **Katalog** pada `admin.html`. Tidak perlu menyentuh kode, CSV, atau spreadsheet.
- Hak akses per jenis katalog: `owner` mengelola semua, `admin_3d` hanya gantungan kunci, dan `admin_robotika` hanya robotika.
- Website publik memanggil `GET /api/catalog?format=csv` (`src/controllers/catalogController.js`). Endpoint ini hanya mengirim produk aktif yang punya kategori (robotika) atau asal desain (ganci), beserta kolom publik saja. HPP dan biaya tidak ikut terkirim.
- Halaman katalog memuat ulang data setiap 60 detik selama tab terlihat (`refreshMs` di `site-config.js`). Perubahan di admin langsung terbaca tanpa deploy ulang.
- Jika API gagal, halaman menampilkan pesan galat dan tombol **Coba lagi**. Data yang sudah tampil tetap terlihat, tetapi pemesanan dinonaktifkan sampai data berhasil dimuat ulang. Tidak ada sumber cadangan, supaya harga atau stok lama tidak terpakai untuk pesanan.

## Penyimpanan database

`src/config/db.js` menyimpan seluruh state (katalog, pesanan, mutasi kas, upah, pengaturan, akun) sebagai **satu dokumen JSON**. Urutan sumbernya:

1. **Supabase**: dipakai bila `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` (atau `SUPABASE_KEY`) diisi. Dokumen disimpan di tabel `cetakin_state` (ubah lewat `SUPABASE_TABLE`), baris `id = main_state` (ubah lewat `CETAKIN_STATE_ID`), kolom `data` (JSON) dan `updated_at`.
2. **Upstash/Vercel KV**: alternatif bila `KV_REST_API_URL` dan `KV_REST_API_TOKEN` diisi.
3. **File lokal `data/cetakin-db.json`**: hanya untuk pengembangan di komputer sendiri. Di Vercel tanpa database cloud, API mengembalikan 503.

Saat database masih kosong, state awal dibuat dari `data/catalog-seed.json`. Setelah itu seed **tidak dibaca lagi**; mengubah seed tidak mengubah katalog produksi. Pembaruan harga massal robotika memakai `tools/apply-audit-to-db.cjs`.

Foto yang diunggah dari admin dikompres di browser (lebar maks. 720 px, WebP) lalu disimpan sebagai data URL di dalam dokumen database. Untuk banyak foto, URL gambar HTTPS eksternal lebih hemat ukuran database.

## Kolom produk

| Kolom | Isi dan aturan |
| --- | --- |
| `id` | Kode unik dan tetap (huruf/angka/strip), misalnya `01-044`. Jangan ganti ID yang sudah dibagikan, karena link produk, paket kit (`kits.js`), dan panduan memakai ID ini. |
| `type` | `robotika` atau `gantungan-kunci`. |
| `name` | Nama produk. |
| `category` | Wajib untuk robotika, misalnya `Sensor`. |
| `origin` | Wajib untuk ganci, misalnya `Desain Cetakin`. |
| `price` | Harga jual dalam rupiah. |
| `cost_price`, `cost_full` | HPP dan biaya impas. **Internal**, tidak dikirim ke website publik. |
| `unit` | Satuan jual (`pcs`, `m`, `cm`, `kg`, dll.). Satuan non-`pcs` boleh desimal. |
| `stock` | Stok siap pesan. `0` menonaktifkan tombol beli. |
| `image_url` | URL HTTPS gambar atau foto yang diunggah dari admin. Kosong = gambar pengganti. |
| `description` | Deskripsi, isi paket, atau catatan. Boleh beberapa baris. |
| `material`, `dimensions`, `weight_grams` | Opsional. |
| `active` | Ditampilkan di web atau disembunyikan (draft). |
| `featured` | Diprioritaskan pada urutan **Pilihan Cetakin**. |

## Stok dan pemesanan

Alur saat ini: **admin mengubah katalog → website membaca API → pengunjung mengirim draf WhatsApp → owner konfirmasi → admin mencatat pesanan di portal keuangan**.

Saat mencatat pesanan, centang **Kurangi stok produk di katalog secara otomatis** (aktif bawaan) mengurangi stok produk yang dipilih dari katalog. Stok juga bisa diubah manual dengan tombol `+`/`−` di tab Katalog.

Website publik tidak menyimpan pesanan pengunjung dan tidak memproses pembayaran. Draf WhatsApp tidak mengurangi stok; stok di halaman bukan reservasi sampai admin mencatat pesanannya.

## File lama yang masih ada

- `data/products-demo.csv`: katalog contoh. Hanya dipakai bila `apiUrl` di `site-config.js` dikosongkan (mis. membuka HTML tanpa server), dan untuk tes.
- `data/products-template.csv`: contoh format CSV yang dibaca parser (`catalog-core.js`). Sekarang hanya dipakai tes, bukan template Google Sheets.

## Pemeriksaan setelah mengubah katalog

1. Buka `robotika.html` dan `gantungan-kunci.html`; pastikan produk baru muncul dalam ±1 menit.
2. Ubah satu stok ke `0` di admin; tombol beli produk itu harus nonaktif setelah halaman memuat ulang data.
3. Sembunyikan satu produk; produk itu harus hilang dari katalog dan `produk.html?id=...` menampilkan bahwa produk tidak tersedia.
4. Jalankan `npm test`. `tests/cart-kits.test.cjs` memastikan setiap kode produk di `kits.js` masih ada di seed.
