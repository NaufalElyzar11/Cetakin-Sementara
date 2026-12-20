(function (root) {
  'use strict';
  const number = root.CETAKIN_CONFIG?.whatsappNumber || '6285822801431';
  const messages = {
    project: 'Halo Kak, saya ingin membahas jasa projek di Cetakin.\n\nKebutuhan/fungsi alat: \nPengguna dan lokasi pemakaian: \nReferensi/sketsa (jika ada): \nPerkiraan anggaran: \nTarget waktu selesai: \n\nMohon bantuannya untuk membahas lingkup pengerjaan dan estimasi biayanya. Terima kasih.',
    custom: 'Halo Kak, saya ingin berdiskusi tentang jasa cetak 3D custom di Cetakin.\n\nKebutuhan/produk: \nUkuran perkiraan: \nJumlah: \nFile desain/referensi: \nTarget waktu selesai: \n\nMohon arahan mengenai bahan, proses, dan estimasi biayanya. Terima kasih.',
    idea: 'Halo Kak, saya ingin berkonsultasi tentang ide produk yang ingin saya cetak di Cetakin.\n\nIde/kebutuhan saya: \n\nMohon bantuannya untuk membahas bentuk dan proses yang sesuai. Terima kasih.',
    general: 'Halo Kak, saya ingin mendapatkan informasi tentang produk dan layanan Cetakin. Mohon bantuannya. Terima kasih.',
  };
  function url(message) { return `https://wa.me/${number}?text=${encodeURIComponent(message)}`; }
  root.CetakinContact = { url, messages };
  document.querySelectorAll('[data-wa-context]').forEach((link) => {
    link.href = url(messages[link.dataset.waContext] || messages.general);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  });

  // Catat klik tombol WhatsApp (hanya halaman/produk, tanpa isi pesan) untuk kartu di dashboard admin.
  const names = { '': 'beranda', index: 'beranda', cek: 'cek-pesanan' };
  const pages = ['beranda', 'cetak-3d', 'clicker', 'robotika', 'kalkulator-daya', 'panduan', 'projek', 'cek-pesanan'];
  function clickSource(link) {
    if (link.classList.contains('cart-order')) return { cart: true };
    const path = root.location.pathname;
    const file = path.split('/').pop().replace(/\.html$/, '');
    const product = file === 'produk' && new URLSearchParams(root.location.search).get('id');
    if (product) return { product };
    const page = path.startsWith('/panduan/') ? 'panduan' : names[file] || file;
    return { page: pages.includes(page) ? page : 'lainnya' };
  }
  let lastLink = null, lastTime = 0;
  function track(event) {
    if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
    const link = event.target.closest?.('a[href^="https://wa.me/"]');
    // Klik ganda pada tombol yang sama dihitung sekali.
    if (!link || (link === lastLink && Date.now() - lastTime < 3000)) return;
    lastLink = link; lastTime = Date.now();
    const body = new Blob([JSON.stringify(clickSource(link))], { type: 'application/json' });
    try { root.navigator.sendBeacon?.('/api/wa-click', body); } catch (_) { /* WhatsApp tetap terbuka */ }
  }
  document.addEventListener('click', track);
  document.addEventListener('auxclick', track);
})(window);
