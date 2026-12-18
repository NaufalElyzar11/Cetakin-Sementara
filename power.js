(() => {
  'use strict';
  const core = window.CetakinPower;
  const kits = window.CetakinKits || [];
  const $ = (selector) => document.querySelector(selector);
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const mA = (value) => `${number.format(value)} mA`;

  // rows: [{ id, qty, typ, peak }], dalam urutan ditambahkan.
  let rows = [];
  const params = new URLSearchParams(location.search);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  let toastTimer;
  function toast(message) {
    const box = $('#power-toast');
    box.textContent = message; box.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('is-visible'), 2400);
  }

  // Pilihan komponen dikelompokkan seperti katalog.
  const select = $('#part-select');
  const groups = new Map();
  for (const item of core.COMPONENTS) {
    if (!groups.has(item.group)) {
      const optgroup = document.createElement('optgroup'); optgroup.label = item.group;
      groups.set(item.group, optgroup); select.append(optgroup);
    }
    const option = el('option', '', item.name); option.value = item.id;
    groups.get(item.group).append(option);
  }

  const sourceSelect = $('#source-select');
  for (const source of core.SOURCES) {
    const option = el('option', '', `${source.label} (±${number.format(source.capacity)} mA)`); option.value = source.id;
    sourceSelect.append(option);
  }
  function applySource() {
    const source = core.SOURCES.find((item) => item.id === sourceSelect.value) || core.SOURCES[0];
    $('#source-capacity').value = source.capacity;
    const note = $('#source-note'); note.replaceChildren(document.createTextNode(source.note));
    if (source.guide) {
      const link = el('a', '', ' Baca panduannya.'); link.href = `./panduan/${source.guide}.html`;
      note.append(link);
    }
  }

  // Paket kit dari kits.js.
  const presets = $('#power-presets');
  for (const kit of kits) {
    const button = el('button', 'power-chip', kit.name); button.type = 'button';
    button.addEventListener('click', () => loadKit(kit));
    presets.append(button);
  }
  function loadKit(kit) {
    rows = core.rowsFromKit(kit).rows.map((row) => ({ ...row }));
    // Paket robot memakai motor/servo; paket sensor cukup dari USB.
    const hasMotor = rows.some((row) => core.byId(row.id)?.rail === 'motor');
    sourceSelect.value = hasMotor ? 'lm2596' : 'usb'; applySource();
    $('#separate-motor').checked = true;
    $('#use-battery').checked = hasMotor;
    render();
    toast(`${kit.name} dimuat.`);
  }

  function addPart(id) {
    const existing = rows.find((row) => row.id === id);
    if (existing) existing.qty = Math.min(core.MAX_QTY, existing.qty + 1);
    else rows.push({ id, qty: 1 });
    render();
  }

  function stepper(row) {
    const wrap = el('div', 'power-qty');
    const minus = el('button', '', '−'); minus.type = 'button'; minus.setAttribute('aria-label', `Kurangi ${core.byId(row.id).name}`);
    const input = el('input'); input.type = 'number'; input.min = '1'; input.max = String(core.MAX_QTY); input.value = String(row.qty);
    input.inputMode = 'numeric'; input.setAttribute('aria-label', `Jumlah ${core.byId(row.id).name}`);
    const plus = el('button', '', '+'); plus.type = 'button'; plus.setAttribute('aria-label', `Tambah ${core.byId(row.id).name}`);
    minus.addEventListener('click', () => { row.qty = Math.max(1, row.qty - 1); render(); });
    plus.addEventListener('click', () => { row.qty = Math.min(core.MAX_QTY, row.qty + 1); render(); });
    input.addEventListener('change', () => {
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
    const input = el('input'); input.type = 'number'; input.min = '0'; input.max = '20000'; input.step = 'any';
    input.inputMode = 'decimal'; input.value = String(row[key] ?? base[key]);
    input.addEventListener('change', () => {
      const value = Number(String(input.value).replace(',', '.'));
      row[key] = Number.isFinite(value) && value >= 0 ? value : base[key];
      // Arus puncak tidak mungkin lebih kecil dari arus normal.
      if (key === 'typ' && (row.peak ?? base.peak) < row.typ) row.peak = row.typ;
      if (key === 'peak' && row.peak < (row.typ ?? base.typ)) row.peak = row.typ ?? base.typ;
      render();
    });
    field.append(input, el('small', '', 'mA'));
    return field;
  }

  function renderParts() {
    const list = $('#power-parts');
    list.replaceChildren();
    for (const row of rows) {
      const base = core.byId(row.id);
      const li = el('li', `power-part rail-${base.rail}`);
      const info = el('div', 'power-part-info');
      const title = el('div', 'power-part-title');
      title.append(el('strong', '', base.name));
      title.append(el('span', `power-badge basis-${base.basis}`, base.basis === 'datasheet' ? 'datasheet' : 'perkiraan'));
      if (base.rail === 'motor') title.append(el('span', 'power-badge rail', 'motor'));
      info.append(title);
      const meta = el('p', 'power-part-note');
      if (base.note) meta.append(document.createTextNode(`${base.note} `));
      if (base.guide) { const link = el('a', '', 'Panduan'); link.href = `./panduan/${base.guide}.html`; meta.append(link); }
      if (meta.childNodes.length) info.append(meta);
      const controls = el('div', 'power-part-controls');
      const remove = el('button', 'power-remove', '×'); remove.type = 'button'; remove.setAttribute('aria-label', `Hapus ${base.name}`);
      remove.addEventListener('click', () => { rows = rows.filter((item) => item !== row); render(); });
      controls.append(stepper(row), currentField(row, 'typ', 'Normal'), currentField(row, 'peak', 'Puncak'), remove);
      li.append(info, controls);
      list.append(li);
    }
    $('#power-empty').hidden = rows.length > 0;
  }

  const STATUS = {
    none: ['Tambahkan komponen', 'Hasil muncul setelah ada komponen.'],
    unknown: ['Isi kemampuan sumber', 'Masukkan arus maksimum sumber 5 V untuk dibandingkan.'],
    ok: ['Sumber 5 V cukup', 'Masih ada cadangan di atas arus puncak.'],
    tight: ['Mepet', 'Sumber hanya sedikit di atas arus puncak. Board bisa restart saat semua menyala bersamaan.'],
    short: ['Sumber kurang', 'Arus puncak melebihi kemampuan sumber. Pakai sumber yang lebih besar atau kurangi beban.'],
  };

  function settings() {
    const source = core.SOURCES.find((item) => item.id === sourceSelect.value) || core.SOURCES[0];
    return {
      source,
      logicCapacity: Number($('#source-capacity').value) || 0,
      separateMotorSupply: $('#separate-motor').checked,
      battery: $('#use-battery').checked ? { volts: $('#battery-volts').value, capacityMah: $('#battery-capacity').value } : null,
    };
  }

  function renderResult() {
    const options = settings();
    const result = core.calculate({ rows, ...options });
    const level = result.items.length ? result.logicStatus.level : 'none';
    const [title, text] = STATUS[level];
    $('#power-status').dataset.level = level;
    $('#status-title').textContent = title;
    $('#status-text').textContent = level === 'none' || level === 'unknown' ? text : `${text} Disarankan minimal ${mA(result.logicStatus.need)}.`;
    $('#logic-typ').textContent = mA(options.separateMotorSupply ? result.logic.typ : result.logic.typ + result.motor.typ);
    $('#logic-peak').textContent = mA(result.sharedPeak);
    $('#motor-metrics').hidden = !result.motor.count;
    $('#motor-values').textContent = `${mA(result.motor.typ)} / ${mA(result.motor.peak)}`;
    $('#battery-metric').hidden = !options.battery;
    $('#battery-hours').textContent = result.battery ? `±${number.format(result.battery.hours)} jam` : '–';
    $('#battery-fields').hidden = !options.battery;
    $('#battery-help').hidden = !options.battery;
    const warnings = $('#power-warnings');
    warnings.replaceChildren(...result.warnings.map((warning) => el('li', '', warning.text)));
    const wa = $('#power-whatsapp');
    const message = result.items.length
      ? core.summaryMessage(result, { sourceLabel: options.source.label, logicCapacity: options.logicCapacity, separateMotorSupply: options.separateMotorSupply })
      : 'Halo Kak, saya ingin konsultasi kebutuhan daya rangkaian robotika. Mohon bantuannya. Terima kasih.';
    wa.href = window.CetakinContact ? window.CetakinContact.url(message) : wa.href;
  }

  function saveUrl() {
    const url = new URL(location.href);
    const encoded = core.encodeRows(rows);
    encoded ? url.searchParams.set('c', encoded) : url.searchParams.delete('c');
    url.searchParams.delete('kit');
    history.replaceState(null, '', url);
  }

  function render() {
    renderParts();
    renderResult();
    saveUrl();
  }

  $('#add-part-form').addEventListener('submit', (event) => { event.preventDefault(); addPart(select.value); });
  $('#clear-parts').addEventListener('click', () => { rows = []; render(); });
  sourceSelect.addEventListener('change', () => { applySource(); renderResult(); });
  for (const id of ['#source-capacity', '#battery-volts', '#battery-capacity']) $(id).addEventListener('input', renderResult);
  for (const id of ['#separate-motor', '#use-battery']) $(id).addEventListener('change', renderResult);
  $('#copy-link').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Link hitungan tersalin.'); }
    catch (_) { toast('Salin otomatis gagal. Salin alamat dari address bar.'); }
  });

  // Isi awal: ?kit=<id paket> dari katalog, atau ?c=<komponen> dari link yang dibagikan.
  applySource();
  const kit = kits.find((item) => item.id === params.get('kit'));
  if (kit) loadKit(kit);
  else { rows = core.decodeRows(params.get('c')); render(); }
})();
