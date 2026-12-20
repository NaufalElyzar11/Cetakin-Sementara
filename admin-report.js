// Grafik dashboard admin (SVG/HTML tanpa library): tren omzet & laba per bulan dan produk terlaris.
// Data dihitung oleh admin-report-core.js; berkas ini hanya menggambar, tooltip, dan tabel.
(function (root) {
  'use strict';
  const SVG = 'http://www.w3.org/2000/svg';
  const money = (value) => `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(value))}`;

  // Label sumbu ringkas: 0, 500 rb, 1,2 jt.
  function compact(value) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '−' : '';
    const fmt = (n, digits) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(n);
    if (abs >= 1e6) return `${sign}${fmt(abs / 1e6, abs < 1e7 ? 1 : 0)} jt`;
    if (abs >= 1e3) return `${sign}${fmt(abs / 1e3, 0)} rb`;
    return `${sign}${fmt(abs, 0)}`;
  }

  // Tick bersih: 1, 2, 2,5, 5 × 10^n.
  function niceStep(span, target = 4) {
    const raw = span / target;
    const power = 10 ** Math.floor(Math.log10(raw || 1));
    for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * power) return m * power;
    return 10 * power;
  }

  function node(tag, attrs = {}, parent) {
    const el = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (parent) parent.append(el);
    return el;
  }

  // Batang dengan ujung data membulat 4px; pangkal di garis nol tetap rata.
  function barPath(x, width, y0, y1) {
    const up = y1 < y0;
    const h = Math.abs(y1 - y0);
    const r = Math.min(4, width / 2, h);
    if (h < 0.5) return '';
    if (up) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + width - r}Q${x + width},${y1} ${x + width},${y1 + r}V${y0}Z`;
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + width - r}Q${x + width},${y1} ${x + width},${y1 - r}V${y0}Z`;
  }

  function tooltip(host) {
    let tip = host.querySelector('.chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tooltip'; tip.setAttribute('role', 'status'); tip.hidden = true;
      host.append(tip);
    }
    return {
      show(lines, anchorX, anchorY) {
        tip.replaceChildren(...lines.map(([label, value], i) => {
          const row = document.createElement('div');
          if (i === 0) { row.className = 'chart-tooltip-title'; row.textContent = label; return row; }
          const key = document.createElement('span'); key.textContent = label;
          const val = document.createElement('strong'); val.textContent = value;
          row.append(key, val); return row;
        }));
        tip.hidden = false;
        const box = host.getBoundingClientRect();
        const width = tip.offsetWidth;
        const left = Math.min(Math.max(8, anchorX - box.left - width / 2), box.width - width - 8);
        tip.style.left = `${left}px`;
        tip.style.top = `${Math.max(4, anchorY - box.top - tip.offsetHeight - 10)}px`;
      },
      hide() { tip.hidden = true; },
    };
  }

  // Digambar 1:1 dengan lebar kartu agar teks sumbu tetap 11px; digambar ulang saat lebarnya berubah.
  const observed = new WeakMap();
  function watchWidth(host, draw) {
    observed.set(host, draw);
    if (host.dataset.watched || typeof ResizeObserver === 'undefined') return;
    host.dataset.watched = '1';
    let lastWidth = host.clientWidth;
    new ResizeObserver(() => {
      if (Math.abs(host.clientWidth - lastWidth) < 4) return;
      lastWidth = host.clientWidth;
      observed.get(host)?.();
    }).observe(host);
  }

  function renderTrend(host, months) {
    watchWidth(host, () => renderTrend(host, months));
    host.replaceChildren();
    const W = Math.max(300, Math.round(host.clientWidth || 640)), H = 240, M = { top: 14, right: 8, bottom: 30, left: 52 };
    const values = months.flatMap((m) => [m.revenue, m.profit]);
    const max = Math.max(0, ...values), min = Math.min(0, ...values);
    const empty = max === 0 && min === 0;
    const step = niceStep((max - min) || 1);
    const top = empty ? step * 4 : Math.ceil(max / step) * step;
    const bottom = Math.floor(min / step) * step;
    const y = (v) => M.top + (top - v) / ((top - bottom) || 1) * (H - M.top - M.bottom);
    const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': 'Grafik omzet dan laba kotor per bulan' });

    for (let v = bottom; v <= top + 1e-6; v += step) {
      node('line', { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: v === 0 ? 'chart-zero' : 'chart-grid' }, svg);
      node('text', { x: M.left - 8, y: y(v) + 4, class: 'chart-axis', 'text-anchor': 'end' }, svg).textContent = compact(v);
    }

    const plotW = W - M.left - M.right;
    const slot = plotW / months.length;
    const barW = Math.min(26, (slot - 16) / 2);
    const tip = tooltip(host);
    months.forEach((m, i) => {
      const cx = M.left + slot * i + slot / 2;
      const x1 = cx - barW - 1; // 2px celah antara dua batang
      const x2 = cx + 1;
      const zero = y(0);
      const revenue = barPath(x1, barW, zero, y(m.revenue));
      const profit = barPath(x2, barW, zero, y(m.profit));
      if (revenue) node('path', { d: revenue, class: 'chart-bar series-1' }, svg);
      if (profit) node('path', { d: profit, class: 'chart-bar series-2' }, svg);
      // Layar sempit: cukup nama bulan; tahun hanya di bulan pertama dan Januari.
      const [name, year] = m.label.split(' ');
      const axisLabel = slot >= 64 ? m.label : (i === 0 || m.month.endsWith('-01') ? `${name} ’${year.slice(2)}` : name);
      node('text', { x: cx, y: H - 10, class: 'chart-axis', 'text-anchor': 'middle' }, svg).textContent = axisLabel;
      // Area sentuh selebar slot bulan, lebih besar dari batangnya.
      const hit = node('rect', { x: M.left + slot * i, y: M.top, width: slot, height: H - M.top - M.bottom, class: 'chart-hit', tabindex: '0', 'aria-label': `${m.label}: omzet ${money(m.revenue)}, laba kotor ${money(m.profit)}` }, svg);
      const show = () => {
        const rect = hit.getBoundingClientRect();
        tip.show([[m.label], ['Omzet', money(m.revenue)], ['HPP', money(m.hpp)], ['Laba kotor', money(m.profit)], ['Pesanan selesai', String(m.completed)]], rect.left + rect.width / 2, rect.top + 8);
        hit.classList.add('is-active');
      };
      const hide = () => { tip.hide(); hit.classList.remove('is-active'); };
      hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show);
      hit.addEventListener('mouseleave', hide); hit.addEventListener('blur', hide);
    });
    host.append(svg);
    if (empty) {
      const note = document.createElement('p'); note.className = 'chart-empty'; note.textContent = 'Belum ada pesanan selesai dalam 6 bulan ini.';
      host.append(note);
    }
  }

  function renderTop(host, products) {
    host.replaceChildren();
    if (!products.length) {
      const note = document.createElement('p'); note.className = 'chart-empty'; note.textContent = 'Belum ada pesanan selesai pada periode ini.';
      host.append(note); return;
    }
    const max = Math.max(...products.map((p) => p.revenue)) || 1;
    const tip = tooltip(host);
    const list = document.createElement('ol'); list.className = 'top-list';
    for (const p of products) {
      const li = document.createElement('li'); li.tabIndex = 0;
      li.setAttribute('aria-label', `${p.name}: ${money(p.revenue)} dari ${p.orders} pesanan`);
      const name = document.createElement('span'); name.className = 'top-name'; name.textContent = p.name; name.title = p.name;
      const track = document.createElement('span'); track.className = 'top-track';
      const bar = document.createElement('span'); bar.className = 'top-bar'; bar.style.width = `${Math.max(1.5, (p.revenue / max) * 100)}%`;
      track.append(bar);
      const value = document.createElement('span'); value.className = 'top-value'; value.textContent = compact(p.revenue);
      li.append(name, track, value);
      const show = () => {
        const rect = bar.getBoundingClientRect();
        const qty = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(p.quantity);
        tip.show([[p.name], ['Omzet', money(p.revenue)], ['Jumlah terjual', qty], ['Pesanan', String(p.orders)]], rect.left + rect.width, rect.top);
      };
      li.addEventListener('mouseenter', show); li.addEventListener('focus', show);
      li.addEventListener('mouseleave', tip.hide); li.addEventListener('blur', tip.hide);
      list.append(li);
    }
    host.append(list);
  }

  // Batang mendatar untuk hitungan sederhana: [{ name, count }], terbesar dulu. Angka selalu tertulis.
  function renderCounts(host, rows, emptyText) {
    host.replaceChildren();
    if (!rows.length) {
      const note = document.createElement('p'); note.className = 'chart-empty'; note.textContent = emptyText;
      host.append(note); return;
    }
    const max = Math.max(...rows.map((row) => row.count)) || 1;
    const list = document.createElement('ol'); list.className = 'top-list';
    for (const row of rows) {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.className = 'top-name'; name.textContent = row.name; name.title = row.name;
      const track = document.createElement('span'); track.className = 'top-track'; track.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('span'); bar.className = 'top-bar'; bar.style.width = `${Math.max(1.5, (row.count / max) * 100)}%`;
      track.append(bar);
      const value = document.createElement('span'); value.className = 'top-value'; value.textContent = new Intl.NumberFormat('id-ID').format(row.count);
      li.append(name, track, value); list.append(li);
    }
    host.append(list);
  }

  function renderTable(table, headers, rows) {
    const head = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const h of headers) { const th = document.createElement('th'); th.textContent = h; hr.append(th); }
    head.append(hr);
    const body = document.createElement('tbody');
    for (const row of rows) {
      const tr = document.createElement('tr');
      for (const cell of row) { const td = document.createElement('td'); td.textContent = cell; tr.append(td); }
      body.append(tr);
    }
    table.replaceChildren(head, body);
  }

  root.CetakinAdminCharts = { renderTrend, renderTop, renderCounts, renderTable, compact, money };
})(window);
