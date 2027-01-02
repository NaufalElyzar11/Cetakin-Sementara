// Galeri contoh desain clicker di clicker.html.
// Ini CONTOH SUSUNAN untuk inspirasi, bukan foto pesanan pelanggan. Edit/tambah di sini saja:
//   letters: huruf A–Z / angka 1–9; simbol ditulis 'symbol-love', 'symbol-star', dst. (lihat clicker-assets.js)
//   cap/ink: white, black, blue, orange, red, pink, purple, brown, beige
//   Pink/ungu/coklat/beige khusus PLA: padukan hanya dengan sesama PLA, putih, atau hitam.
//   shape: round, hex, gear, feet, love, flower, biscuit, toast, bubble
//   mode: solid, flexi, compact (biscuit/toast/bubble tanpa flexi); font: nunito, bungee, dynapuff
//   charms (opsional, maks 2): 'charm-cokelat', 'charm-cookie', 'charm-beruang', 'charm-toast'
// tests/clicker-gallery.test.cjs memastikan setiap desain lolos aturan Clicker Lab.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinClickerGallery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const key = (value, cap = 'white', ink = 'black') => ({ type: String(value).startsWith('symbol-') ? 'emoji' : 'letter', value, cap, ink });

  const DESIGNS = [
    {
      id: 'nama-pink',
      title: 'Nama sendiri',
      note: 'Empat huruf nama dengan base bunga pink tanpa charm.',
      design: { shape: 'flower', mode: 'compact', base: 'pink', font: 'dynapuff', charms: [], keys: [...'RINA'].map((c) => key(c, 'white', 'pink')) },
    },
    {
      id: 'cafe-choco-latte',
      title: 'Choco Latte',
      note: 'Base Cokelat Bubble dengan keycap beige dan charm Blok Cokelat Kaget.',
      design: { shape: 'bubble', mode: 'solid', base: 'brown', font: 'dynapuff', charms: ['charm-cokelat'], keys: [...'CAFE'].map((c) => key(c, 'beige', 'brown')) },
    },
    {
      id: 'inisial-love',
      title: 'Inisial pasangan',
      note: 'Dua inisial dengan simbol hati di tengah, tampil ringkas tanpa charm.',
      design: { shape: 'love', mode: 'compact', base: 'red', font: 'nunito', charms: [], keys: [key('A', 'white', 'red'), key('symbol-love', 'white', 'red'), key('D', 'white', 'red')] },
    },
    {
      id: 'cafe-butter-cookie',
      title: 'Butter Cookie',
      note: 'Base Biskuit Gelombang beige berpadu charm Choco-Chip Cookie.',
      design: { shape: 'biscuit', mode: 'solid', base: 'beige', font: 'nunito', charms: ['charm-cookie'], keys: [...'KUE'].map((c) => key(c, 'brown', 'beige')).concat(key('symbol-star', 'brown', 'beige')) },
    },
    {
      id: 'wasd-gamer',
      title: 'WASD gamer',
      note: 'Tombol hitam bertulisan putih di base gear flexi.',
      design: { shape: 'gear', mode: 'flexi', base: 'black', font: 'bungee', charms: [], keys: [...'WASD'].map((c) => key(c, 'black', 'white')) },
    },
    {
      id: 'angka-roti',
      title: 'Roti polos',
      note: 'Base Roti Toast tanpa charm tambahan: dua angka favorit dan bintang.',
      design: { shape: 'toast', mode: 'compact', base: 'brown', font: 'bungee', charms: [], keys: [key('2', 'white', 'brown'), key('7', 'white', 'brown'), key('symbol-star', 'white', 'brown')] },
    },
    {
      id: 'cafe-toast-bear',
      title: 'Bakery Toast & Bear',
      note: 'Paket dua charm (Roti Toast dan Beruang Mini) di base Roti Toast beige.',
      design: { shape: 'toast', mode: 'solid', base: 'beige', font: 'dynapuff', charms: ['charm-toast', 'charm-beruang'], keys: [...'YUM'].map((c) => key(c, 'brown', 'white')).concat(key('symbol-bear', 'brown', 'beige')) },
    },
    {
      id: 'satu-paw',
      title: 'Satu tombol',
      note: 'Paling sederhana: satu simbol telapak di base bunga ungu.',
      design: { shape: 'flower', mode: 'solid', base: 'purple', font: 'nunito', charms: [], keys: [key('symbol-paw', 'white', 'purple')] },
    },
  ];

  return { DESIGNS };
});
