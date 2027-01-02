'use strict';

const ROBOTIKA_PRESETS = require('../../data/robotika-audited-presets.json');

const CLICKER_PRESETS = {
  // Preset ter-audit dari slicer Anycubic Kobra X 0.4 (0.20mm, base Cafe/Compact + keycap 2-warna) & harga Opsi A
  1: { petgPerUnitGrams: 8.84, supportBatchGrams: 0, printHoursBatch: 0.57, activeHoursBatch: 0.06, sellingPriceUnit: 16000 },
  2: { petgPerUnitGrams: 16.56, supportBatchGrams: 0, printHoursBatch: 0.90, activeHoursBatch: 0.07, sellingPriceUnit: 20000 },
  3: { petgPerUnitGrams: 23.45, supportBatchGrams: 0, printHoursBatch: 1.23, activeHoursBatch: 0.08, sellingPriceUnit: 25000 },
  4: { petgPerUnitGrams: 29.36, supportBatchGrams: 0, printHoursBatch: 1.56, activeHoursBatch: 0.09, sellingPriceUnit: 30000 },
  5: { petgPerUnitGrams: 36.33, supportBatchGrams: 0, printHoursBatch: 1.90, activeHoursBatch: 0.10, sellingPriceUnit: 36000 },
  6: { petgPerUnitGrams: 42.35, supportBatchGrams: 0, printHoursBatch: 2.23, activeHoursBatch: 0.11, sellingPriceUnit: 42000 },
  7: { petgPerUnitGrams: 48.93, supportBatchGrams: 0, printHoursBatch: 2.55, activeHoursBatch: 0.12, sellingPriceUnit: 47000 }
};

const CHARM_PRESETS = {
  // Preset Charm Mini Seri Cafe ter-audit dari slicer Kobra X 0.4 (PLA 0.20mm multicolor) & margin target 40%
  'charm-cokelat': { name: 'Blok Cokelat Kaget', grams: 6.69, printHours: 0.32, activeHours: 0.05, sellingPriceUnit: 6000 },
  'charm-cookie': { name: 'Choco-Chip Cookie', grams: 7.23, printHours: 0.38, activeHours: 0.05, sellingPriceUnit: 6000 },
  'charm-beruang': { name: 'Beruang Mini', grams: 8.49, printHours: 0.42, activeHours: 0.05, sellingPriceUnit: 7000 },
  'charm-toast': { name: 'Roti Toast', grams: 10.60, printHours: 0.52, activeHours: 0.05, sellingPriceUnit: 8000 }
};

const DEFAULT_SETTINGS = {
  // Parameter HPP 3D Print & Clicker (dari Pengaturan Excel Keuangan_dan_HPP_3D_Print.xlsm)
  petgPerKg: 150000,
  electricityPerKwh: 1600,
  printerPowerWatts: 150,
  printerCost: 6300000,
  printerLifespanHours: 5000,
  maintenancePerHour: 1000,
  laborRatePerHour: 10000,
  failureMarginRate: 0.10,
  targetNetMargin: 0.30,
  platformFeeRate: 0,
  priceRounding: 1000,
  packagingPerUnit: 700,
  blueSwitchPerPcs: 1500,
  keychainRingPerPcs: 1700,
  charmRingPerPcs: 500,
  cordRollPrice: 16700,
  cordRollLengthCm: 400,
  cordUsedPerClickerCm: 55,
  clickerPrices: { 1: 16000, 2: 20000, 3: 25000, 4: 30000, 5: 36000, 6: 42000, 7: 47000 },
  charmPrices: { 'charm-cokelat': 6000, 'charm-cookie': 6000, 'charm-beruang': 7000, 'charm-toast': 8000 },

  // Parameter Khusus Jasa Print (dari tab Jasa Print)
  jasaTargetMargin: 0.20,
  jasaMinOrder: 10000,
  layerRates: {
    '0.30': { compareRate: 400, serviceRate: 350 },
    '0.28': { compareRate: 500, serviceRate: 450 },
    '0.20': { compareRate: 700, serviceRate: 600 },
    '0.16': { compareRate: 900, serviceRate: 800 },
    '0.12': { compareRate: 1000, serviceRate: 900 },
    '0.10': { compareRate: 1200, serviceRate: 1100 }
  },

  // Pengaturan Pembukuan 3D Print (sesuai Pengaturan & Ringkasan spreadsheet)
  bookStartDate: '2026-09-28',
  driveFolderUrl: '',
  minCashReserve3D: 1000000,
  openingBalances3D: {
    'Bank usaha': 2500,
    'Kas tunai': 0
  },
  openingAdvances3D: [
    { code: 'TL-MESIN', owner: 'Teman', amount: 6383500, note: 'Konfirmasi pengguna: 28 Sep 2026' },
    { code: 'TL-MODAL', owner: 'Saya', amount: 1000000, note: 'Konfirmasi pengguna: 28 Sep 2026' }
  ],
  allocationRates3D: {
    'Cicilan mesin': 0.40,
    'Cicilan modal': 0.10,
    'Stok tambahan': 0.20,
    'Cadangan usaha': 0.10,
    'Laba Saya': 0.10,
    'Laba Partner 3D': 0.10
  },

  // Pengaturan Pembukuan Robotika
  minCashReserveRobo: 200000,
  openingBalancesRobo: {
    'Bank usaha': 0,
    'Kas tunai': 0
  },
  totalBusinessCostRobo: 646853, // Rak Rako + Multimeter ZOYI + Branding SG90 + Nota/Stempel
  openingAdvancesRobo: [
    { code: 'TL-ROBO-PENGADAAN', owner: 'Partner Robotika', amount: 4913449, note: 'Pengadaan barang O01–O25 (audited 19 Okt 2026)' },
    { code: 'TL-ROBO-OPERASIONAL', owner: 'Partner Robotika', amount: 100000, note: 'Estimasi nota dan stempel toko' }
  ],
  allocationRatesRobo: {
    'Pengembalian modal / cicilan': 0.10,
    'Stok tambahan': 0.20,
    'Cadangan usaha': 0.10,
    'Laba Saya': 0.30,
    'Laba Partner Robotika': 0.30
  },

  // Nama Partner (bisa diubah oleh Super Owner)
  ownerName: 'Naufal (Saya)',
  partner3DName: 'Partner 3D Print',
  partnerRoboName: 'Partner Robotika',
  qrisMdrRate: 0.007 // 0.7% default MDR QRIS jika ingin simulasi potongan
};

module.exports = { CLICKER_PRESETS, CHARM_PRESETS, ROBOTIKA_PRESETS, DEFAULT_SETTINGS };
