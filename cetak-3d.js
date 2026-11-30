(() => {
  'use strict';
  // Harga per gram mengikuti daftar harga cetak 3D. Ubah bersama tabel di cetak-3d.html.
  const PRICE_PER_GRAM = { '0.28': 400, '0.20': 600, '0.16': 750, '0.12': 850, '0.10': 1100 };
  const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value).replace(/\s/g, '');
  const $ = (selector) => document.querySelector(selector);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown = 0; let frame = 0;
  // Angka hasil bergerak singkat ke nilai baru agar perubahan terasa, tanpa mengganggu.
  function animateTo(node, target) {
    cancelAnimationFrame(frame);
    if (reduce || !shown) { shown = target; node.textContent = money(target); return; }
    const from = shown; const start = performance.now(); const duration = 350;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      shown = Math.round(from + (target - from) * eased);
      node.textContent = money(shown);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  const calc = $('#print-calc');
  if (calc) {
    const result = $('#calc-result');
    const render = () => {
      const gram = Number($('#calc-gram').value);
      const qty = Number($('#calc-qty').value);
      const layer = $('#calc-layer').value;
      const price = PRICE_PER_GRAM[layer];
      const strong = result.querySelector('strong');
      const detail = result.querySelector('small');
      const validGram = Number.isFinite(gram) && gram > 0 && gram <= 5000;
      const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 500;
      $('#calc-gram').setAttribute('aria-invalid', String(!validGram));
      $('#calc-qty').setAttribute('aria-invalid', String(!validQty));
      if (!validGram || !validQty || !price) {
        strong.textContent = '-';
        detail.textContent = 'Isi berat 1–5.000 gram dan jumlah 1–500 pcs.';
        return;
      }
      const total = Math.ceil(gram) * price * qty;
      animateTo(strong, total);
      detail.textContent = `${Math.ceil(gram)} g × ${money(price)} × ${qty} pcs`;
    };
    calc.addEventListener('input', render);
    calc.addEventListener('submit', (event) => event.preventDefault());
    render();
  }

  const brief = $('#print-brief');
  const send = $('#brief-send');
  if (brief && send && window.CetakinContact) {
    const field = (name) => (brief.elements[name]?.value || '').trim();
    const update = () => {
      const qty = Math.max(1, Math.min(500, Math.floor(Number(field('qty'))) || 1));
      const lines = [
        'Halo Kak, saya ingin pesan jasa cetak 3D di Cetakin.',
        '',
        `Yang mau dicetak: ${field('item') || '-'}`,
        `File 3D: ${brief.querySelector('input[name="file"]:checked')?.value || '-'}`,
        `Bahan: ${field('material')}`,
        `Layer: ${field('layer')}`,
        `Ukuran perkiraan: ${field('size') || '-'}`,
        `Jumlah: ${qty} pcs`,
        `Warna: ${field('color') || '-'}`,
        `Target selesai: ${field('deadline') || '-'}`,
      ];
      if (field('note')) lines.push(`Catatan: ${field('note')}`);
      lines.push('', 'File/foto/sketsa saya lampirkan setelah pesan ini. Mohon info harga pasti dan estimasi waktunya. Terima kasih.');
      send.href = window.CetakinContact.url(lines.join('\n'));
    };
    brief.addEventListener('input', update);
    brief.addEventListener('change', update);
    brief.addEventListener('submit', (event) => event.preventDefault());
    update();
  }
})();
