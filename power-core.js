// Kalkulator daya robotika: data komponen dan perhitungan murni (dipakai browser dan tes).
// Angka arus adalah titik awal perencanaan, bukan hasil ukur unit Cetakin. `basis` menjelaskan asalnya:
// 'datasheet' = nilai tipikal/maks. dari datasheet chip atau modul, 'perkiraan' = angka umum modul serupa.
// Pengunjung dapat mengganti setiap angka dengan label/datasheet unitnya.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CetakinPower = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // rail: 'logic' = jalur 5 V untuk board, sensor, dan modul; 'motor' = motor dan servo (sebaiknya catu terpisah).
  // typ = arus saat bekerja normal (mA); peak = arus puncak yang perlu ditanggung sumber (mA).
  const COMPONENTS = [
    { id: 'arduino-uno', name: 'Arduino Uno R3', group: 'Board', rail: 'logic', typ: 50, peak: 50, basis: 'perkiraan', guide: 'arduino-awal', note: 'Board saja, tanpa beban di pin.' },
    { id: 'arduino-nano', name: 'Arduino Nano V3', group: 'Board', rail: 'logic', typ: 25, peak: 25, basis: 'perkiraan', guide: 'arduino-awal', note: 'Board saja, tanpa beban di pin.' },
    { id: 'arduino-mega', name: 'Arduino Mega 2560', group: 'Board', rail: 'logic', typ: 80, peak: 80, basis: 'perkiraan', guide: 'arduino-awal', note: 'Board saja, tanpa beban di pin.' },
    { id: 'esp32', name: 'ESP32-WROOM', group: 'Board', rail: 'logic', typ: 100, peak: 240, basis: 'datasheet', guide: 'esp32-awal', note: 'Puncak saat Wi-Fi mengirim data (datasheet Espressif).' },
    { id: 'hc-sr04', name: 'Sensor jarak HC-SR04', group: 'Sensor', rail: 'logic', typ: 15, peak: 15, basis: 'datasheet', guide: 'hc-sr04' },
    { id: 'dht11', name: 'Sensor suhu DHT11', group: 'Sensor', rail: 'logic', typ: 1, peak: 2.5, basis: 'datasheet', guide: 'dht11' },
    { id: 'dht22', name: 'Sensor suhu DHT22', group: 'Sensor', rail: 'logic', typ: 1, peak: 1.5, basis: 'datasheet', guide: 'dht22' },
    { id: 'sensor-cahaya-ldr', name: 'Sensor cahaya LDR', group: 'Sensor', rail: 'logic', typ: 5, peak: 10, basis: 'perkiraan', guide: 'sensor-cahaya-ldr' },
    { id: 'sensor-halangan-ir', name: 'Sensor halangan IR', group: 'Sensor', rail: 'logic', typ: 20, peak: 45, basis: 'perkiraan', guide: 'sensor-halangan-ir' },
    { id: 'sensor-hujan', name: 'Sensor hujan', group: 'Sensor', rail: 'logic', typ: 10, peak: 15, basis: 'perkiraan', guide: 'sensor-hujan' },
    { id: 'kelembapan-tanah', name: 'Sensor kelembapan tanah kapasitif', group: 'Sensor', rail: 'logic', typ: 5, peak: 5, basis: 'perkiraan', guide: 'kelembapan-tanah' },
    { id: 'sensor-api', name: 'Sensor api (flame)', group: 'Sensor', rail: 'logic', typ: 10, peak: 15, basis: 'perkiraan', guide: 'sensor-api' },
    { id: 'mq-2', name: 'Sensor gas MQ-2', group: 'Sensor', rail: 'logic', typ: 150, peak: 160, basis: 'datasheet', guide: 'mq-2', note: 'Pemanas sensor menyala terus (maks. 800 mW di datasheet).' },
    { id: 'hc-sr501', name: 'Sensor gerak PIR HC-SR501', group: 'Sensor', rail: 'logic', typ: 0.1, peak: 1, basis: 'datasheet', guide: 'hc-sr501' },
    { id: 'bfd-1000', name: 'Sensor garis BFD-1000', group: 'Sensor', rail: 'logic', typ: 50, peak: 100, basis: 'perkiraan', guide: 'bfd-1000', note: 'Belum ada datasheet unit; ukur arus unitmu.' },
    { id: 'oled-i2c', name: 'Layar OLED 0,96" I²C', group: 'Layar & suara', rail: 'logic', typ: 15, peak: 25, basis: 'perkiraan', guide: 'oled-i2c', note: 'Naik bila banyak piksel menyala.' },
    { id: 'dfplayer-mini', name: 'DFPlayer Mini + speaker', group: 'Layar & suara', rail: 'logic', typ: 20, peak: 300, basis: 'perkiraan', guide: 'dfplayer-mini', note: 'Puncak saat suara keras; bisa membuat board restart.' },
    { id: 'l298n', name: 'Driver motor L298N', group: 'Motor & driver', rail: 'logic', typ: 24, peak: 36, basis: 'datasheet', guide: 'l298n', note: 'Arus logika chip. Tegangan motor turun sekitar 2–3 V di driver.' },
    { id: 'sg90', name: 'Servo SG90', group: 'Motor & driver', rail: 'motor', typ: 150, peak: 700, basis: 'perkiraan', guide: 'sg90', note: 'Puncak saat mulai bergerak atau tertahan.' },
    { id: 'mg90s', name: 'Servo MG90S', group: 'Motor & driver', rail: 'motor', typ: 200, peak: 800, basis: 'perkiraan', guide: 'mg90s', note: 'Puncak saat mulai bergerak atau tertahan.' },
    { id: 'motor-dc-gearbox', name: 'Motor DC gearbox', group: 'Motor & driver', rail: 'motor', typ: 200, peak: 1000, basis: 'perkiraan', guide: 'motor-dc-gearbox', note: 'Puncak = arus stall saat mulai atau macet.' },
  ];
  const byId = new Map(COMPONENTS.map((item) => [item.id, item]));

  // Sumber 5 V. `capacity` adalah angka perencanaan konservatif, bukan rating maksimum chip.
  const SOURCES = [
    { id: 'usb', label: 'USB komputer', shortLabel: 'USB Laptop', capacity: 500, note: 'Batas port USB 2.0.' },
    { id: 'lm2596', label: 'Step-down LM2596', shortLabel: 'LM2596 (2 A)', capacity: 2000, guide: 'lm2596', note: 'Rating chip 3 A; rencanakan lebih rendah karena board bisa panas.' },
    { id: 'xl4005', label: 'Step-down XL4005', shortLabel: 'XL4005 (3 A)', capacity: 3000, guide: 'xl4005', note: 'Rating chip 5 A; rencanakan lebih rendah karena board bisa panas.' },
    { id: 'custom', label: 'Adaptor/sumber lain', shortLabel: 'Adaptor lain', capacity: 1000, note: 'Isi sesuai label sumbermu.' },
  ];

  // Preset baterai umum agar pengguna tidak perlu menebak angka tegangan dan mAh.
  const BATTERY_PRESETS = [
    { id: '18650-1500', label: '2× 18650 standar', detail: '7,4 V · 1500 mAh', volts: 7.4, capacityMah: 1500 },
    { id: '18650-2500', label: '2× 18650 besar', detail: '7,4 V · 2500 mAh', volts: 7.4, capacityMah: 2500 },
    { id: 'powerbank-5k', label: 'Powerbank 5 V', detail: '5 V · 5000 mAh', volts: 5, capacityMah: 5000 },
    { id: 'kotak-9v', label: 'Baterai 9 V kotak', detail: '9 V · 400 mAh', volts: 9, capacityMah: 400 },
  ];

  // Kode produk katalog → komponen kalkulator. `null` = tidak menarik arus (kabel, holder, saklar, baterai).
  const PRODUCT_MAP = {
    '01-018': 'arduino-uno', '01-012': 'arduino-nano', '01-013': 'arduino-mega', '01-009': 'esp32',
    '01-044': 'hc-sr04', '01-021': 'dht11', '01-042': 'dht22', '01-022': 'sensor-cahaya-ldr',
    '01-003': 'sensor-halangan-ir', '01-002': 'sensor-hujan', '01-015': 'kelembapan-tanah', '01-033': 'hc-sr501',
    '01-032': 'mq-2', '01-016': 'bfd-1000', '01-008': 'oled-i2c', '01-034': 'sg90',
    '01-036': 'l298n', '01-037': 'l298n', '01-039': 'motor-dc-gearbox', '01-040': 'motor-dc-gearbox',
    '01-019': null, '01-046': null, '01-017': null, '01-053': null, '01-054': null, '01-055': null,
  };

  const MARGIN = 1.25; // sisakan 25% di atas arus puncak
  const USABLE_BATTERY = 0.8; // baterai jarang dipakai sampai benar-benar habis
  const CONVERTER_EFFICIENCY = 0.85;
  const LOGIC_VOLTS = 5;
  const MAX_QTY = 20;
  // Modul yang keluarannya ikut 5 V bila diberi catu 5 V.
  const FIVE_VOLT_OUTPUT = ['hc-sr04', 'sensor-halangan-ir', 'sensor-hujan', 'sensor-cahaya-ldr', 'sensor-api', 'mq-2', 'bfd-1000'];

  const num = (value, fallback = 0) => {
    if (value === undefined || value === null || String(value).trim() === '') return fallback;
    const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

  // Baris pilihan: [{ id, qty, typ?, peak? }]. Angka typ/peak yang diubah pengunjung menggantikan bawaan.
  function normalizeRows(rows) {
    const merged = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
      const base = byId.get(row?.id);
      if (!base) continue;
      const qty = Math.min(MAX_QTY, Math.floor(num(row.qty, 0)));
      if (qty < 1) continue;
      const typ = num(row.typ, base.typ);
      const peak = Math.max(typ, num(row.peak, base.peak));
      const previous = merged.get(base.id);
      merged.set(base.id, { ...base, typ, peak, qty: previous ? Math.min(MAX_QTY, previous.qty + qty) : qty });
    }
    return [...merged.values()];
  }

  function railTotals(rows, rail) {
    const items = rows.filter((row) => row.rail === rail);
    return {
      count: items.reduce((sum, row) => sum + row.qty, 0),
      typ: round(items.reduce((sum, row) => sum + row.typ * row.qty, 0)),
      peak: round(items.reduce((sum, row) => sum + row.peak * row.qty, 0)),
    };
  }

  function supplyStatus(peak, capacity) {
    const need = Math.ceil(peak * MARGIN);
    if (!peak) return { level: 'none', need: 0 };
    if (!capacity) return { level: 'unknown', need };
    if (capacity >= need) return { level: 'ok', need };
    if (capacity >= peak) return { level: 'tight', need };
    return { level: 'short', need };
  }

  // Lama baterai kasar: beban 5 V lewat step-down, motor/servo langsung dari baterai.
  function batteryHours({ logicTyp, motorTyp, volts, capacityMah }) {
    const v = num(volts); const cap = num(capacityMah);
    if (!v || !cap) return null;
    const logicFromBattery = v > LOGIC_VOLTS ? (logicTyp * LOGIC_VOLTS) / (v * CONVERTER_EFFICIENCY) : logicTyp;
    const draw = logicFromBattery + motorTyp;
    if (!draw) return null;
    return { drawMa: round(draw), hours: round((cap * USABLE_BATTERY) / draw, 1) };
  }

  function calculate({ rows, logicCapacity, separateMotorSupply = true, battery = null } = {}) {
    const items = normalizeRows(rows);
    const logic = railTotals(items, 'logic');
    const motor = railTotals(items, 'motor');
    // Tanpa catu terpisah, motor/servo ikut menarik arus dari sumber 5 V yang sama.
    const sharedPeak = separateMotorSupply ? logic.peak : round(logic.peak + motor.peak);
    const logicStatus = supplyStatus(sharedPeak, num(logicCapacity));
    const warnings = [];
    const has = (id) => items.some((row) => row.id === id);
    if (motor.count && !separateMotorSupply) warnings.push({ id: 'shared-motor', text: 'Motor/servo memakai sumber yang sama dengan board. Lonjakan arus motor bisa membuat board restart; beri catu terpisah dan satukan ground.' });
    if (motor.count && separateMotorSupply) warnings.push({ id: 'common-ground', text: 'Satukan ground catu motor/servo dengan ground board, atau sinyal kontrol tidak punya acuan.' });
    if (has('motor-dc-gearbox') && !has('l298n')) warnings.push({ id: 'motor-driver', text: 'Motor DC perlu driver (mis. L298N). Jangan sambungkan motor langsung ke pin board.' });
    if (has('l298n')) warnings.push({ id: 'l298n-drop', text: 'L298N menurunkan tegangan motor sekitar 2–3 V, dan datasheet membatasi arus 2 A per kanal. Pilih catu motor yang tegangannya cukup setelah turun.' });
    if (has('esp32') && FIVE_VOLT_OUTPUT.some(has)) warnings.push({ id: 'esp32-level', text: 'GPIO ESP32 bekerja di 3,3 V. Sensor yang diberi 5 V (mis. Echo HC-SR04) perlu penurun level sebelum masuk ke pin.' });
    if (has('mq-2')) warnings.push({ id: 'mq2-heater', text: 'Pemanas MQ-2 menarik arus terus-menerus dan membuat baterai cepat habis.' });
    if (has('dfplayer-mini')) warnings.push({ id: 'dfplayer-peak', text: 'Lonjakan arus DFPlayer saat volume tinggi bisa membuat board restart; beri kapasitor di catu modul.' });
    // Baterai memberi daya semuanya: jalur 5 V lewat step-down, motor langsung dari baterai bila catunya terpisah.
    const viaConverter = separateMotorSupply ? logic.typ : round(logic.typ + motor.typ);
    const direct = separateMotorSupply ? motor.typ : 0;
    const batteryResult = battery ? batteryHours({ logicTyp: viaConverter, motorTyp: direct, volts: battery.volts, capacityMah: battery.capacityMah }) : null;
    return { items, logic, motor, sharedPeak, logicStatus, warnings, battery: batteryResult, estimated: items.some((row) => row.basis === 'perkiraan') };
  }

  // Kit dari kits.js → baris kalkulator. Komponen yang tidak dikenal dilaporkan, bukan ditebak.
  function rowsFromKit(kit) {
    const rows = []; const unknown = [];
    for (const item of kit?.items || []) {
      if (!(item.id in PRODUCT_MAP)) { unknown.push(item.id); continue; }
      const id = PRODUCT_MAP[item.id];
      if (id) rows.push({ id, qty: item.qty });
    }
    return { rows: normalizeRows(rows).map(({ id, qty }) => ({ id, qty })), unknown };
  }

  // Pilihan disimpan di URL: ?c=hc-sr04:1,sg90:2
  function encodeRows(rows) {
    return normalizeRows(rows).map(({ id, qty }) => `${id}:${qty}`).join(',');
  }
  function decodeRows(text) {
    return normalizeRows(String(text || '').slice(0, 600).split(',').map((part) => {
      const [id, qty] = part.split(':');
      return { id, qty: qty ?? 1 };
    })).map(({ id, qty }) => ({ id, qty }));
  }

  // Porsi beban per komponen untuk visualisasi batang beban terbesar.
  function loadBreakdown(items) {
    const list = (Array.isArray(items) ? items : []).map((row) => ({
      id: row.id,
      name: row.name,
      qty: row.qty,
      rail: row.rail,
      typTotal: round(row.typ * row.qty),
      peakTotal: round(row.peak * row.qty),
    }));
    const totalPeak = list.reduce((sum, item) => sum + item.peakTotal, 0);
    return list
      .map((item) => ({ ...item, share: totalPeak > 0 ? Math.round((item.peakTotal / totalPeak) * 100) : 0 }))
      .sort((a, b) => b.peakTotal - a.peakTotal || b.typTotal - a.typTotal);
  }

  // Saran tindakan cepat satu klik ketika sumber daya mepet/kurang atau motor tercampur di jalur 5 V.
  function recommendFix(result, { separateMotorSupply = true } = {}) {
    if (!result || !result.items || !result.items.length) return null;
    if (result.motor.count && !separateMotorSupply) {
      return { type: 'separate-motor', label: 'Pisahkan catu motor (disarankan)' };
    }
    const level = result.logicStatus?.level;
    if (level === 'tight' || level === 'short') {
      const need = result.logicStatus.need;
      const upgrade = SOURCES.find((s) => s.id !== 'custom' && s.capacity >= need);
      if (upgrade) {
        return { type: 'switch-source', sourceId: upgrade.id, label: `Ganti ke ${upgrade.label} (${upgrade.capacity} mA)` };
      }
      return { type: 'custom-source', capacity: Math.ceil(need / 500) * 500, label: `Naikkan kapasitas ke ${Math.ceil(need / 500) * 500} mA` };
    }
    return null;
  }

  function summaryMessage(result, { sourceLabel, logicCapacity, separateMotorSupply }) {
    const lines = ['Halo Kak, saya ingin konsultasi kebutuhan daya rangkaian robotika.', '', 'Komponen:'];
    for (const row of result.items) lines.push(`- ${row.qty}× ${row.name}`);
    lines.push('', `Jalur 5 V: ±${result.logic.typ} mA (puncak ±${result.sharedPeak} mA)`);
    if (result.motor.count) lines.push(`Motor/servo: ±${result.motor.typ} mA (puncak ±${result.motor.peak} mA), ${separateMotorSupply ? 'catu terpisah' : 'satu sumber dengan board'}`);
    lines.push(`Sumber 5 V: ${sourceLabel} (${num(logicCapacity)} mA)`);
    if (result.battery) lines.push(`Perkiraan baterai: ±${result.battery.hours} jam`);
    lines.push('', 'Mohon saran catu daya dan modul yang cocok. Terima kasih.');
    return lines.join('\n');
  }

  return { COMPONENTS, SOURCES, BATTERY_PRESETS, PRODUCT_MAP, MARGIN, MAX_QTY, byId: (id) => byId.get(id) || null, normalizeRows, calculate, supplyStatus, batteryHours, loadBreakdown, recommendFix, rowsFromKit, encodeRows, decodeRows, summaryMessage };
});
