// Paket kit robotika. Isi `items` dengan kode produk dari katalog (kolom id) dan jumlahnya.
// Harga dan stok paket dihitung otomatis dari katalog terbaru. Hapus paket dengan menghapus objeknya.
(function (root, kits) {
  if (typeof module === 'object' && module.exports) module.exports = kits;
  else root.CetakinKits = kits;
})(typeof globalThis !== 'undefined' ? globalThis : this, [
  {
    id: 'kit-sensor-dasar',
    name: 'Kit Belajar Sensor Arduino',
    level: 'Pemula',
    summary: 'Arduino Uno dan enam sensor dasar untuk praktikum: jarak, suhu, cahaya, halangan, gerak, dan hujan.',
    guides: ['arduino-awal', 'hc-sr04', 'dht11', 'sensor-cahaya-ldr', 'sensor-halangan-ir', 'hc-sr501', 'sensor-hujan'],
    items: [
      { id: '01-018', qty: 1, label: 'Arduino Uno R3 (CH340)' },
      { id: '01-044', qty: 1, label: 'Sensor jarak HC-SR04' },
      { id: '01-021', qty: 1, label: 'Sensor suhu DHT11' },
      { id: '01-022', qty: 1, label: 'Sensor cahaya LDR' },
      { id: '01-003', qty: 1, label: 'Sensor halangan IR' },
      { id: '01-033', qty: 1, label: 'Sensor gerak PIR HC-SR501' },
      { id: '01-002', qty: 1, label: 'Sensor hujan' },
      { id: '01-054', qty: 20, label: 'Kabel jumper male–female 20 cm' },
    ],
  },
  {
    id: 'kit-penghindar-halangan',
    name: 'Kit Robot Penghindar Halangan',
    level: 'Menengah',
    summary: 'Robot dua roda yang membaca jarak dengan HC-SR04 dan menoleh dengan servo sebelum berbelok.',
    guides: ['arduino-awal', 'hc-sr04', 'sg90', 'l298n', 'motor-dc-gearbox'],
    items: [
      { id: '01-018', qty: 1, label: 'Arduino Uno R3 (CH340)' },
      { id: '01-044', qty: 1, label: 'Sensor jarak HC-SR04' },
      { id: '01-034', qty: 1, label: 'Servo SG90' },
      { id: '01-037', qty: 1, label: 'Driver motor L298N' },
      { id: '01-040', qty: 2, label: 'Motor DC gearbox + roda' },
      { id: '01-019', qty: 1, label: 'Holder baterai 2×18650' },
      { id: '01-046', qty: 2, label: 'Baterai 18650' },
      { id: '01-017', qty: 1, label: 'Saklar on/off' },
      { id: '01-054', qty: 10, label: 'Kabel jumper male–female 20 cm' },
      { id: '01-053', qty: 10, label: 'Kabel jumper male–male 20 cm' },
    ],
  },
  {
    id: 'kit-line-follower',
    name: 'Kit Robot Line Follower',
    level: 'Menengah',
    summary: 'Robot pengikut garis dengan sensor lima kanal BFD-1000 dan Arduino Nano yang ringkas.',
    guides: ['arduino-awal', 'bfd-1000', 'l298n', 'motor-dc-gearbox'],
    items: [
      { id: '01-012', qty: 1, label: 'Arduino Nano V3' },
      { id: '01-016', qty: 1, label: 'Sensor garis BFD-1000' },
      { id: '01-037', qty: 1, label: 'Driver motor L298N' },
      { id: '01-040', qty: 2, label: 'Motor DC gearbox + roda' },
      { id: '01-019', qty: 1, label: 'Holder baterai 2×18650' },
      { id: '01-046', qty: 2, label: 'Baterai 18650' },
      { id: '01-017', qty: 1, label: 'Saklar on/off' },
      { id: '01-054', qty: 10, label: 'Kabel jumper male–female 20 cm' },
    ],
  },
  {
    id: 'kit-pemantau-tanaman',
    name: 'Kit Pemantau Tanaman ESP32',
    level: 'Menengah',
    summary: 'Pantau kelembapan tanah, suhu, dan kelembapan udara, lalu tampilkan di layar OLED.',
    guides: ['esp32-awal', 'kelembapan-tanah', 'dht22', 'oled-i2c'],
    items: [
      { id: '01-009', qty: 1, label: 'ESP32 WROOM (USB-C)' },
      { id: '01-015', qty: 1, label: 'Sensor kelembapan tanah kapasitif' },
      { id: '01-042', qty: 1, label: 'Sensor suhu DHT22' },
      { id: '01-008', qty: 1, label: 'Layar OLED 0,96" I2C' },
      { id: '01-055', qty: 10, label: 'Kabel jumper female–female 20 cm' },
    ],
  },
]);
