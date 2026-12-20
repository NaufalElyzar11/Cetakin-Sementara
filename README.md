# Website Cetakin

Website profil, katalog, dan portal admin Cetakin. Halaman publik memakai HTML, CSS, dan JavaScript biasa tanpa framework. Backend Express (`server.js` lokal, `api/index.js` di Vercel) melayani API katalog, login admin, dan keuangan. Data disimpan di Supabase (lihat [KATALOG.md](./KATALOG.md)).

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
- Cek harga dari file (`#cek-file`): pengunjung menarik file STL, 3MF, atau OBJ (maks. 200 MB). File dibaca di browser pengunjung, tidak diunggah ke server, jadi tidak menambah beban Vercel. Pengunjung hanya memilih layer, bahan, dan jumlah; posisi cetak, support, dinding, isian, dan brim dipilih otomatis. Hasilnya berat, waktu cetak kasar, ukuran, harga dengan kisaran ±15%, dan draf WhatsApp berisi semua angka tersebut. Ukuran bisa diubah dengan skala (%) atau dengan menulis panjang sisi terpanjang (mm); model yang melebihi area cetak mendapat tombol **Perkecil agar muat** (`scaleToFit`, `scaleForLongestSide` di `cetak-3d-core.js`). File tetap dikirim pengunjung sendiri di chat.
  - `cetak-3d-core.js`: pembaca file, pemilihan posisi cetak (support paling sedikit, posisi asli dipertahankan bila selisihnya kecil), deteksi support (overhang lebih landai dari 30°, jembatan datar ≤10 mm tidak ditopang), perhitungan berat, dan harga. Profil slicer yang ditiru ada di konstanta `PROFILE`: dinding 2 garis, atas 5 layer/min. 1 mm, bawah 3 layer/min. 0,5 mm, isian 15%, printer Anycubic Kobra X (260 × 260 × 260 mm).
  - `cetak-3d-worker.js`: menjalankan perhitungan di Web Worker agar halaman tidak macet; bila worker gagal dimuat, perhitungan jalan di halaman.
  - `cetak-3d-viewer.js`: pratinjau 3D WebGL tanpa library; bagian yang ditopang support berwarna oranye. Viewer yang sama dipakai mode 3D Clicker Lab (opsi `plate`, `view`, `spin`, `wheelZoom`, dan warna per segitiga).
  - Kalibrasi: berat model diuji terhadap PrusaSlicer 2.7 dengan profil yang sama pada 13 bentuk uji (kubus, bracket, gelas, casing, vas, torus, dll.); selisihnya −4% sampai +6%. Support lebih kasar (bisa selisih ±50%, biasanya bagian kecil dari total berat). Bandingkan 3–5 file pesanan nyata dengan berat di slicer workshop, lalu sesuaikan `PROFILE.calibration` (mis. 1,05 bila web selalu 5% lebih ringan) dan nilai `PROFILE` lain bila profil workshop berbeda.
- `clicker.html`: konfigurator pre-order 1–7 tombol, base solid/flexi/compact, enam bentuk base (termasuk Love dan Bunga 5 Kelopak), tiga font, dua belas simbol tertanam dari `clicker_keycaps_simbol_2_warna`, enam warna menurut bahan, harga, subtotal, draf WhatsApp, link desain, dan ekspor PNG. Pink hanya PLA; putih tersedia PLA/PETG; hitam, sky blue, orange, dan merah memakai PETG. Pasangan keycap dan huruf/simbol wajib satu bahan, sehingga pink hanya dipasangkan dengan putih atau pink. Simbol tetap wajib berbeda warna dari keycap. Bahan base bebas dikombinasikan karena dicetak terpisah. Lihat [CLICKER.md](./CLICKER.md).
- **Mode 3D Clicker Lab sedang disembunyikan.** Untuk menampilkannya lagi, hapus atribut `hidden` pada `.view-toggle` di `clicker.html`.
- Pratinjau Clicker Lab punya pilihan **2D / 3D** (bawaan 2D, pilihan terakhir diingat di browser). Mode 3D dibuat oleh `clicker-3d.js` dari kontur 2D yang sama di `clicker-assets.js`: base, keycap, dan huruf/simbol diekstrusi, lalu ditampilkan dengan `cetak-3d-viewer.js`. Kedua skrip baru dimuat saat 3D dipilih. Ukuran tampak atas mengikuti kontur CAD; tinggi (`HEIGHT` di `clicker-3d.js`), ring, dan tidak adanya tali hanyalah perkiraan visual. Klik tombol pada model memilih tombol untuk diedit; zoom memakai Ctrl + scroll atau cubit agar scroll biasa tetap menggulir halaman. Browser tanpa WebGL otomatis kembali ke 2D. "Unduh gambar" dan galeri tetap memakai gambar 2D. `tests/clicker-3d.test.cjs` memeriksa triangulasi semua base, huruf, dan simbol.
- Galeri **Contoh desain** di `clicker.html` diisi dari `clicker-gallery.js`. Isinya susunan contoh untuk inspirasi, bukan foto pesanan, dan setiap kartu diberi label "Contoh". Tombol "Pakai desain ini" membuka desain lewat link desain biasa. Tambah atau ubah contoh di file itu saja; `tests/clicker-gallery.test.cjs` gagal bila ada contoh yang tidak bisa dipesan menurut aturan Clicker Lab.
- Clicker sudah termasuk tali gantungan; warna tali dipilih Cetakin sesuai stok dan tidak dapat dikustom. Informasi ini tampil pada draf WhatsApp. FAQ menyertakan dua thumbnail foto asli clicker beserta tali yang dapat diperbesar melalui dialog.
- `robotika.html`: paket kit siap rakit, katalog dengan pencarian, kategori, rentang harga, stok tersedia, pengurutan, dan tombol **+ Keranjang** di setiap produk.
- Keranjang (`catalog.js`, fungsi murni di `catalog-core.js`): disimpan di browser pengunjung (localStorage), harga dan stok selalu dibaca ulang dari katalog terbaru, lalu seluruh isi dikirim sebagai satu draf WhatsApp. Tersedia di `robotika.html` dan `produk.html`.
- `kalkulator-daya.html` / `power-core.js` / `power.js` / `power.css`: kalkulator daya robotika. Pengunjung memilih komponen atau memuat paket kit (`?kit=<id>`), lalu melihat arus jalur 5 V dan motor/servo, apakah sumber (USB, LM2596, XL4005, lainnya) cukup dengan cadangan 25%, perkiraan lama baterai, peringatan wiring, link yang bisa dibagikan (`?c=`), dan draf WhatsApp. Angka arus di `COMPONENTS` ditandai `datasheet` atau `perkiraan` dan bisa diubah pengunjung; ganti dengan hasil ukur workshop bila sudah ada. Kode produk kit dipetakan di `PRODUCT_MAP`; tes `tests/power-core.test.cjs` gagal bila produk kit baru belum dipetakan. Kartu paket kit di `robotika.html` menautkan ke kalkulator ini.
- `kits.js`: daftar paket kit (kode produk + jumlah). Total paket dihitung otomatis dari harga katalog; komponen yang habis ditandai. Tes `tests/cart-kits.test.cjs` memastikan setiap kode produk masih aktif di data awal.
- `panduan.html` / `panduan/`: 21 guide komponen dengan wiring, kode yang bisa disalin, daftar isi, checklist alat, dan langkah periksa masalah. Mencakup semua sensor, driver, dan aktuator dari Excel; detail dan pembaruan konten ada di [PANDUAN.md](./PANDUAN.md). Halaman ini dihasilkan oleh `node tools/build-guides.cjs`; jangan edit HTML-nya langsung.
- Setelah wiring dan kode sebuah panduan diuji pada unit fisik, isi tanggalnya di `testedOnUnit` (bagian akhir `guide-data.js`), lalu jalankan `node tools/build-guides.cjs`. Catatan “belum diuji” berganti menjadi “✓ sudah diuji di workshop Cetakin”.
- `gantungan-kunci.html`: katalog dengan filter asal desain/seri.
- `produk.html?id=...`: satu gambar, harga, stok, deskripsi, spesifikasi, jumlah, subtotal, tautan produk, rekomendasi, dan pesanan WhatsApp.
  - Halaman ini dikirim oleh server (`src/controllers/productPageController.js`), bukan file statis. Untuk produk aktif, judul, deskripsi, canonical, dan tag Open Graph diisi nama, harga, dan foto produk, sehingga link yang dibagikan di WhatsApp/Facebook menampilkan produknya. Foto hanya dipakai bila `image_url` berupa alamat `https://`; selain itu tetap memakai `og-robotika.jpg`. CDN Vercel menyimpan hasilnya 5 menit per alamat (`s-maxage=300`).
  - Server juga menambahkan data terstruktur `Product` (harga dan stok) untuk Google. Produk yang sudah dihapus atau dinonaktifkan dikirim dengan `noindex`.
- `/sitemap-produk.xml` (`src/controllers/sitemapController.js`): daftar semua produk aktif, dibuat dari katalog dan dirujuk di `robots.txt`. `sitemap.xml` tetap untuk halaman biasa.
- `404.html`: halaman untuk alamat yang salah. Semua tautannya diawali `/` karena bisa tampil di alamat bertingkat seperti `/panduan/...`.
- **Klik WhatsApp**: `contact.js` mengirim asal klik (halaman, produk, atau keranjang) ke `POST /api/wa-click`, dan Ringkasan admin menampilkan totalnya 30 hari terakhir. Yang disimpan hanya angka per hari, tanpa isi pesan, nomor, atau alamat IP. Datanya di baris `main_state--side--klik-wa-TAHUN-BULAN` pada tabel Supabase yang sama (lokal: `data/side/`), terpisah dari database utama. Vercel Web Analytics tidak dipakai untuk ini karena event khusus tidak tersedia di paket Hobby.
- Kategori robotika dibakukan di `src/services/categories.js`. Nama lama seperti "aktuator" atau "Baterai" otomatis masuk ke "Motor & Servo" dan "Baterai & Holder"; kategori baru yang belum dikenal tetap dipakai apa adanya.
- `site-config.js`: nomor WhatsApp, alamat API katalog, interval pembaruan.
- `catalog-core.js`: parser CSV dari API, validasi, filter, dan format pesan Nama produk yang seluruhnya HURUF BESAR dirapikan hanya saat ditampilkan (`displayName`); data dan pesan WhatsApp tetap memakai nama asli.
- `catalog.js` / `catalog.css`: interaksi dan tampilan katalog/detail.
- `contact.js`: pesan WhatsApp konsultasi/kontak; `app.js`: menu dan clicker.
- `admin.html` / `admin.js`: portal admin (login per peran), dashboard keuangan, buku kas, kalkulator HPP, nota pembeli (PDF/PNG), kelola katalog, dan pengaturan.
- Dashboard admin memuat grafik **omzet & laba kotor 6 bulan** dan **produk terlaris** (`admin-report-core.js` menghitung, `admin-report.js` menggambar). Angkanya mengikuti aturan KPI: omzet diakui di bulan pesanan selesai, dan HPP pesanan batal tetap dihitung sebagai biaya. Bila filter bulan aktif, grafik berakhir di bulan itu. Tiap grafik punya tampilan tabel.
- Tombol **Unduh CSV** di tabel pesanan dan mutasi kas mengunduh semua baris yang lolos filter dan pencarian (bukan hanya halaman yang tampil). Formatnya pemisah `;` dan UTF-8 agar langsung rapi di Excel berbahasa Indonesia.
- Ringkasan admin juga menampilkan **Tagihan belum lunas** (semua bulan, dari yang paling lama) dan **Stok menipis**. Batas stok diatur per produk di kolom "Batas stok menipis"; kosong berarti 2, dan 0 berarti tidak diperingatkan (untuk barang pre-order).
- Tombol **WhatsApp** di tabel pesanan membuka chat pelanggan berisi tahap pesanan, link cek status, dan sisa tagihan. Pesan tetap dikirim manual. Nomor pelanggan bisa diisi di form pesanan; bila kosong, admin ditanya sekali lalu nomornya disimpan.
- Tab **Pengaturan & Akun**:
  - **Riwayat aktivitas**: siapa mengubah apa, 1.000 entri terakhir (`src/services/audit.js`). Admin divisi hanya melihat divisinya.
  - **Sampah**: pesanan, mutasi, upah, dan produk yang dihapus bisa dipulihkan selama 30 hari.
  - **Cadangan database** (owner): salinan otomatis sekali sehari sebelum perubahan pertama, disimpan 30 hari. Bisa diunduh, dipulihkan, atau dipulihkan dari file JSON. Akun dan password tidak ikut diunduh atau dipulihkan.
  - **Keluarkan perangkat lain**, dan mengganti password otomatis mengeluarkan perangkat lain. Di perangkat lain, perubahan ini berlaku paling lama 15 detik kemudian.
- `cek-pesanan.html` (alamat pendek `/cek?kode=...`) / `cek-pesanan.js` / `order-status-core.js`: pelanggan mengecek tahap pesanan dengan kode acak `CTK-XXXX-XXXX` yang tercetak di nota.
  - Setiap pesanan baru otomatis mendapat kode. Pesanan lama diberi kode saat dashboard admin pertama kali dibuka.
  - Admin mengubah tahap (antre → dicetak/disiapkan → siap diambil atau dikirim) di kolom Status tabel pesanan. Selesai/Batal tetap mengikuti status keuangan.
  - Tombol kode di kolom ID menyalin link untuk dikirim ke pelanggan.
  - Endpoint publik `GET /api/order-status` dibatasi 40 permintaan per 15 menit per IP. Endpoint ini hanya mengirim tahap, isi pesanan, status bayar, dan nama yang disamarkan: tanpa ID internal, HPP, catatan, atau bukti bayar.
- `src/`: backend Express (routes, controllers, middleware auth, `config/db.js` untuk Supabase/KV/file lokal).
- `data/catalog-seed.json`: isi katalog awal saat database masih kosong. Setelah database terisi, seed tidak dibaca lagi.
- `data/products-template.csv` dan `data/products-demo.csv`: contoh format CSV dan katalog contoh, sekarang hanya untuk tes dan pengembangan tanpa server.

Katalog publik dibaca dari `GET /api/catalog?format=csv`, yaitu database yang dikelola lewat portal admin. **Google Sheets sudah tidak dipakai.** Jika API gagal, halaman menampilkan galat dan tombol coba lagi tanpa beralih ke sumber lain. Detail alur data, kolom produk, dan stok ada di [KATALOG.md](./KATALOG.md).

## Alur pemesanan

Pemesanan dan konsultasi menuju **0858 2280 1431**, dengan draf pesan sesuai konteks. Clicker menyertakan urutan tombol, base beserta warna dan bahannya, warna badan serta simbol/huruf dan bahan setiap tombol, font, jumlah pcs, subtotal, catatan, dan link versi 2 untuk membuka ulang desain. Link versi 1 tetap terbaca; karakter koleksi lama harus dipilih ulang dari simbol baru sebelum memesan. Pasangan keycap dan huruf/simbol beda bahan harus disesuaikan sebelum memesan atau mengekspor. Katalog menyertakan produk, jumlah, harga, subtotal, dan tautan. Pengunjung tetap harus menekan kirim sendiri di WhatsApp. Gambar clicker bisa diunduh sebagai PNG lalu dilampirkan sendiri di chat.

Email `bjbcetakin@gmail.com` tetap tersedia sebagai kontak umum. Situs publik tidak menyimpan pesanan pengunjung, tidak memproses pembayaran, dan tidak mengurangi stok otomatis. Setelah konfirmasi, admin mencatat pesanan di portal keuangan; dari sana tersedia nota pembeli, dan stok produk katalog bisa dikurangi otomatis. Stok di halaman bukan reservasi.

## Hosting

**Vercel:** `vercel.json` mengatur preset **Other** dan menjalankan `node tools/build-public.cjs` untuk menyalin aset yang diizinkan ke `dist-public`. Vercel melayani file statis dari folder tersebut dan tetap menjalankan fungsi `api/index.js`. Pengecualian: `produk.html` sengaja tidak disalin ke `dist-public`; `vercel.json` meneruskannya ke `api/index.js` (dan menyertakan file itu lewat `includeFiles`) agar tag per produk terisi. Jika repositori berisi seluruh proyek induk, pilih direktori website sebagai Root Directory. [Dokumentasi konfigurasi](https://vercel.com/docs/builds/configure-a-build).

Sebelum deploy, siapkan database cloud Supabase atau KV dan tetapkan `JWT_SECRET` acak minimal 32 byte di environment hosting. Jika database cloud belum tersedia, API mengembalikan 503 dan katalog publik menampilkan pesan galat. Portal admin produksi menolak password bawaan pengembangan. Saat membuat database baru, gunakan `OWNER_PASSWORD` yang unik untuk menyiapkan akun owner.

Catatan penyimpanan:

- **Simpan bersamaan:** bila dua admin menyimpan pada saat yang sama, server mengulang perubahan kedua di atas data terbaru; data admin pertama tidak tertimpa. Pada Vercel KV, perubahan terakhir tetap menang karena KV tidak punya simpan bersyarat.
- **Cadangan** disimpan sebagai baris `main_state--backup--TANGGAL` di tabel Supabase yang sama (lokal: `data/backups/`, tidak masuk git).
- **Foto produk:** buat bucket publik bernama `produk` di Supabase Storage (atau atur nama lain lewat `SUPABASE_BUCKET`) dan pakai `SUPABASE_SERVICE_ROLE_KEY` di server. Tanpa bucket, foto tetap bisa dipakai tetapi disimpan langsung di database seperti sebelumnya.
- **Pulihkan dari file** dibatasi ukuran request Vercel (sekitar 4,5 MB). Untuk data lebih besar, pulihkan dari daftar cadangan.

Untuk penggunaan komersial Cetakin, pilih paket yang mengizinkannya; **Vercel Hobby ditujukan untuk penggunaan pribadi nonkomersial**. [Ketentuan Hobby](https://vercel.com/docs/plans/hobby).

**GitHub tetap dapat dipakai sebagai repositori sumber kode.** GitHub Pages tidak disarankan untuk versi katalog penjualan ini: kebijakannya membatasi penggunaan untuk menjalankan bisnis daring atau situs yang berfokus memfasilitasi transaksi komersial. [Batasan GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

Semua tautan halaman/aset lokal bersifat relatif, kecuali di `404.html`.

## Pemeriksaan pengembangan

```powershell
npm test
```

Pada lingkungan yang membatasi pembuatan child process, gunakan `node --test --test-isolation=none tests/catalog-core.test.cjs tests/clicker-core.test.cjs`.

Tes mencakup CSV multibaris/kutipan, data rusak, produk nonaktif, filter, URL gambar, validasi jumlah, dan pesan pesanan. Tidak membutuhkan npm install.

Tinjau kedua katalog, stok habis, detail produk, filter kosong, menu ponsel, serta konfigurator clicker melalui server lokal (`node server.js`).

## Konten sebelum publikasi

- Produk, harga, stok, spesifikasi, dan gambar dikelola di portal admin.
- Preview konfigurator clicker memakai ilustrasi; FAQ menyediakan dua foto asli produk beserta tali.
- Owner: **Naufal Elyzar** dan **M. Fadlianur**, nama saja.
- Instagram `@cetakin.bjb`, TikTok `@cetakin_bjb`. Ulasan Google: https://share.google/YHYClIMpTH0jfxGHk
- Canonical, `sitemap.xml`, `robots.txt`, dan gambar Open Graph (`assets/og/`) memakai domain `https://www.cetak-in.my.id`. Jika domain utama berbeda (misalnya tanpa `www`), ganti di semua halaman, `sitemap.xml`, `robots.txt`, dan konstanta `SITE` di `tools/build-guides.cjs`. Tag pratinjau per produk diisi server (lihat bagian `produk.html` di atas). Gambarnya adalah foto produk apa adanya, bukan kartu 1200×630 dengan nama dan harga.
- Portal admin tidak lagi ditautkan dari footer publik. Buka langsung `/admin`.
- File bisnis, QRIS, model 3D, dan spreadsheet keuangan di folder induk tidak diperlukan untuk deployment website.
