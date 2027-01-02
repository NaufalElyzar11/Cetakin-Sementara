(() => {
  'use strict';
  const C = window.CetakinClicker;
  if (!C) return;
  const $ = (id) => document.getElementById(id);
  let state = C.defaults(), active = 0, quantityInvalid = false, toastTimer;
  let linkError = '', retiredSymbolNotice = false;
  const unavailableSymbols = () => state.keys.reduce((slots, key, index) => {
    if (key.type === 'emoji' && !Object.prototype.hasOwnProperty.call(C.assets.emojis, key.value)) slots.push(index + 1);
    return slots;
  }, []);
  try { state = C.decode(location.hash) || state; retiredSymbolNotice = unavailableSymbols().length > 0; }
  catch (_) { linkError = 'Link desain tidak dapat dibaca. Silakan susun desain baru di bawah.'; }

  function announce(text) {
    $('builder-status').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('builder-status').textContent = ''; }, 4500);
  }
  function swatches(id, part, label) {
    $(id).innerHTML = Object.entries(C.COLORS).map(([key, color]) => `<button type="button" data-color-part="${part}" data-color="${key}" aria-label="${label}: ${color.label}" aria-pressed="false"><span class="swatch" style="background:${color.hex}" aria-hidden="true"></span><span>${color.label}</span><svg class="swatch-lock" hidden aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="7" width="10" height="7" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>`).join('');
  }
  function updateSwatches(id, part, label, key) {
    const group = $(id), focused = document.activeElement;
    const buttons = Object.keys(C.COLORS).map((color) => group.querySelector(`[data-color="${color}"]`));
    buttons.forEach((button) => {
      const color = button.dataset.color;
      const cap = part === 'cap' ? color : key.cap;
      const ink = part === 'ink' ? color : key.ink;
      const reason = !C.compatibleColors(cap, ink)
        ? 'Beda bahan. Pilih putih atau hitam pada warna pasangannya untuk beralih antara PLA dan PETG.'
        : key.type === 'emoji' && cap === ink ? 'Simbol perlu warna yang berbeda dari keycap.' : '';
      button.disabled = !!reason;
      button.title = reason || `${C.COLORS[color].label} - ${C.keyMaterial({ cap, ink })}`;
      button.setAttribute('aria-label', `${label}: ${C.COLORS[color].label}${reason ? `. Terkunci: ${reason}` : ''}`);
      button.querySelector('.swatch-lock').toggleAttribute('hidden', !reason);
    });
    buttons.sort((a, b) => Number(a.disabled) - Number(b.disabled));
    if (buttons.some((button, index) => group.children[index] !== button)) {
      group.append(...buttons);
      if (buttons.includes(focused) && !focused.disabled) focused.focus({ preventScroll: true });
    }
  }
  $('count-options').innerHTML = Object.entries(C.PRICES).map(([count, price]) => `<button type="button" data-count="${count}" aria-label="${count} tombol, ${C.rupiah(price)}" aria-pressed="false"><b>${count}</b><small>${price / 1000}k</small></button>`).join('');
  $('shape-options').innerHTML = Object.entries(C.assets.bases).map(([key, base]) => `<button type="button" data-shape="${key}" aria-pressed="false"><img src="./assets/clicker/base-${key}.svg" alt="" width="40" height="40"><span>${C.escape(base.label)}</span>${base.series ? `<small class="shape-series">${C.escape(base.series)}</small>` : ''}</button>`).join('');
  if ($('charm-options') && C.assets.charms) {
    $('charm-options').innerHTML = Object.entries(C.assets.charms).map(([id, charm]) => `<button type="button" class="charm-card-btn" data-add-charm="${id}" aria-pressed="false"><img src="./assets/clicker/${id}.svg" alt="" width="48" height="48"><span class="charm-name">${C.escape(charm.label)}</span><span class="charm-price">+${C.rupiah(C.charmPrice(id))}</span><small class="charm-qty" data-charm-qty="${id}">Tambah</small></button>`).join('');
  }
  $('emoji-options').innerHTML = Object.entries(C.assets.emojis).map(([key, emoji]) => `<button type="button" data-emoji="${key}" aria-pressed="false"><img src="./assets/clicker/${key}.svg" alt="" width="42" height="42"><span>${emoji.label}</span></button>`).join('');
  $('font-options').innerHTML = Object.entries(C.FONTS).map(([key, label]) => `<button type="button" data-font="${key}" aria-pressed="false"><b class="font-${key}">AB</b><span>${label.replace(' ExtraBold', '').replace(' Bold', '')}</span></button>`).join('');
  $('price-list').innerHTML = Object.entries(C.PRICES).map(([count, amount]) => `<div><span>${count} tombol</span><b>${C.rupiah(amount)}</b></div>`).join('');
  swatches('base-colors', 'base', 'Warna base');
  swatches('cap-colors', 'cap', 'Warna keycap');
  swatches('ink-colors', 'ink', 'Warna huruf');

  function render(syncEditor = true) {
    const focusedSlot = document.activeElement?.dataset.slot;
    const key = state.keys[active], amount = C.price(state);
    const unavailable = unavailableSymbols();
    if (!unavailable.length) retiredSymbolNotice = false;
    $('link-notice').textContent = retiredSymbolNotice
      ? `Simbol pada tombol ${unavailable.join(', ')} di link ini sudah tidak tersedia. Pilih simbol baru untuk setiap tombol tersebut; detail desain lainnya tetap tersimpan.`
      : linkError;
    $('link-notice').hidden = !retiredSymbolNotice && !linkError;
    $('design-preview').innerHTML = C.preview(state);
    if (view === '3d') schedule3d();
    $('key-slots').innerHTML = state.keys.map((item, i) => `<button type="button" class="key-slot" data-slot="${i}" aria-label="Edit tombol ${i + 1}: ${C.escape(C.describe(item))}" aria-pressed="${i === active}"><small>${i + 1}</small><svg viewBox="-18 -19 36 38" fill-rule="evenodd" aria-hidden="true">${C.keyGraphic(item, state.font)}</svg></button>`).join('');
    if (focusedSlot !== undefined) $('key-slots').querySelector(`[data-slot="${focusedSlot}"]`)?.focus({ preventScroll: true });
    const charmCount = (state.charms || []).length;
    $('design-caption').textContent = `${state.keys.length} tombol · ${C.MODES[state.mode].label}${charmCount ? ` · +${charmCount} charm` : ''}`;
    $('editor-title').textContent = `Tombol ${active + 1}: ${C.describe(key)}`;
    $('letter-editor').hidden = key.type !== 'letter';
    $('emoji-editor').hidden = key.type !== 'emoji';
    const inkLabel = `Warna ${C.inkName(key)}`;
    $('ink-controls').hidden = false;
    $('ink-part-label').textContent = inkLabel;
    $('ink-colors').setAttribute('aria-label', `${inkLabel} tombol terpilih`);
    updateSwatches('cap-colors', 'cap', 'Warna keycap', key);
    updateSwatches('ink-colors', 'ink', inkLabel, key);
    const material = C.keyMaterial(key);
    $('key-material-note').textContent = material
      ? `Bahan tombol ini: ${material}.`
      : 'Pasangan warna ini berbeda bahan dan belum bisa dicetak. Pilih putih atau hitam pada salah satunya.';
    $('apply-colors').disabled = !material || (key.cap === key.ink && state.keys.some((item) => item.type === 'emoji'));
    $('apply-colors').title = !material ? 'Pilih pasangan warna dengan bahan yang sama terlebih dahulu.'
      : key.cap === key.ink && state.keys.some((item) => item.type === 'emoji') ? 'Simbol memerlukan dua warna berbeda.' : '';
    const materials = new Set([C.baseMaterial(state.base), ...state.keys.map(C.keyMaterial).filter(Boolean), ...(charmCount ? ['PLA'] : [])]);
    $('design-material').textContent = `${[...materials].join(' + ')} / PRE-ORDER`;
    $('base-material-note').textContent = `Bahan base ini: ${C.baseMaterial(state.base)}. Warna base bebas dipadukan dengan keycap karena bagiannya terpisah.`;
    $('color-relief-note').hidden = key.cap !== key.ink;
    $('color-relief-note').textContent = key.type === 'emoji'
      ? 'Warna keycap dan simbol harus berbeda agar simbol terlihat. Pilih salah satu warna lain.'
      : 'Warna sama: huruf terlihat dari bentuk timbulnya. Pilih warna berbeda jika ingin tulisan lebih kontras.';
    if (syncEditor) $('single-letter').value = key.type === 'letter' ? key.value : '';
    $('quick-text').maxLength = state.keys.length;
    $('quick-text').placeholder = `Maksimal ${state.keys.length} huruf/angka`;
    $('cap-color-label').textContent = C.COLORS[key.cap].label;
    $('ink-color-label').textContent = C.COLORS[key.ink].label;
    $('base-color-label').textContent = C.COLORS[state.base].label;
    const activeBase = C.assets.bases[state.shape];
    document.querySelectorAll('[data-count]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.count) === state.keys.length)));
    document.querySelectorAll('[data-mode]').forEach((b) => {
      const mode = b.dataset.mode;
      const supported = C.supportsMode(state.shape, mode, state.keys.length);
      const reason = state.keys.length === 1 && mode !== 'solid'
        ? 'Untuk satu tombol, gunakan Solid.'
        : !supported
          ? `${activeBase.label} tersedia dalam Solid dan Flexi compact.`
          : '';
      b.setAttribute('aria-pressed', String(mode === state.mode));
      b.disabled = !supported;
      b.title = reason;
    });
    $('base-help').textContent = !C.supportsMode(state.shape, 'flexi', 2)
      ? `${activeBase.label} (${activeBase.series || 'seri ini'}) tersedia dalam Solid (1-7 tombol) dan Flexi compact (2-7 tombol). Flexi bergerak pada sendinya; bahan cetaknya tetap kaku.`
      : 'Flexi bergerak pada sendinya; bahan cetaknya tetap kaku. Untuk satu tombol, gunakan Solid.';
    document.querySelectorAll('[data-shape]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shape === state.shape)));
    document.querySelectorAll('[data-font]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.font === state.font)));
    document.querySelectorAll('[data-key-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.keyType === key.type)));
    document.querySelectorAll('[data-emoji]').forEach((b) => b.setAttribute('aria-pressed', String(key.type === 'emoji' && b.dataset.emoji === key.value)));
    document.querySelectorAll('[data-color-part]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === (b.dataset.colorPart === 'base' ? state.base : key[b.dataset.colorPart]))));
    if ($('charm-count-label')) {
      $('charm-count-label').textContent = charmCount
        ? `${charmCount} / ${C.MAX_CHARMS} dipilih (+${C.rupiah(amount.charmUnit)})`
        : `Opsional · 0 / ${C.MAX_CHARMS} dipilih`;
    }
    if ($('charm-selected')) {
      $('charm-selected').hidden = !charmCount;
      $('charm-selected').innerHTML = charmCount
        ? state.charms.map((id, idx) => `<button type="button" class="charm-chip" data-remove-charm="${idx}" aria-label="Hapus charm ${C.escape(C.describeCharm(id))}">${C.escape(C.describeCharm(id))} <span aria-hidden="true">×</span></button>`).join('')
          + `<button type="button" class="charm-clear" data-clear-charms="1">Hapus semua</button>`
        : '';
    }
    document.querySelectorAll('[data-add-charm]').forEach((b) => {
      const id = b.dataset.addCharm;
      const qty = (state.charms || []).filter((item) => item === id).length;
      const full = charmCount >= C.MAX_CHARMS;
      b.setAttribute('aria-pressed', String(qty > 0));
      b.disabled = full;
      b.title = full ? `Maksimal ${C.MAX_CHARMS} charm per clicker. Hapus salah satu di atas untuk mengganti.` : `Tambah ${C.describeCharm(id)} (+${C.rupiah(C.charmPrice(id))})`;
      const qtyEl = b.querySelector('[data-charm-qty]');
      if (qtyEl) qtyEl.textContent = qty ? `Dipilih ${qty}×` : (full ? 'Penuh' : 'Tambah');
    });
    const charmText = C.charmSummary(state);
    $('order-summary').textContent = `${state.keys.map(C.describe).join(' / ')} · ${C.MODES[state.mode].label} · ${C.assets.bases[state.shape].label} · base ${C.COLORS[state.base].label}${charmText ? ` · charm ${charmText}` : ''}`;
    $('order-total').textContent = C.rupiah(amount.total);
    $('mobile-total').textContent = C.rupiah(amount.total);
    $('unit-price').textContent = amount.charmUnit
      ? `${C.rupiah(amount.unit)} / pcs (clicker ${C.rupiah(amount.baseUnit)} + charm ${C.rupiah(amount.charmUnit)})`
      : `${C.rupiah(amount.unit)} / pcs`;
    const errors = C.validate(state);
    if (quantityInvalid) errors.push('Jumlah produk harus bilangan bulat 1–99 pcs.');
    $('design-errors').hidden = !errors.length;
    $('design-errors').innerHTML = errors.length ? `<ul>${errors.map((error) => `<li>${C.escape(error)}</li>`).join('')}</ul>` : '';
    const order = $('order-now');
    if (errors.length) {
      order.removeAttribute('href'); order.setAttribute('aria-disabled', 'true');
      $('wa-message').value = 'Lengkapi desain terlebih dahulu:\n' + errors.join('\n');
    } else {
      const text = C.message(state, location.href);
      order.href = window.CetakinContact.url(text);
      order.target = '_blank'; order.rel = 'noopener noreferrer'; order.setAttribute('aria-disabled', 'false');
      $('wa-message').value = text;
    }
    try { history.replaceState(null, '', C.encode(state)); } catch (_) { /* Standalone file previews may restrict history. */ }
  }

  $('customizer').addEventListener('submit', (event) => event.preventDefault());
  $('customizer').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const data = button.dataset, key = state.keys[active];
    if (data.count) {
      const count = Number(data.count);
      state.keys = Array.from({ length: count }, (_, i) => state.keys[i] || C.makeKey());
      active = Math.min(active, count - 1);
      if (count === 1) state.mode = 'solid';
      $('quick-text').value = '';
    } else if (data.slot !== undefined) active = Number(data.slot);
    else if (data.mode && C.supportsMode(state.shape, data.mode, state.keys.length)) state.mode = data.mode;
    else if (data.shape) {
      state.shape = data.shape;
      if (!C.supportsMode(state.shape, state.mode, state.keys.length)) {
        const fallback = state.mode === 'flexi' && C.supportsMode(state.shape, 'compact', state.keys.length) ? 'compact' : 'solid';
        state.mode = fallback;
        announce(`${C.assets.bases[state.shape].label} tersedia dalam Solid dan Flexi compact. Jenis base dialihkan ke ${C.MODES[fallback].label}.`);
      }
    }
    else if (data.font) state.font = data.font;
    else if (data.addCharm) {
      if ((state.charms || []).length >= C.MAX_CHARMS) return;
      state.charms = [...(state.charms || []), data.addCharm];
      announce(`${C.describeCharm(data.addCharm)} ditambahkan (${state.charms.length}/${C.MAX_CHARMS} charm).`);
    } else if (data.removeCharm !== undefined) {
      const idx = Number(data.removeCharm);
      const removed = state.charms[idx];
      state.charms = state.charms.filter((_, i) => i !== idx);
      if (removed) announce(`${C.describeCharm(removed)} dihapus.`);
    } else if (data.clearCharms) {
      state.charms = [];
      announce('Semua charm tambahan dihapus.');
    }
    else if (data.keyType) { key.type = data.keyType; key.value = data.keyType === 'emoji' ? C.DEFAULT_SYMBOL : ''; $('quick-text').value = ''; }
    else if (data.emoji) key.value = data.emoji;
    else if (data.colorPart) {
      if (data.colorPart === 'base') state.base = data.color;
      else {
        const next = { ...key, [data.colorPart]: data.color };
        if (!C.compatibleColors(next.cap, next.ink) || (next.type === 'emoji' && next.cap === next.ink)) return;
        key[data.colorPart] = data.color;
      }
    }
    else return;
    render();
  });
  function selectPreviewKey(event) {
    const target = event.target.closest('[data-key-index]');
    if (!target) return;
    active = Number(target.dataset.keyIndex);
    render();
    $('key-slots').querySelector(`[data-slot="${active}"]`)?.focus({ preventScroll: true });
  }
  $('design-preview').addEventListener('click', selectPreviewKey);

  // Mode pratinjau 3D: skrip viewer dan paket mesh CAD (.c3d) baru dimuat saat 3D dipilih.
  const VIEW_KEY = 'cetakin-clicker-view';
  const EXPLAIN = {
    '2d': 'Ilustrasi tampak atas, bukan foto atau ukuran cetak final. Urutan dimulai dari lubang gantungan ke bawah. Klik tombol untuk mengeditnya.',
    '3d': 'Pratinjau 3D mengikuti geometri model cetak asli untuk base dan keycap. Switch, ring gantungan, dan warna layar bersifat ilustratif. Geser untuk memutar, klik tombol untuk mengeditnya.',
  };
  const canvas3d = $('design-3d');
  const loadingNotice = $('view-loading');
  let view = '2d', viewer = null, loading3d = null, frame3d = 0, renderSeq = 0, hasModel3d = false, keyPoints = [], pointerStart = null;
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src; script.onload = resolve; script.onerror = () => reject(new Error(`Gagal memuat ${src}`));
      document.head.append(script);
    });
  }
  function load3d() {
    if (window.CetakinViewer && window.CetakinClicker3D) return Promise.resolve();
    loading3d = loading3d || Promise.all([
      window.CetakinViewer ? null : loadScript('./cetak-3d-viewer.js?v=20261219'),
      window.CetakinClicker3D ? null : loadScript('./clicker-3d.js?v=20270102'),
    ]).catch((error) => { loading3d = null; throw error; });
    return loading3d;
  }
  function setLoading3d(activeLoading) {
    if (loadingNotice) loadingNotice.hidden = !activeLoading;
  }
  async function update3d() {
    frame3d = 0;
    if (view !== '3d' || !viewer || !window.CetakinClicker3D) return;
    const token = ++renderSeq;
    const snapshot = { ...state, keys: state.keys.map((item) => ({ ...item })), charms: [...(state.charms || [])] };
    const loader = window.CetakinClicker3D.loadForState(snapshot);
    let settled = false;
    const timer = setTimeout(() => { if (!settled && token === renderSeq && view === '3d') setLoading3d(true); }, 90);
    try {
      const packs = await loader;
      settled = true;
      clearTimeout(timer);
      if (token !== renderSeq || view !== '3d' || !viewer) return;
      const model = window.CetakinClicker3D.build(snapshot, C, packs);
      keyPoints = model.keys;
      viewer.setModel(model.positions, null, model.size, { colors: model.colors, keepView: hasModel3d });
      hasModel3d = true;
      setLoading3d(false);
      canvas3d.setAttribute('aria-label', `Pratinjau 3D: ${snapshot.keys.map(C.describe).join(', ')}. Geser untuk memutar, Ctrl + scroll atau cubit untuk zoom, klik dua kali untuk kembali ke sudut awal.`);
    } catch (error) {
      settled = true;
      clearTimeout(timer);
      if (token !== renderSeq) return;
      setLoading3d(false);
      if (!hasModel3d) showView('2d');
      announce('Model 3D gagal dimuat. Periksa koneksi lalu coba lagi.');
    }
  }
  function schedule3d() { if (!frame3d) frame3d = requestAnimationFrame(update3d); }
  function showView(next) {
    view = next;
    if (next !== '3d') setLoading3d(false);
    document.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === next)));
    $('design-preview').hidden = next === '3d';
    canvas3d.hidden = next !== '3d';
    $('view-hint').hidden = next !== '3d';
    $('preview-explanation').textContent = EXPLAIN[next];
  }
  async function setView(next, remember = true) {
    if (remember) { try { localStorage.setItem(VIEW_KEY, next); } catch (_) { /* mode privat */ } }
    if (next !== '3d') { showView('2d'); return; }
    showView('3d');
    setLoading3d(!hasModel3d);
    try {
      await load3d();
      if (view !== '3d') return;
      if (!viewer) viewer = window.CetakinViewer.create(canvas3d, { plate: false, spin: false, wheelZoom: 'modifier', view: { azimuth: -1.25, elevation: 0.76, zoom: 1.08 } });
      if (!viewer) throw new Error('WebGL tidak tersedia');
      await update3d();
    } catch (error) {
      setLoading3d(false);
      const webglMissing = error && /WebGL/i.test(error.message);
      if (webglMissing) {
        const button = document.querySelector('[data-view="3d"]');
        button.disabled = true;
        button.title = 'Browser ini belum bisa menampilkan 3D.';
        try { localStorage.removeItem(VIEW_KEY); } catch (_) { /* abaikan */ }
      }
      showView('2d');
      announce(webglMissing ? 'Tampilan 3D belum bisa dibuka di browser ini. Pratinjau kembali ke 2D.' : 'Gagal memuat pratinjau 3D. Pratinjau kembali ke 2D.');
    }
  }
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  // Klik singkat tanpa menggeser = pilih tombol terdekat.
  canvas3d.addEventListener('pointerdown', (event) => { pointerStart = { x: event.clientX, y: event.clientY, time: Date.now() }; });
  canvas3d.addEventListener('pointerup', (event) => {
    const start = pointerStart; pointerStart = null;
    if (!start || !viewer || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 || Date.now() - start.time > 500) return;
    const box = canvas3d.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const points = keyPoints.map((point) => viewer.project(point));
    let best = -1, bestDistance = Infinity;
    points.forEach((point, i) => { if (point) { const d = Math.hypot(point[0] - x, point[1] - y); if (d < bestDistance) { bestDistance = d; best = i; } } });
    const spacing = points.length > 1 && points[0] && points[1] ? Math.hypot(points[0][0] - points[1][0], points[0][1] - points[1][1]) : 60;
    if (best < 0 || bestDistance > Math.max(18, spacing * 0.6)) return;
    active = best;
    render();
    announce(`Tombol ${best + 1} dipilih.`);
  });
  // Pilihan 3D yang tersimpan diabaikan selama tombol 2D/3D disembunyikan di clicker.html.
  try { if (!document.querySelector('.view-toggle').hidden && localStorage.getItem(VIEW_KEY) === '3d') setView('3d', false); } catch (_) { /* abaikan */ }
  $('design-preview').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectPreviewKey(event); } });
  $('single-letter').addEventListener('input', (event) => {
    const input = event.target, cleaned = input.value.toUpperCase().replace(/[^A-Z1-9]/g, '').slice(0, 1);
    if (input.value.toUpperCase() !== cleaned) announce('Karakter yang tersedia: A–Z dan angka 1–9.');
    input.value = cleaned; state.keys[active].value = cleaned; $('quick-text').value = ''; render(false);
  });
  $('quick-text').addEventListener('input', (event) => {
    const input = event.target, clean = input.value.toUpperCase().replace(/[^A-Z1-9]/g, '').slice(0, state.keys.length);
    if (input.value.toUpperCase() !== clean) announce('Gunakan A–Z dan angka 1–9. Spasi atau simbol tidak tersedia.');
    input.value = clean;
    state.keys.forEach((key, i) => { key.type = 'letter'; key.value = clean[i] || ''; });
    render();
  });
  $('apply-colors').addEventListener('click', () => {
    const source = state.keys[active];
    if (!C.keyMaterial(source) || (source.cap === source.ink && state.keys.some((key) => key.type === 'emoji'))) return;
    state.keys.forEach((key) => { key.cap = source.cap; key.ink = source.ink; });
    render(); announce('Warna keycap dan huruf/simbol diterapkan ke semua tombol.');
  });
  $('order-quantity').addEventListener('input', (event) => {
    const count = Number(event.target.value);
    quantityInvalid = !event.target.value || !Number.isInteger(count) || count < 1 || count > 99;
    event.target.setAttribute('aria-invalid', String(quantityInvalid));
    if (!quantityInvalid) state.quantity = count;
    render(false);
  });
  $('order-note').addEventListener('input', (event) => { state.note = event.target.value.slice(0, 300); render(false); });
  $('reset-design').addEventListener('click', () => {
    state = C.defaults(); active = 0; quantityInvalid = false; linkError = ''; retiredSymbolNotice = false;
    $('quick-text').value = ''; $('order-note').value = ''; $('order-quantity').value = '1'; $('order-quantity').setAttribute('aria-invalid', 'false');
    render(); announce('Desain dikembalikan ke contoh awal.');
  });
  $('order-now').addEventListener('click', (event) => { if ($('order-now').getAttribute('aria-disabled') === 'true') { event.preventDefault(); $('design-errors').scrollIntoView({ block: 'center' }); } });

  async function copy(text, fallback) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const field = document.createElement('textarea'); field.value = text; field.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(field); field.select();
        const success = document.execCommand('copy'); field.remove();
        if (!success) throw new Error('Clipboard unavailable');
      }
      announce('Berhasil disalin.');
    } catch (_) {
      $('wa-message').value = text; document.querySelector('.message-details').open = true;
      $('wa-message').focus(); $('wa-message').select(); announce(fallback);
    }
  }
  $('copy-design-link').addEventListener('click', () => copy(C.designUrl(state, location.href), 'Link ada di kolom chat pesanan. Pilih teks lalu salin secara manual.'));
  $('copy-order-text').addEventListener('click', () => copy($('wa-message').value, 'Pilih teks pesanan lalu salin secara manual.'));

  const photoDialog = $('product-photo-dialog');
  let photoTrigger;
  document.querySelectorAll('[data-product-photo]').forEach((link) => link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !photoDialog.showModal) return;
    event.preventDefault();
    const thumbnail = link.querySelector('img');
    $('product-photo-large').src = link.href;
    $('product-photo-large').alt = thumbnail.alt;
    photoTrigger = link;
    photoDialog.showModal();
    document.body.classList.add('photo-modal-open');
  }));
  $('close-product-photo').addEventListener('click', () => photoDialog.close());
  photoDialog.addEventListener('close', () => {
    document.body.classList.remove('photo-modal-open');
    $('product-photo-large').removeAttribute('src');
    photoTrigger?.focus({ preventScroll: true });
  });
  photoDialog.addEventListener('click', (event) => {
    if (event.target !== photoDialog) return;
    const bounds = photoDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) photoDialog.close();
  });

  function exportSvg(snapshot) {
    const s = snapshot, amount = C.price(s), e = C.escape;
    const product = C.preview(s).replace('<svg ', '<svg x="70" y="210" width="610" height="1000" ');
    const hasCharms = (s.charms || []).length > 0;
    const charmRow = hasCharms
      ? `<text x="825" y="432" font-size="21" font-weight="700" fill="#375e72">Charm: ${e(C.charmSummary(s, true))} (PLA)</text>`
      : '';
    const startY = hasCharms ? 485 : 465;
    const stepY = hasCharms ? 70 : 75;
    const rows = s.keys.map((key, i) => {
      const y = startY + i * stepY;
      const detail = `Keycap ${C.COLORS[key.cap].label} / ${C.inkName(key)} ${C.COLORS[key.ink].label} / ${C.keyMaterial(key)}`;
      return `<text x="825" y="${y}" font-size="25" font-weight="700">${i + 1}. ${e(C.describe(key))}</text><text x="825" y="${y + 28}" font-size="19" fill="#5d6c77">${e(detail)}</text>`;
    }).join('');
    const unitText = amount.charmUnit
      ? `${s.quantity} pcs · ${C.rupiah(amount.unit)} / pcs (clicker ${C.rupiah(amount.baseUnit)} + charm ${C.rupiah(amount.charmUnit)})`
      : `${s.quantity} pcs · ${C.rupiah(amount.unit)} / pcs`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1400" viewBox="0 0 1800 1400"><rect width="1800" height="1400" fill="#f7f7f4"/><g font-family="Arial,sans-serif" fill="#17212b"><text x="75" y="85" font-size="26" font-weight="700" letter-spacing="3">CETAKIN / CLICKER CUSTOM</text><text x="75" y="157" font-size="51" font-weight="700">Desain pilihanmu.</text><rect x="65" y="205" width="635" height="1050" rx="26" fill="#dff2fa"/>${product}<text x="825" y="255" font-size="22" fill="#a34b0d">PRE-ORDER / ${s.keys.length} TOMBOL${hasCharms ? ` + ${s.charms.length} CHARM` : ''}</text><text x="825" y="308" font-size="36" font-weight="700">${e(C.MODES[s.mode].label)} · ${e(C.assets.bases[s.shape].label)}</text><text x="825" y="356" font-size="24">Base ${e(C.COLORS[s.base].label)} / ${C.baseMaterial(s.base)}</text><text x="825" y="395" font-size="22">Font: ${e(C.FONTS[s.font])}</text>${charmRow}${rows}<text x="825" y="1065" font-size="20">${e(unitText)}</text><text x="825" y="1125" font-size="49" font-weight="700">Subtotal ${C.rupiah(amount.total)}</text><text x="825" y="1168" font-size="20" fill="#5d6c77">Belum termasuk ongkir. Desain dikonfirmasi admin.</text><text x="825" y="1205" font-size="17" fill="#5d6c77">${e(C.STRAP_NOTICE)}</text><text x="75" y="1315" font-size="19" fill="#5d6c77">Ilustrasi tampak atas, bukan foto / ukuran final. Urutan: dari gantungan ke bawah.</text><text x="75" y="1350" font-size="19" fill="#5d6c77">Lampirkan gambar ini bersama teks pesanan di WhatsApp.</text></g></svg>`;
  }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('download-design').addEventListener('click', async () => {
    const errors = C.validate(state);
    if (errors.length || quantityInvalid) { announce('Lengkapi desain dan jumlah produk sebelum mengunduh.'); $('design-errors').scrollIntoView({ block: 'center' }); return; }
    const button = $('download-design'), snapshot = C.normalize(state);
    button.disabled = true;
    let source;
    try {
      source = URL.createObjectURL(new Blob([exportSvg(snapshot)], { type: 'image/svg+xml;charset=utf-8' }));
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = source; });
      const canvas = document.createElement('canvas'); canvas.width = 1800; canvas.height = 1400;
      canvas.getContext('2d').drawImage(image, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG export failed');
      download(blob, `Cetakin-clicker-${snapshot.keys.length}-tombol.png`);
      announce('Gambar diunduh. Lampirkan sendiri di chat WhatsApp.');
    } catch (_) { announce('Gambar gagal diunduh. Gunakan link desain atau salin teks pesanan.'); }
    finally { if (source) URL.revokeObjectURL(source); button.disabled = false; }
  });
  window.addEventListener('hashchange', () => {
    try { const decoded = C.decode(location.hash); if (decoded) { state = decoded; active = 0; quantityInvalid = false; linkError = ''; retiredSymbolNotice = unavailableSymbols().length > 0; $('order-quantity').value = String(state.quantity); $('order-note').value = state.note; $('quick-text').value = ''; $('order-quantity').setAttribute('aria-invalid', 'false'); render(); announce('Desain dari link dibuka.'); } }
    catch (_) { announce('Link desain tidak valid. Desain saat ini tetap tersedia.'); }
  });
  // Galeri contoh desain (data di clicker-gallery.js). Memilih contoh = membuka link desainnya.
  function renderGallery() {
    const designs = window.CetakinClickerGallery?.DESIGNS || [];
    const grid = $('gallery-grid');
    if (!grid || !designs.length) return;
    grid.replaceChildren(...designs.map((item) => {
      const design = C.normalize({ ...item.design, quantity: 1, note: '' });
      const hash = C.encode(design);
      const li = document.createElement('li');
      li.className = 'gallery-card';
      const art = document.createElement('div');
      art.className = 'gallery-art';
      art.innerHTML = C.preview(design);
      // Gambar galeri hanya ilustrasi: buang peran tombol edit dari pratinjau builder.
      const svg = art.querySelector('svg');
      svg.setAttribute('aria-hidden', 'true'); svg.removeAttribute('aria-label'); svg.querySelector('title')?.remove();
      svg.querySelectorAll('[role], [tabindex], [aria-label]').forEach((node) => { node.removeAttribute('role'); node.removeAttribute('tabindex'); node.removeAttribute('aria-label'); });
      const tag = document.createElement('span');
      tag.className = 'gallery-tag' + (design.charms.length ? ' gallery-tag-charm' : '');
      tag.textContent = design.charms.length ? `Contoh + ${design.charms.length} charm` : 'Contoh';
      art.append(tag);
      const body = document.createElement('div'); body.className = 'gallery-body';
      const title = document.createElement('h3'); title.textContent = item.title;
      const note = document.createElement('p'); note.textContent = item.note;
      const meta = document.createElement('p'); meta.className = 'gallery-meta';
      const charmPart = design.charms.length ? ` + ${design.charms.length} charm` : '';
      meta.textContent = `${design.keys.length} tombol · ${C.assets.bases[design.shape].label}${charmPart} · ${C.rupiah(C.price(design).unit)}`;
      const use = document.createElement('a');
      use.className = 'gallery-use'; use.href = hash;
      use.textContent = 'Pakai desain ini';
      use.setAttribute('aria-label', `Pakai contoh desain ${item.title}`);
      use.addEventListener('click', (event) => {
        event.preventDefault();
        if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = hash;
        $('builder').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      });
      body.append(title, note, meta, use);
      li.append(art, body);
      return li;
    }));
    $('contoh-desain').hidden = false;
  }
  renderGallery();

  $('order-quantity').value = String(state.quantity); $('order-note').value = state.note;
  $('builder').hidden = false; $('mobile-order-bar').hidden = false;
  render();
})();
