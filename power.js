(() => {
  'use strict';
  const core = window.CetakinPower;
  const kits = window.CetakinKits || [];
  const $ = (selector) => document.querySelector(selector);
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const mA = (value) => `${number.format(value)} mA`;

  // rows: [{ id, qty, typ, peak }], dalam urutan ditambahkan.
  let rows = [];
  let activeKitId = null;
  let activeCategory = 'Semua';
  let searchQuery = '';
  const expandedRows = new Set();
  const params = new URLSearchParams(location.search);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgEl(markup) {
    const template = document.createElement('template');
    template.innerHTML = markup.trim();
    return template.content.firstChild;
  }

  let toastTimer;
  function toast(message) {
    const box = $('#power-toast');
    box.textContent = message;
    box.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('is-visible'), 2400);
  }

  // Ikon skematik khusus kategori komponen agar mudah dikenali tanpa membaca panjang.
  const GROUP_ICONS = {
    Board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4" fill="currentColor" stroke="none"/><path d="M9 2.5v3.5M15 2.5v3.5M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/></svg>',
    Sensor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="2.5"/><circle cx="8.5" cy="12" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/><path d="M9 17v3.5M12 17v3.5M15 17v3.5"/></svg>',
    'Motor & driver': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>',
    'Layar & suara': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M7.5 10.5h9M7.5 13h5M8 16.5v3M12 16.5v3M16 16.5v3"/></svg>',
  };

  const KIT_ICONS = {
    'kit-sensor-dasar': GROUP_ICONS.Sensor,
    'kit-penghindar-halangan': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="6" width="14" height="11" rx="2.5"/><circle cx="9.5" cy="11" r="1.4" fill="currentColor" stroke="none"/><circle cx="14.5" cy="11" r="1.4" fill="currentColor" stroke="none"/><path d="M2.5 11v4M21.5 11v4M9 17v3M15 17v3"/></svg>',
    'kit-line-follower': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19c4 0 4-7 8-7s4-7 8-7"/><rect x="8.5" y="9" width="7" height="6" rx="1.5" fill="currentColor" fill-opacity=".14"/></svg>',
    'kit-pemantau-tanaman': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20v-8"/><path d="M12 12C12 7 16 4 20 4c0 4-3 8-8 8Z"/><path d="M12 14C12 10 8.5 7.5 5 7.5c0 3.5 2.5 6.5 7 6.5Z"/></svg>',
  };

  const SOURCE_ICONS = {
    usb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="4" width="10" height="7" rx="1.5"/><path d="M9 11v4a3 3 0 0 0 6 0v-4M12 18v3"/></svg>',
    lm2596: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="8.5" cy="12" r="2.2"/><path d="M14 9.5h4M14 14.5h4"/></svg>',
    xl4005: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4M7 14h4M14.5 9v6M17.5 9v6"/></svg>',
    custom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8Z"/><path d="M12 17v4"/></svg>',
  };

  const STATUS_ICONS = {
    none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
    unknown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.5 1.5c0 1.5-2 2-2 3M12 17h.01"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.6 3.2 8.2 7.5 9 4.3-.8 7.5-4.4 7.5-9V6L12 3Z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
    tight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 21 19.5H3L12 3.5Z"/><path d="M12 10v4M12 17h.01"/></svg>',
    short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
  };

  const WARN_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5 18 16.5H2L10 2.5Z"/><path d="M10 8v3.5M10 14h.01"/></svg>';

  // State sumber daya aktif
  let activeSourceId = core.SOURCES[0].id;

  // 01. Render preset kit sebagai kartu visual
  const presetsWrap = $('#power-presets');
  function renderPresets() {
    presetsWrap.replaceChildren();
    for (const kit of kits) {
      const mapped = core.rowsFromKit(kit).rows;
      const totalParts = mapped.reduce((sum, item) => sum + item.qty, 0);
      const btn = el('button', 'power-preset-card');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(activeKitId === kit.id));
      const ico = el('span', 'power-preset-ico');
      ico.setAttribute('aria-hidden', 'true');
      ico.append(svgEl(KIT_ICONS[kit.id] || GROUP_ICONS.Board));
      const body = el('span', 'power-preset-body');
      body.append(
        el('strong', '', kit.name),
        el('small', '', `${kit.level} · ${totalParts} komponen aktif`)
      );
      btn.append(ico, body);
      btn.addEventListener('click', () => loadKit(kit));
      presetsWrap.append(btn);
    }
  }

  function loadKit(kit) {
    activeKitId = kit.id;
    rows = core.rowsFromKit(kit).rows.map((row) => ({ ...row }));
    const hasMotor = rows.some((row) => core.byId(row.id)?.rail === 'motor');
    selectSource(hasMotor ? 'lm2596' : 'usb');
    $('#separate-motor').checked = true;
    $('#use-battery').checked = hasMotor;
    render();
    toast(`${kit.name} dimuat.`);
  }

  // 02. Pemilih komponen visual dengan tab kategori & pencarian
  const categories = ['Semua', ...new Set(core.COMPONENTS.map((item) => item.group))];
  const tabsWrap = $('#picker-tabs');
  function renderTabs() {
    tabsWrap.replaceChildren();
    for (const cat of categories) {
      const btn = el('button', 'picker-tab', cat);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(activeCategory === cat));
      btn.addEventListener('click', () => {
        activeCategory = cat;
        renderTabs();
        renderPicker();
      });
      tabsWrap.append(btn);
    }
  }

  function renderPicker() {
    const grid = $('#picker-grid');
    grid.replaceChildren();
    const q = searchQuery.trim().toLowerCase();
    const qtyById = new Map(rows.map((row) => [row.id, row.qty]));
    const filtered = core.COMPONENTS.filter((item) => {
      if (activeCategory !== 'Semua' && item.group !== activeCategory) return false;
      if (!q) return true;
      return `${item.name} ${item.group} ${item.note || ''}`.toLowerCase().includes(q);
    });

    for (const item of filtered) {
      const count = qtyById.get(item.id) || 0;
      const cls = ['picker-tile'];
      if (item.rail === 'motor') cls.push('is-motor');
      if (count > 0) cls.push('is-added');
      const btn = el('button', cls.join(' '));
      btn.type = 'button';
      btn.setAttribute('aria-label', `Tambah ${item.name}`);

      const ico = el('span', 'picker-ico');
      ico.setAttribute('aria-hidden', 'true');
      ico.append(svgEl(GROUP_ICONS[item.group] || GROUP_ICONS.Sensor));

      const info = el('span', 'picker-tile-info');
      info.append(el('span', 'picker-tile-name', item.name));
      const range = item.typ === item.peak
        ? `${number.format(item.typ)} mA`
        : `${number.format(item.typ)}–${number.format(item.peak)} mA`;
      info.append(el('span', 'picker-tile-meta', item.rail === 'motor' ? `${range} · motor` : range));

      btn.append(ico, info);
      if (count > 0) btn.append(el('span', 'picker-qty-tag', `×${count}`));
      else btn.append(el('span', 'picker-plus-tag', '+'));

      btn.addEventListener('click', () => addPart(item.id));
      grid.append(btn);
    }

    $('#picker-empty').hidden = filtered.length > 0;
  }

  function addPart(id) {
    activeKitId = null;
    const existing = rows.find((row) => row.id === id);
    if (existing) existing.qty = Math.min(core.MAX_QTY, existing.qty + 1);
    else rows.push({ id, qty: 1 });
    render();
    toast(`${core.byId(id).name} ditambahkan.`);
  }

  // 03. Sumber daya & preset baterai
  const sourceCardsWrap = $('#source-cards');
  function selectSource(id, customCapacity) {
    const source = core.SOURCES.find((item) => item.id === id) || core.SOURCES[0];
    activeSourceId = source.id;
    $('#source-capacity').value = customCapacity !== undefined ? customCapacity : source.capacity;
    const note = $('#source-note');
    note.replaceChildren(document.createTextNode(source.note));
    if (source.guide) {
      const link = el('a', '', ' Baca panduannya.');
      link.href = `./panduan/${source.guide}.html`;
      note.append(link);
    }
    renderSourceCards();
  }

  function renderSourceCards() {
    sourceCardsWrap.replaceChildren();
    for (const source of core.SOURCES) {
      const btn = el('button', 'source-card');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(activeSourceId === source.id));
      const ico = el('span', 'source-card-ico');
      ico.setAttribute('aria-hidden', 'true');
      ico.append(svgEl(SOURCE_ICONS[source.id] || SOURCE_ICONS.custom));
      const copy = el('span');
      copy.append(
        el('strong', '', source.label),
        el('small', '', `Kapasitas ±${number.format(source.capacity)} mA`)
      );
      btn.append(ico, copy);
      btn.addEventListener('click', () => {
        selectSource(source.id);
        renderResult();
      });
      sourceCardsWrap.append(btn);
    }
  }

  const batteryPresetsWrap = $('#battery-presets');
  function renderBatteryPresets() {
    const curV = Number($('#battery-volts').value);
    const curCap = Number($('#battery-capacity').value);
    batteryPresetsWrap.replaceChildren();
    for (const preset of core.BATTERY_PRESETS || []) {
      const active = Math.abs(curV - preset.volts) < 0.05 && curCap === preset.capacityMah;
      const btn = el('button', 'battery-preset-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(active));
      btn.append(el('strong', '', preset.label), el('small', '', preset.detail));
      btn.addEventListener('click', () => {
        $('#battery-volts').value = String(preset.volts);
        $('#battery-capacity').value = String(preset.capacityMah);
        renderBatteryPresets();
        renderResult();
      });
      batteryPresetsWrap.append(btn);
    }
  }

  // Kontrol jumlah & ubah mA pada daftar rangkaian terpilih
  function stepper(row) {
    const base = core.byId(row.id);
    const wrap = el('div', 'power-qty');
    const minus = el('button', '', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', `Kurangi ${base.name}`);
    const input = el('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(core.MAX_QTY);
    input.value = String(row.qty);
    input.inputMode = 'numeric';
    input.setAttribute('aria-label', `Jumlah ${base.name}`);
    const plus = el('button', '', '+');
    plus.type = 'button';
    plus.setAttribute('aria-label', `Tambah ${base.name}`);
    minus.addEventListener('click', () => {
      activeKitId = null;
      row.qty = Math.max(1, row.qty - 1);
      render();
    });
    plus.addEventListener('click', () => {
      activeKitId = null;
      row.qty = Math.min(core.MAX_QTY, row.qty + 1);
      render();
    });
    input.addEventListener('change', () => {
      activeKitId = null;
      const value = Math.floor(Number(input.value));
      row.qty = Number.isFinite(value) ? Math.min(core.MAX_QTY, Math.max(1, value)) : 1;
      render();
    });
    wrap.append(minus, input, plus);
    return wrap;
  }

  function currentField(row, key, label) {
    const base = core.byId(row.id);
    const field = el('label', 'power-current');
    field.append(el('span', '', label));
    const input = el('input');
    input.type = 'number';
    input.min = '0';
    input.max = '20000';
    input.step = 'any';
    input.inputMode = 'decimal';
    input.value = String(row[key] ?? base[key]);
    input.addEventListener('change', () => {
      const value = Number(String(input.value).replace(',', '.'));
      row[key] = Number.isFinite(value) && value >= 0 ? value : base[key];
      if (key === 'typ' && (row.peak ?? base.peak) < row.typ) row.peak = row.typ;
      if (key === 'peak' && row.peak < (row.typ ?? base.typ)) row.peak = row.typ ?? base.typ;
      render();
    });
    field.append(input, el('small', '', 'mA'));
    return field;
  }

  function renderParts(result) {
    const list = $('#power-parts');
    list.replaceChildren();
    const shares = new Map(core.loadBreakdown(result.items).map((item) => [item.id, item.share]));
    const totalCount = rows.reduce((sum, item) => sum + item.qty, 0);
    $('#parts-count').textContent = `${totalCount} komponen`;
    $('#clear-parts').hidden = rows.length === 0;

    for (const row of rows) {
      const base = core.byId(row.id);
      const typVal = row.typ ?? base.typ;
      const peakVal = row.peak ?? base.peak;
      const share = shares.get(row.id) || 0;
      const isOpen = expandedRows.has(row.id);

      const li = el('li', `power-part rail-${base.rail}`);
      const top = el('div', 'power-part-top');
      const info = el('div', 'power-part-info');
      const title = el('div', 'power-part-title');
      title.append(el('strong', '', base.name));
      title.append(el('span', `power-badge basis-${base.basis}`, base.basis === 'datasheet' ? 'datasheet' : 'perkiraan'));
      if (base.rail === 'motor') title.append(el('span', 'power-badge rail', 'jalur motor'));
      info.append(title);

      const summary = el('p', 'power-part-summary');
      const totalPeak = peakVal * row.qty;
      const totalTyp = typVal * row.qty;
      summary.append(
        document.createTextNode('Total: '),
        el('b', '', `${mA(totalTyp)} normal`),
        document.createTextNode(' · '),
        el('b', '', `${mA(totalPeak)} puncak`),
        document.createTextNode(` (${share}% beban)`)
      );
      info.append(summary);

      if (base.note || base.guide) {
        const meta = el('p', 'power-part-note');
        if (base.note) meta.append(document.createTextNode(`${base.note} `));
        if (base.guide) {
          const link = el('a', '', 'Panduan wiring');
          link.href = `./panduan/${base.guide}.html`;
          meta.append(link);
        }
        info.append(meta);
      }

      top.append(info);

      const bar = el('div', 'power-part-bar');
      bar.setAttribute('aria-hidden', 'true');
      const barFill = el('i');
      barFill.style.width = `${Math.max(4, Math.min(100, share))}%`;
      bar.append(barFill);

      const controls = el('div', 'power-part-controls');
      const editBtn = el('button', 'power-edit-toggle', isOpen ? 'Tutup mA' : 'Ubah mA');
      editBtn.type = 'button';
      editBtn.setAttribute('aria-expanded', String(isOpen));
      editBtn.addEventListener('click', () => {
        if (expandedRows.has(row.id)) expandedRows.delete(row.id);
        else expandedRows.add(row.id);
        render();
      });

      const remove = el('button', 'power-remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Hapus ${base.name}`);
      remove.addEventListener('click', () => {
        activeKitId = null;
        rows = rows.filter((item) => item !== row);
        expandedRows.delete(row.id);
        render();
      });

      controls.append(stepper(row), editBtn, remove);
      li.append(top, bar, controls);

      if (isOpen) {
        const drawer = el('div', 'power-edit-drawer');
        drawer.append(
          currentField(row, 'typ', 'Normal per unit'),
          currentField(row, 'peak', 'Puncak per unit')
        );
        li.append(drawer);
      }

      list.append(li);
    }

    $('#power-empty').hidden = rows.length > 0;
  }

  // Skema aliran daya SVG dinamis: memperlihatkan jalur 5 V, cabang motor terpisah, dan common GND.
  function renderSchematic(result, options) {
    const stage = $('#schematic-stage');
    const modeTag = $('#schematic-mode');

    if (!result.items.length) {
      modeTag.textContent = 'Belum ada beban';
      modeTag.className = 'viz-tag';
      stage.replaceChildren(svgEl(`
        <svg class="schematic-svg" viewBox="0 0 380 120" role="img" aria-label="Skema aliran daya menunggu komponen">
          <rect x="12" y="34" width="94" height="52" rx="10" fill="#172431" stroke="#33485c" stroke-dasharray="4 4"/>
          <text x="59" y="57" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="700" font-family="Outfit,sans-serif">SUMBER 5 V</text>
          <text x="59" y="73" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="DM Sans,sans-serif">${options.source.shortLabel || options.source.label}</text>
          <path d="M106 60h58" stroke="#33485c" stroke-width="2.5" stroke-dasharray="5 4"/>
          <rect x="164" y="26" width="204" height="68" rx="10" fill="#13202c" stroke="#33485c" stroke-dasharray="4 4"/>
          <text x="266" y="56" text-anchor="middle" fill="#cbd5e1" font-size="11.5" font-weight="700" font-family="Outfit,sans-serif">Pilih kit atau komponen</text>
          <text x="266" y="74" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="DM Sans,sans-serif">Skema kabel daya muncul otomatis di sini</text>
        </svg>
      `));
      return;
    }

    const hasMotor = result.motor.count > 0;
    const isSeparate = options.separateMotorSupply;
    const level = result.logicStatus.level;
    const lineColor = level === 'short' ? '#fca5a5' : level === 'tight' ? '#fcd34d' : '#6ee7a8';
    const srcName = (options.source.shortLabel || options.source.label).slice(0, 15);
    const batLabel = options.battery && Number(options.battery.volts) > 0
      ? `Baterai ${number.format(Number(options.battery.volts))} V`
      : 'Adaptor / USB';

    if (!hasMotor) {
      modeTag.textContent = '1 jalur 5 V';
      modeTag.className = 'viz-tag is-ok';
      stage.replaceChildren(svgEl(`
        <svg class="schematic-svg" viewBox="0 0 380 124" role="img" aria-label="Skema aliran daya satu jalur 5 volt">
          <rect x="10" y="34" width="96" height="54" rx="10" fill="#172431" stroke="#3b5369"/>
          <text x="58" y="57" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="700" font-family="Outfit,sans-serif">SUMBER</text>
          <text x="58" y="74" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="DM Sans,sans-serif">${srcName}</text>

          <path d="M106 61h98" stroke="${lineColor}" stroke-width="3" stroke-linecap="round"/>
          <polygon points="204,61 196,56 196,66" fill="${lineColor}"/>
          <rect x="122" y="37" width="66" height="19" rx="5" fill="#0f1a24" stroke="${lineColor}" stroke-width="1"/>
          <text x="155" y="50" text-anchor="middle" fill="${lineColor}" font-size="10" font-weight="700" font-family="DM Sans,sans-serif">${mA(result.sharedPeak)}</text>

          <rect x="208" y="26" width="162" height="70" rx="11" fill="#172b3a" stroke="#38bdf8" stroke-width="1.4"/>
          <text x="289" y="51" text-anchor="middle" fill="#7dd3fc" font-size="10" font-weight="700" font-family="Outfit,sans-serif">BOARD &amp; SENSOR (${result.logic.count})</text>
          <text x="289" y="69" text-anchor="middle" fill="#fff" font-size="12" font-weight="700" font-family="DM Sans,sans-serif">Normal ${mA(result.logic.typ)}</text>
          <text x="289" y="84" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="DM Sans,sans-serif">Puncak ${mA(result.logic.peak)}</text>
        </svg>
      `));
      return;
    }

    if (isSeparate) {
      modeTag.textContent = '2 jalur + GND bersama';
      modeTag.className = 'viz-tag is-ok';
      stage.replaceChildren(svgEl(`
        <svg class="schematic-svg" viewBox="0 0 380 176" role="img" aria-label="Skema dua jalur terpisah dengan ground bersama untuk motor dan board">
          <rect x="8" y="58" width="84" height="58" rx="10" fill="#1b2a38" stroke="#64748b"/>
          <text x="50" y="82" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">CATU UTAMA</text>
          <text x="50" y="99" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" font-family="DM Sans,sans-serif">${batLabel}</text>

          <!-- Cabang atas: ke 5V -> Board & Sensor -->
          <path d="M92 74 H110 V40 H124" fill="none" stroke="${lineColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="124" y="18" width="84" height="44" rx="9" fill="#172431" stroke="${lineColor}"/>
          <text x="166" y="37" text-anchor="middle" fill="${lineColor}" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">JALUR 5 V</text>
          <text x="166" y="52" text-anchor="middle" fill="#fff" font-size="10" font-family="DM Sans,sans-serif">${srcName}</text>
          <path d="M208 40 H230" stroke="${lineColor}" stroke-width="2.6"/>
          <polygon points="232,40 225,35.5 225,44.5" fill="${lineColor}"/>

          <rect x="234" y="14" width="138" height="52" rx="10" fill="#172b3a" stroke="#38bdf8" stroke-width="1.3"/>
          <text x="303" y="34" text-anchor="middle" fill="#7dd3fc" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">BOARD &amp; SENSOR (${result.logic.count})</text>
          <text x="303" y="52" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="700" font-family="DM Sans,sans-serif">${mA(result.logic.peak)} puncak</text>

          <!-- Cabang bawah: langsung ke Motor & Servo -->
          <path d="M92 100 H110 V132 H230" fill="none" stroke="#ff9a43" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <polygon points="232,132 225,127.5 225,136.5" fill="#ff9a43"/>
          <rect x="124" y="114" width="92" height="19" rx="5" fill="#2c1d10" stroke="#ff9a43" stroke-width="1"/>
          <text x="170" y="127" text-anchor="middle" fill="#ffb877" font-size="9.5" font-weight="700" font-family="DM Sans,sans-serif">Catu motor terpisah</text>

          <rect x="234" y="106" width="138" height="52" rx="10" fill="#2b1d12" stroke="#ff9a43" stroke-width="1.3"/>
          <text x="303" y="126" text-anchor="middle" fill="#ffb877" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">MOTOR &amp; SERVO (${result.motor.count})</text>
          <text x="303" y="144" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="700" font-family="DM Sans,sans-serif">${mA(result.motor.peak)} puncak</text>

          <!-- Garis Common GND -->
          <path d="M303 66 V106" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 3"/>
          <rect x="255" y="77" width="96" height="18" rx="9" fill="#0b1219" stroke="#cbd5e1" stroke-width="1"/>
          <text x="303" y="89.5" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">GND BERSAMA</text>
        </svg>
      `));
      return;
    }

    // Motor tercampur di 1 jalur 5 V (berisiko restart)
    modeTag.textContent = '1 jalur tercampur (risiko restart)';
    modeTag.className = 'viz-tag is-warn';
    stage.replaceChildren(svgEl(`
      <svg class="schematic-svg" viewBox="0 0 380 166" role="img" aria-label="Peringatan: motor dan board memakai jalur 5 volt yang sama">
        <rect x="10" y="54" width="96" height="58" rx="10" fill="#3a1614" stroke="#fca5a5"/>
        <text x="58" y="78" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">SUMBER 5 V</text>
        <text x="58" y="95" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" font-family="DM Sans,sans-serif">${srcName}</text>

        <path d="M106 83 H160 V42 H224" fill="none" stroke="#fca5a5" stroke-width="2.6"/>
        <path d="M160 83 V124 H224" fill="none" stroke="#fca5a5" stroke-width="2.6"/>
        <polygon points="226,42 219,37.5 219,46.5" fill="#fca5a5"/>
        <polygon points="226,124 219,119.5 219,128.5" fill="#fca5a5"/>

        <rect x="116" y="70" width="98" height="24" rx="6" fill="#4a1a17" stroke="#fca5a5"/>
        <text x="165" y="85.5" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700" font-family="DM Sans,sans-serif">! ${mA(result.sharedPeak)} puncak</text>

        <rect x="228" y="18" width="142" height="48" rx="10" fill="#172b3a" stroke="#38bdf8"/>
        <text x="299" y="38" text-anchor="middle" fill="#7dd3fc" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">BOARD &amp; SENSOR (${result.logic.count})</text>
        <text x="299" y="54" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="DM Sans,sans-serif">${mA(result.logic.peak)} puncak</text>

        <rect x="228" y="98" width="142" height="50" rx="10" fill="#3a1614" stroke="#fca5a5"/>
        <text x="299" y="118" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700" font-family="Outfit,sans-serif">MOTOR &amp; SERVO (${result.motor.count})</text>
        <text x="299" y="135" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="DM Sans,sans-serif">Bisa bikin board restart</text>
      </svg>
    `));
  }

  const STATUS = {
    none: ['Pilih komponen dulu', 'Pilih paket kit atau ketuk komponen di sebelah kiri untuk melihat hasil.'],
    unknown: ['Isi kemampuan sumber', 'Masukkan arus maksimum sumber 5 V untuk dibandingkan.'],
    ok: ['Aman dipakai', 'Sumber 5 V masih punya cadangan di atas lonjakan puncak.'],
    tight: ['Sumber mepet', 'Arus puncak hampir menyentuh batas sumber. Board rawan restart saat semua aktif bersamaan.'],
    short: ['Sumber tidak cukup', 'Lonjakan puncak melewati kemampuan sumber 5 V. Ganti sumber lebih besar atau pisahkan catu motor.'],
  };

  function settings() {
    const source = core.SOURCES.find((item) => item.id === activeSourceId) || core.SOURCES[0];
    return {
      source,
      logicCapacity: Number($('#source-capacity').value) || 0,
      separateMotorSupply: $('#separate-motor').checked,
      battery: $('#use-battery').checked
        ? { volts: $('#battery-volts').value, capacityMah: $('#battery-capacity').value }
        : null,
    };
  }

  function renderResult() {
    const options = settings();
    const result = core.calculate({ rows, ...options });
    const level = result.items.length ? result.logicStatus.level : 'none';
    const [title, text] = STATUS[level];

    // 1. Status banner & tombol perbaikan cepat
    const statusBox = $('#power-status');
    statusBox.dataset.level = level;
    $('#status-icon').replaceChildren(svgEl(STATUS_ICONS[level] || STATUS_ICONS.none));
    $('#status-title').textContent = title;
    $('#status-text').textContent = level === 'none' || level === 'unknown'
      ? text
      : `${text} Minimal disarankan ${mA(result.logicStatus.need)}.`;

    const fixBtn = $('#smart-fix-btn');
    const fix = core.recommendFix(result, { separateMotorSupply: options.separateMotorSupply });
    if (fix) {
      fixBtn.hidden = false;
      fixBtn.textContent = fix.label;
      fixBtn.onclick = () => {
        if (fix.type === 'separate-motor') {
          $('#separate-motor').checked = true;
          toast('Catu motor dipisahkan.');
        } else if (fix.type === 'switch-source') {
          selectSource(fix.sourceId);
          toast(`Sumber diubah ke ${core.SOURCES.find((s) => s.id === fix.sourceId).label}.`);
        } else if (fix.type === 'custom-source') {
          selectSource('custom', fix.capacity);
          toast(`Kapasitas sumber dinaikkan ke ${mA(fix.capacity)}.`);
        }
        renderResult();
      };
    } else {
      fixBtn.hidden = true;
      fixBtn.onclick = null;
    }

    // 2. Meteran kapasitas jalur 5 V
    const logicTypVal = options.separateMotorSupply ? result.logic.typ : result.logic.typ + result.motor.typ;
    const cap = options.logicCapacity;
    const peakPct = cap > 0 ? Math.round((result.sharedPeak / cap) * 100) : 0;
    const typPct = cap > 0 ? Math.round((logicTypVal / cap) * 100) : 0;

    $('#meter-pct').textContent = cap > 0
      ? `${peakPct}% dari kapasitas`
      : 'Isi kapasitas mA';
    const meterTrack = $('#meter-track');
    meterTrack.dataset.level = level;
    meterTrack.setAttribute('aria-label', `Meteran beban jalur 5 V: ${peakPct} persen dari kapasitas sumber`);
    $('#meter-peak').style.width = `${Math.min(100, peakPct)}%`;
    $('#meter-typ').style.width = `${Math.min(100, typPct)}%`;
    $('#logic-typ').textContent = mA(logicTypVal);
    $('#logic-peak').textContent = mA(result.sharedPeak);
    $('#meter-cap').textContent = mA(cap);

    // 3. Skema aliran daya SVG
    renderSchematic(result, options);

    // 4. Ringkasan motor & baterai visual
    const hasMotor = result.motor.count > 0;
    $('#motor-metrics').hidden = !hasMotor;
    $('#motor-values').textContent = `${mA(result.motor.peak)} puncak`;
    $('#motor-sub').textContent = `Normal ${mA(result.motor.typ)} · ${options.separateMotorSupply ? 'catu terpisah' : 'satu sumber 5 V'}`;

    const useBat = Boolean(options.battery);
    $('#battery-panel').hidden = !useBat;
    $('#battery-metric').hidden = !useBat;
    const glyph = $('#battery-glyph');
    const bars = [...glyph.querySelectorAll('i')];
    if (result.battery) {
      const hrs = result.battery.hours;
      $('#battery-hours').textContent = `±${number.format(hrs)} jam`;
      const tone = hrs < 1.5 ? 'Cepat habis' : hrs < 4 ? 'Cukup untuk demo' : 'Awet dipakai';
      $('#battery-sub').textContent = `${tone} · rata-rata ${mA(result.battery.drawMa)}`;
      const filled = hrs >= 6 ? 5 : hrs >= 4 ? 4 : hrs >= 2 ? 3 : hrs >= 1 ? 2 : 1;
      glyph.className = `battery-glyph ${filled <= 2 ? 'is-low' : filled === 3 ? 'is-mid' : ''}`;
      bars.forEach((b, idx) => b.classList.toggle('on', idx < filled));
    } else {
      $('#battery-hours').textContent = '–';
      $('#battery-sub').textContent = result.items.length ? 'Isi voltase dan mAh baterai' : 'Pilih komponen untuk menghitung';
      glyph.className = 'battery-glyph';
      bars.forEach((b) => b.classList.remove('on'));
    }

    // 5. Breakdown komponen paling boros
    const breakdown = core.loadBreakdown(result.items);
    const breakdownBlock = $('#breakdown-block');
    const breakdownList = $('#breakdown-list');
    breakdownBlock.hidden = breakdown.length === 0;
    breakdownList.replaceChildren();
    for (const item of breakdown.slice(0, 5)) {
      const li = el('li', `breakdown-item rail-${item.rail}`);
      const row = el('div', 'breakdown-row');
      row.append(
        el('span', '', `${item.qty}× ${item.name}`),
        el('strong', '', `${mA(item.peakTotal)} (${item.share}%)`)
      );
      const track = el('div', 'breakdown-bar');
      const fill = el('i');
      fill.style.width = `${Math.max(4, item.share)}%`;
      track.append(fill);
      li.append(row, track);
      breakdownList.append(li);
    }

    // 6. Peringatan teknis
    const warnings = $('#power-warnings');
    warnings.replaceChildren(...result.warnings.map((warning) => {
      const li = el('li');
      li.append(svgEl(WARN_ICON), el('span', '', warning.text));
      return li;
    }));

    // 7. WhatsApp CTA
    const wa = $('#power-whatsapp');
    const message = result.items.length
      ? core.summaryMessage(result, {
          sourceLabel: options.source.label,
          logicCapacity: options.logicCapacity,
          separateMotorSupply: options.separateMotorSupply,
        })
      : 'Halo Kak, saya ingin konsultasi kebutuhan daya rangkaian robotika. Mohon bantuannya. Terima kasih.';
    wa.href = window.CetakinContact ? window.CetakinContact.url(message) : wa.href;

    // 8. Sinkron bar mobile mengambang
    const mobBar = $('#power-mobile-bar');
    mobBar.dataset.level = level;
    $('#mobile-bar-title').textContent = result.items.length ? `${title} · ${peakPct}%` : 'Belum ada komponen';
    $('#mobile-bar-sub').textContent = result.items.length
      ? `${mA(result.sharedPeak)} puncak${result.battery ? ` · baterai ±${number.format(result.battery.hours)} jam` : ''}`
      : 'Ketuk kit atau komponen di atas';
    updateMobileBarVisibility();

    return result;
  }

  function saveUrl() {
    const url = new URL(location.href);
    const encoded = core.encodeRows(rows);
    if (encoded) url.searchParams.set('c', encoded);
    else url.searchParams.delete('c');
    url.searchParams.delete('kit');
    history.replaceState(null, '', url);
  }

  function render() {
    const result = renderResult();
    renderPresets();
    renderPicker();
    renderParts(result);
    saveUrl();
  }

  // Sembunyikan bar mobile bila panel hasil sedang terlihat agar tidak tumpang tindih
  let resultInView = false;
  function updateMobileBarVisibility() {
    const mobBar = $('#power-mobile-bar');
    mobBar.hidden = resultInView || rows.length === 0;
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      resultInView = entries[0]?.isIntersecting || false;
      updateMobileBarVisibility();
    }, { threshold: 0.12 });
    observer.observe($('#hasil-daya'));
  }

  // Event listeners
  $('#picker-search').addEventListener('input', (event) => {
    searchQuery = event.target.value;
    renderPicker();
  });
  $('#clear-parts').addEventListener('click', () => {
    activeKitId = null;
    rows = [];
    expandedRows.clear();
    render();
    toast('Daftar komponen dikosongkan.');
  });
  for (const id of ['#source-capacity', '#battery-volts', '#battery-capacity']) {
    $(id).addEventListener('input', () => {
      if (id !== '#source-capacity') renderBatteryPresets();
      renderResult();
    });
  }
  for (const id of ['#separate-motor', '#use-battery']) {
    $(id).addEventListener('change', renderResult);
  }
  $('#copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Link hitungan tersalin.');
    } catch (_) {
      toast('Salin otomatis gagal. Salin alamat dari address bar.');
    }
  });

  // Inisialisasi
  renderTabs();
  selectSource(activeSourceId);
  renderBatteryPresets();
  const kit = kits.find((item) => item.id === params.get('kit'));
  if (kit) {
    loadKit(kit);
  } else {
    rows = core.decodeRows(params.get('c'));
    render();
  }
})();
