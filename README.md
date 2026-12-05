# Website Cetakin

Website profil dan katalog Cetakin dalam satu folder mandiri, memakai HTML, CSS, dan JavaScript tanpa PHP, dependensi aplikasi, atau proses build.

## Jalankan lokal (Full-Stack Node.js + Express.js)

Jalankan server backend + frontend dari folder proyek:

```powershell
node server.js
```

Lalu buka di browser:
- **Website Katalog Publik**: `http://localhost:8080/`
- **Portal Admin & Keuangan (`owner`, `admin_3d`, `admin_robotika`)**: `http://localhost:8080/admin.html`

> **Catatan**: Jangan lagi menggunakan `python -m http.server 4173` karena fitur Login, Keuangan, dan CRUD Katalog membutuhkan backend API Express.js (`server.js`).

## Halaman dan fitur

- `index.html`: hero dengan empat jalur kebutuhan (cetak 3D, robotika, clicker, jasa projek), foto hasil asli dan testimoni, ringkasan harga cetak 3D, preview Clicker Lab, robotika & panduan, cuplikan jasa projek, cerita brand, kontak, serta data LocalBusiness (JSON-LD).
- `cetak-3d.html` / `cetak-3d.js` / `cetak-3d.css`: cek harga dari file 3D, daftar harga per gram (PLA & PETG), kalkulator dari berat, form pesanan yang menyusun pesan WhatsApp, perbandingan bahan, proses, dan FAQ. Harga ada di dua tempat: tabel HTML di `cetak-3d.html` dan konstanta `PRICE_PER_GRAM` di `cetak-3d-core.js` (juga ringkasannya di `index.html`); ubah bersamaan. Tes `tests/cetak-3d-core.test.cjs` gagal bila tabel dan konstanta berbeda.
- Cek harga dari file (`#cek-file`): pengunjung menarik file STL, 3MF, atau OBJ (maks. 200 MB). File dibaca di browser pengunjung, tidak diunggah ke server, jadi tidak menambah beban Vercel. Pengunjung hanya memilih layer, bahan, dan jumlah; posisi cetak, support, dinding, isian, dan brim dipilih otomatis. Hasilnya berat, waktu cetak kasar, ukuran, harga dengan kisaran ±15%, dan draf WhatsApp berisi semua angka tersebut. File tetap dikirim pengunjung sendiri di chat.
  - `cetak-3d-core.js`: pembaca file, pemilihan posisi cetak (support paling sedikit, posisi asli dipertahankan bila selisihnya kecil), deteksi support (overhang lebih landai dari 30°, jembatan datar ≤10 mm tidak ditopang), perhitungan berat, dan harga. Profil slicer yang ditiru ada di konstanta `PROFILE`: dinding 2 garis, atas 5 layer/min. 1 mm, bawah 3 layer/min. 0,5 mm, isian 15%, printer Anycubic Kobra X (260 × 260 × 260 mm).
  - `cetak-3d-worker.js`: menjalankan perhitungan di Web Worker agar halaman tidak macet; bila worker gagal dimuat, perhitungan jalan di halaman.
  - `cetak-3d-viewer.js`: pratinjau 3D WebGL tanpa library; bagian yang ditopang support berwarna oranye.
  - Kalibrasi: berat model diuji terhadap PrusaSlicer 2.7 dengan profil yang sama pada 13 bentuk uji (kubus, bracket, gelas, casing, vas, torus, dll.); selisihnya −4% sampai +6%. Support lebih kasar (bisa selisih ±50%, biasanya bagian kecil dari total berat). Bandingkan 3–5 file pesanan nyata dengan berat di slicer workshop, lalu sesuaikan `PROFILE.calibration` (mis. 1,05 bila web selalu 5% lebih ringan) dan nilai `PROFILE` lain bila profil workshop berbeda.
- `clicker.html`: konfigurator pre-order 1–7 tombol, base solid/flexi/compact, enam bentuk base (termasuk Love dan Bunga 5 Kelopak), tiga font, dua belas simbol tertanam dari `clicker_keycaps_simbol_2_warna`, enam warna menurut bahan, harga, subtotal, draf WhatsApp, link desain, dan ekspor PNG. Pink hanya PLA; putih tersedia PLA/PETG; hitam, sky blue, orange, dan merah memakai PETG. Pasangan keycap dan huruf/simbol wajib satu bahan, sehingga pink hanya dipasangkan dengan putih atau pink. Simbol tetap wajib berbeda warna dari keycap. Bahan base bebas dikombinasikan karena dicetak terpisah. Lihat [CLICKER.md](./CLICKER.md).
- Clicker sudah termasuk tali gantungan; warna tali dipilih Cetakin sesuai stok dan tidak dapat dikustom. Informasi ini tampil pada draf WhatsApp. FAQ menyertakan dua thumbnail foto asli clicker beserta tali yang dapat diperbesar melalui dialog.
- `robotika.html`: paket kit siap rakit, katalog dengan pencarian, kategori, rentang harga, stok tersedia, pengurutan, dan tombol **+ Keranjang** di setiap produk.
- Keranjang (`catalog.js`, fungsi murni di `catalog-core.js`): disimpan di browser pengunjung (localStorage), harga dan stok selalu dibaca ulang dari katalog terbaru, lalu seluruh isi dikirim sebagai satu draf WhatsApp. Tersedia di `robotika.html` dan `produk.html`.
- `kits.js`: daftar paket kit (kode produk + jumlah). Total paket dihitung otomatis dari harga katalog; komponen yang habis ditandai. Tes `tests/cart-kits.test.cjs` memastikan setiap kode produk masih aktif di data awal.
- `panduan.html` / `panduan/`: 21 guide komponen dengan wiring, kode yang bisa disalin, daftar isi, checklist alat, dan langkah periksa masalah. Mencakup semua sensor, driver, dan aktuator dari Excel; detail dan pembaruan konten ada di [PANDUAN.md](./PANDUAN.md). Halaman ini dihasilkan oleh `node tools/build-guides.cjs`; jangan edit HTML-nya langsung.
- Setelah wiring dan kode sebuah panduan diuji pada unit fisik, isi tanggalnya di `testedOnUnit` (bagian akhir `guide-data.js`), lalu jalankan `node tools/build-guides.cjs`. Catatan “belum diuji” berganti menjadi “✓ sudah diuji di workshop Cetakin”.
- `gantungan-kunci.html`: katalog dengan filter asal desain/seri.
- `produk.html?id=...`: satu gambar, harga, stok, deskripsi, spesifikasi, jumlah, subtotal, tautan produk, rekomendasi, dan pesanan WhatsApp.
- `site-config.js`: nomor WhatsApp, sumber CSV, interval pembaruan.
- `catalog-core.js`: parser CSV, validasi, filter, dan format pesan.
- `catalog.js` / `catalog.css`: interaksi dan tampilan katalog/detail.
- `contact.js`: pesan WhatsApp konsultasi/kontak; `app.js`: menu dan clicker.
- `data/products-template.csv`: template impor Google Sheets dengan baris petunjuk nonaktif.
- `data/products-demo.csv` dan `assets/catalog/`: data serta ilustrasi demonstrasi.

Sumber CSV Google Sheets sudah diisi di `site-config.js`. Jika `csvUrl` dikosongkan, katalog memakai data contoh dan pesanan produk berlabel simulasi. Sumber perlu mengikuti format yang divalidasi parser; petunjuk pengisian, URL gambar, dan stok ada di [KATALOG.md](./KATALOG.md).

## Alur pemesanan

Pemesanan dan konsultasi menuju **0858 2280 1431**, dengan draf pesan sesuai konteks. Clicker menyertakan urutan tombol, base beserta warna dan bahannya, warna badan serta simbol/huruf dan bahan setiap tombol, font, jumlah pcs, subtotal, catatan, dan link versi 2 untuk membuka ulang desain. Link versi 1 tetap terbaca; karakter koleksi lama harus dipilih ulang dari simbol baru sebelum memesan. Pasangan keycap dan huruf/simbol beda bahan harus disesuaikan sebelum memesan atau mengekspor. Katalog menyertakan produk, jumlah, harga, subtotal, dan tautan. Pengunjung tetap harus menekan kirim sendiri di WhatsApp. Gambar clicker bisa diunduh sebagai PNG lalu dilampirkan sendiri di chat.

Email `bjbcetakin@gmail.com` tetap tersedia sebagai kontak umum. Situs tidak menyimpan pesanan, memproses pembayaran, atau mengurangi stok otomatis. Owner memperbarui stok di spreadsheet setelah konfirmasi. Publikasi Google Sheets dapat tertunda beberapa menit, sehingga ini bukan reservasi stok realtime.

## Hosting

**Vercel:** `vercel.json` mengatur preset **Other** dan menjalankan `node tools/build-public.cjs` untuk menyalin aset yang diizinkan ke `dist-public`. Vercel melayani file statis dari folder tersebut dan tetap menjalankan fungsi `api/index.js`. Jika repositori berisi seluruh proyek induk, pilih direktori website sebagai Root Directory. [Dokumentasi konfigurasi](https://vercel.com/docs/builds/configure-a-build).

Sebelum deploy, siapkan database cloud Supabase atau KV dan tetapkan `JWT_SECRET` acak minimal 32 byte di environment hosting. Jika database cloud belum tersedia, API mengembalikan 503 dan katalog publik mencoba sumber CSV cadangan. Portal admin produksi menolak password bawaan pengembangan. Saat membuat database baru, gunakan `OWNER_PASSWORD` yang unik untuk menyiapkan akun owner.

Untuk penggunaan komersial Cetakin, pilih paket yang mengizinkannya; **Vercel Hobby ditujukan untuk penggunaan pribadi nonkomersial**. [Ketentuan Hobby](https://vercel.com/docs/plans/hobby).

**GitHub tetap dapat dipakai sebagai repositori sumber kode.** GitHub Pages tidak disarankan untuk versi katalog penjualan ini: kebijakannya membatasi penggunaan untuk menjalankan bisnis daring atau situs yang berfokus memfasilitasi transaksi komersial. [Batasan GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

Semua tautan halaman/aset lokal bersifat relatif sehingga kode tetap portabel ke hosting statis yang sesuai. Revisi ini belum di-commit, di-push, atau dideploy oleh agen.

## Pemeriksaan pengembangan

```powershell
npm test
```

Pada lingkungan yang membatasi pembuatan child process, gunakan `node --test --test-isolation=none tests/catalog-core.test.cjs tests/clicker-core.test.cjs`.

Tes mencakup CSV multibaris/kutipan, data rusak, produk nonaktif, filter, URL gambar, validasi jumlah, dan pesan pesanan. Tidak membutuhkan npm install.

Tinjau kedua katalog, stok habis, detail produk, filter kosong, menu ponsel, serta konfigurator clicker melalui server lokal. Integrasi sumber Google Sheets asli baru dapat diverifikasi setelah URL publik diberikan.

## Konten sebelum publikasi

- Masukkan produk, harga, stok, spesifikasi, serta gambar nyata dan isi URL CSV.
- Preview konfigurator clicker memakai ilustrasi; FAQ menyediakan dua foto asli produk beserta tali.
- Owner: **Naufal Elyzar** dan **M. Fadlianur**, nama saja.
- Instagram `@cetakin.bjb`, TikTok `@cetakin_bjb`. Ulasan Google: https://share.google/YHYClIMpTH0jfxGHk
- Canonical, `sitemap.xml`, `robots.txt`, dan gambar Open Graph (`assets/og/`) memakai domain `https://www.cetak-in.my.id`. Jika domain utama berbeda (misalnya tanpa `www`), ganti di semua halaman, `sitemap.xml`, `robots.txt`, dan konstanta `SITE` di `tools/build-guides.cjs`. Metadata detail produk diubah oleh JavaScript; preview sosial per produk belum digenerasi di server.
- Portal admin tidak lagi ditautkan dari footer publik. Buka langsung `/admin`.
- File bisnis, QRIS, model 3D, dan spreadsheet keuangan di folder induk tidak diperlukan untuk deployment website.
