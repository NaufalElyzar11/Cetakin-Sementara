// Halaman cek status pesanan: baca ?kode=, panggil /api/order-status, tampilkan linimasa.
(function () {
  'use strict';
  const core = window.CetakinOrderStatus;
  const form = document.getElementById('track-form');
  const input = document.getElementById('track-code');
  const result = document.getElementById('track-result');
  if (!core || !form || !input || !result) return;

  const money = (value) => `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(value || 0))}`;
  const qty = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
  const dateText = (iso) => {
    if (!iso) return '';
    const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(date.getTime())) return '';
    const withTime = iso.length > 10;
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(date);
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function message(kind, text) {
    const box = el('div', `track-message track-message-${kind}`);
    box.append(el('p', '', text));
    if (kind === 'error') {
      const wa = el('a', 'button-text', 'Tanya admin lewat WhatsApp ↗');
      wa.href = window.CetakinContact?.url('Halo Kak, saya ingin menanyakan status pesanan saya di Cetakin.') || 'https://wa.me/6285822801431';
      wa.target = '_blank'; wa.rel = 'noopener noreferrer';
      box.append(wa);
    }
    result.replaceChildren(box);
  }

  function render(order) {
    const card = el('article', 'track-card');
    const top = el('div', 'track-card-top');
    const heading = el('div');
    heading.append(el('span', 'track-code', order.code), el('h2', '', order.stageLabel));
    const badge = el('span', `track-badge track-badge-${order.stage}`, order.stage === 'batal' ? 'Dibatalkan' : order.stage === 'selesai' ? 'Selesai' : 'Diproses');
    top.append(heading, badge);
    card.append(top);

    if (order.steps.length) {
      const list = el('ol', 'track-steps');
      list.setAttribute('aria-label', 'Tahap pesanan');
      for (const step of order.steps) {
        const li = el('li', step.done ? 'is-done' : step.current ? 'is-current' : '');
        if (step.current) li.setAttribute('aria-current', 'step');
        li.append(el('span', 'track-dot'), el('span', 'track-step-label', step.label));
        list.append(li);
      }
      card.append(list);
    } else {
      card.append(el('p', 'track-note', 'Pesanan ini dibatalkan. Hubungi admin bila ada pertanyaan soal pengembalian dana.'));
    }

    const facts = el('dl', 'track-facts');
    const add = (label, value) => { if (!value) return; facts.append(el('dt', '', label), el('dd', '', value)); };
    add('Atas nama', order.customer);
    add('Layanan', order.unit);
    add('Tanggal pesan', dateText(order.date));
    add('Tanggal selesai', dateText(order.completedDate));
    add('Diperbarui', dateText(order.stageUpdatedAt));
    if (order.payment.status !== 'cancelled') {
      const pay = { paid: 'Lunas', partial: `Sisa ${money(order.payment.remaining)}`, unpaid: `Belum dibayar (${money(order.payment.remaining)})` }[order.payment.status];
      add('Pembayaran', pay);
    }
    card.append(facts);

    const items = el('ul', 'track-items');
    for (const item of order.items) items.append(el('li', '', `${item.name} · ${qty(item.quantity)} ${item.unit}`));
    const itemsBox = el('div', 'track-items-box');
    itemsBox.append(el('h3', '', 'Isi pesanan'), items);
    card.append(itemsBox);

    const ask = el('a', 'button button-dark track-ask', 'Tanya soal pesanan ini ↗');
    ask.href = window.CetakinContact?.url(`Halo Kak, saya ingin menanyakan pesanan dengan kode ${order.code}. Terima kasih.`) || '#';
    ask.target = '_blank'; ask.rel = 'noopener noreferrer';
    card.append(ask);
    result.replaceChildren(card);
  }

  async function check(rawCode, { updateUrl = true } = {}) {
    const code = core.normalizeCode(rawCode);
    if (!code) {
      message('error', 'Format kode belum benar. Kode berbentuk CTK- lalu 8 huruf/angka, contoh CTK-AB2C-D3EF.');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    input.value = code;
    if (updateUrl) history.replaceState(null, '', `${location.pathname}?kode=${encodeURIComponent(code)}`);
    message('loading', 'Mencari pesanan…');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const response = await fetch(`./api/order-status?kode=${encodeURIComponent(code)}`, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Status pesanan belum bisa dimuat.');
      render(data.order);
    } catch (err) {
      message('error', err.name === 'AbortError' ? 'Server terlalu lama merespons. Coba lagi sebentar.' : err.message);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    check(input.value);
  });

  const initial = new URLSearchParams(location.search).get('kode');
  if (initial) check(initial, { updateUrl: false });
})();
