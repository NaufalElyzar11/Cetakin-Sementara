// Galeri contoh desain clicker di clicker.html.
// Ini CONTOH SUSUNAN untuk inspirasi, bukan foto pesanan pelanggan. Edit/tambah di sini saja:
//   letters: huruf A–Z / angka 1–9; simbol ditulis 'symbol-love', 'symbol-star', dst. (lihat clicker-assets.js)
//   cap/ink: white, black, blue, orange, red, pink, purple, brown, beige
//   Pink/ungu/coklat/beige khusus PLA: padukan hanya dengan sesama PLA, putih, atau hitam.
//   shape: round, hex, gear, feet, love, flower, biscuit, toast, bubble
//   mode: solid, flexi, compact (biscuit/toast/bubble tanpa flexi); font: nunito, bungee, dynapuff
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
      note: 'Empat huruf nama dengan base bunga pink.',
      design: { shape: 'flower', mode: 'compact', base: 'pink', font: 'dynapuff', keys: [...'RINA'].map((c) => key(c, 'white', 'pink')) },
    },
    {
      id: 'inisial-love',
      title: 'Inisial pasangan',
      note: 'Dua inisial dengan simbol hati di tengah.',
      design: { shape: 'love', mode: 'compact', base: 'red', font: 'nunito', keys: [key('A', 'white', 'red'), key('symbol-love', 'white', 'red'), key('D', 'white', 'red')] },
    },
    {
      id: 'wasd-gamer',
      title: 'WASD gamer',
      note: 'Tombol hitam bertulisan putih di base gear.',
      design: { shape: 'gear', mode: 'flexi', base: 'black', font: 'bungee', keys: [...'WASD'].map((c) => key(c, 'black', 'white')) },
    },
    {
      id: 'meow',
      title: 'Pecinta kucing',
      note: 'Simbol kucing dan tulisan MEOW di base kaki lucu.',
      design: { shape: 'feet', mode: 'compact', base: 'orange', font: 'dynapuff', keys: [key('symbol-cat', 'white', 'orange'), ...[...'MEOW'].map((c) => key(c, 'orange', 'white'))] },
    },
    {
      id: 'kota-bintang',
      title: 'Kode kota',
      note: 'Singkatan kota asal dengan bintang di ujung.',
      design: { shape: 'hex', mode: 'compact', base: 'blue', font: 'bungee', keys: [...'BJB'].map((c) => key(c, 'white', 'blue')).concat(key('symbol-star', 'blue', 'white')) },
    },
    {
      id: 'robot-hi',
      title: 'Robot menyapa',
      note: 'Sapaan HI dan simbol robot di base biskuit.',
      design: { shape: 'biscuit', mode: 'compact', base: 'beige', font: 'nunito', keys: [key('H', 'white', 'brown'), key('I', 'white', 'brown'), key('symbol-robot', 'white', 'brown')] },
    },
    {
      id: 'satu-paw',
      title: 'Satu tombol',
      note: 'Paling sederhana: satu simbol telapak.',
      design: { shape: 'flower', mode: 'solid', base: 'purple', font: 'nunito', keys: [key('symbol-paw', 'white', 'purple')] },
    },
    {
      id: 'angka-roti',
      title: 'Nomor favorit',
      note: 'Dua angka dan bintang di base roti.',
      design: { shape: 'toast', mode: 'compact', base: 'brown', font: 'bungee', keys: [key('2', 'white', 'brown'), key('7', 'white', 'brown'), key('symbol-star', 'white', 'brown')] },
    },
  ];

  return { DESIGNS };
});
