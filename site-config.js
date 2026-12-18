// Katalog publik dibaca dari API server (`/api/catalog`), yang mengambil data
// dari database (Supabase di produksi) dan dikelola lewat portal admin.
// apiUrl kosong = katalog contoh dari demoUrl, hanya untuk pengembangan tanpa server.
window.CETAKIN_CONFIG = Object.freeze({
  whatsappNumber: '6285822801431',
  catalog: {
    apiUrl: './api/catalog?format=csv',
    demoUrl: './data/products-demo.csv',
    refreshMs: 60000,
    timeoutMs: 12000,
  },
});
