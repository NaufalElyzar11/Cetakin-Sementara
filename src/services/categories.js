'use strict';

// Nama kategori robotika yang baku. Nama lama atau beda huruf besar/kecil disatukan di sini saat
// katalog dibaca dan disimpan, jadi data lama di database tidak perlu diubah satu per satu.
const CATEGORIES = [
  'Microcontroller', 'Sensor', 'Motor & Servo', 'Driver Motor', 'Modul Audio', 'Display', 'LED',
  'Power Supply', 'Baterai & Holder', 'Saklar & Push Button', 'Kabel Jumper', 'Konektor', 'PCB',
  'Komponen Mekanik', 'Isolasi Kabel', 'Perlengkapan Solder'
];
const ALIASES = {
  aktuator: 'Motor & Servo',
  motor: 'Motor & Servo',
  servo: 'Motor & Servo',
  baterai: 'Baterai & Holder',
  'holder baterai': 'Baterai & Holder',
  'push button': 'Saklar & Push Button',
  saklar: 'Saklar & Push Button'
};

const keyOf = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const lookup = new Map([...CATEGORIES.map((name) => [keyOf(name), name]), ...Object.entries(ALIASES)]);

// Kategori yang tidak dikenal dibiarkan apa adanya agar admin tetap bisa membuat kategori baru.
function canonicalCategory(value) {
  return lookup.get(keyOf(value)) || String(value ?? '').replace(/\s+/g, ' ').trim();
}

module.exports = { CATEGORIES, canonicalCategory };
