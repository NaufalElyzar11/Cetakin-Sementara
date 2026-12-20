'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const power = require('../power-core.js');
const kits = require('../kits.js');
const guides = require('../guide-index.js');
const seed = require('../data/catalog-seed.json');

test('every component links to an existing guide and has sane currents', () => {
  const guideIds = new Set(guides.guides.map((guide) => guide.id));
  for (const item of power.COMPONENTS) {
    assert.ok(guideIds.has(item.guide), `${item.id} -> ${item.guide}`);
    assert.ok(item.typ >= 0 && item.peak >= item.typ, item.id);
    assert.ok(['logic', 'motor'].includes(item.rail), item.id);
    assert.ok(['datasheet', 'perkiraan'].includes(item.basis), item.id);
  }
});

test('every kit item is mapped (or explicitly ignored) and exists in the catalog seed', () => {
  const seedIds = new Set(seed.map((item) => item.id));
  for (const kit of kits) {
    const { rows, unknown } = power.rowsFromKit(kit);
    assert.deepEqual(unknown, [], `${kit.id} has unmapped products`);
    assert.ok(rows.length > 0, kit.id);
  }
  for (const [productId, componentId] of Object.entries(power.PRODUCT_MAP)) {
    assert.ok(seedIds.has(productId), productId);
    if (componentId) assert.ok(power.byId(componentId), componentId);
  }
});

test('totals per rail follow quantity and user-edited currents', () => {
  const result = power.calculate({
    rows: [{ id: 'arduino-uno', qty: 1 }, { id: 'hc-sr04', qty: 2, typ: 20 }, { id: 'sg90', qty: 2 }],
    logicCapacity: 500,
  });
  assert.equal(result.logic.typ, 50 + 2 * 20);
  assert.equal(result.logic.peak, 50 + 2 * 20); // peak raised to the edited typical value
  assert.equal(result.motor.typ, 300);
  assert.equal(result.motor.peak, 1400);
  assert.equal(result.sharedPeak, result.logic.peak);
  assert.equal(result.logicStatus.level, 'ok');
});

test('a shared supply adds motor peaks to the 5 V source and warns', () => {
  const rows = [{ id: 'arduino-uno', qty: 1 }, { id: 'sg90', qty: 1 }];
  const shared = power.calculate({ rows, logicCapacity: 500, separateMotorSupply: false });
  assert.equal(shared.sharedPeak, 750);
  assert.equal(shared.logicStatus.level, 'short');
  assert.ok(shared.warnings.some((warning) => warning.id === 'shared-motor'));
  const separate = power.calculate({ rows, logicCapacity: 500, separateMotorSupply: true });
  assert.ok(separate.warnings.some((warning) => warning.id === 'common-ground'));
});

test('supply status keeps a 25% margin above the peak', () => {
  assert.deepEqual(power.supplyStatus(400, 500), { level: 'ok', need: 500 });
  assert.deepEqual(power.supplyStatus(450, 500), { level: 'tight', need: 563 });
  assert.deepEqual(power.supplyStatus(600, 500), { level: 'short', need: 750 });
  assert.equal(power.supplyStatus(0, 500).level, 'none');
  assert.equal(power.supplyStatus(100, 0).level, 'unknown');
});

test('battery estimate converts 5 V load through the step-down', () => {
  // 100 mA at 5 V from 7.4 V at 85% ≈ 79.5 mA, plus 200 mA motor directly.
  const estimate = power.batteryHours({ logicTyp: 100, motorTyp: 200, volts: 7.4, capacityMah: 1500 });
  assert.equal(estimate.drawMa, 279.5);
  assert.equal(estimate.hours, 4.3);
  assert.equal(power.batteryHours({ logicTyp: 0, motorTyp: 0, volts: 7.4, capacityMah: 1500 }), null);
  assert.equal(power.batteryHours({ logicTyp: 10, motorTyp: 0, volts: '', capacityMah: 1500 }), null);
});

test('rows survive the share link and invalid input is dropped', () => {
  const encoded = power.encodeRows([{ id: 'sg90', qty: 2 }, { id: 'hc-sr04', qty: 1 }, { id: 'tidak-ada', qty: 1 }, { id: 'sg90', qty: 1 }]);
  assert.equal(encoded, 'sg90:3,hc-sr04:1');
  assert.deepEqual(power.decodeRows(encoded), [{ id: 'sg90', qty: 3 }, { id: 'hc-sr04', qty: 1 }]);
  assert.deepEqual(power.decodeRows('sg90:-1,hc-sr04:999,<script>:1'), [{ id: 'hc-sr04', qty: power.MAX_QTY }]);
  assert.deepEqual(power.decodeRows(null), []);
});

test('component-specific warnings appear only when relevant', () => {
  const ids = (rows) => power.calculate({ rows, logicCapacity: 2000 }).warnings.map((warning) => warning.id);
  assert.ok(ids([{ id: 'motor-dc-gearbox', qty: 2 }]).includes('motor-driver'));
  assert.ok(!ids([{ id: 'motor-dc-gearbox', qty: 2 }, { id: 'l298n', qty: 1 }]).includes('motor-driver'));
  assert.ok(ids([{ id: 'esp32', qty: 1 }, { id: 'hc-sr04', qty: 1 }]).includes('esp32-level'));
  assert.ok(!ids([{ id: 'esp32', qty: 1 }, { id: 'dht22', qty: 1 }]).includes('esp32-level'));
});

test('the WhatsApp summary lists parts and the chosen supply', () => {
  const result = power.calculate({ rows: [{ id: 'arduino-uno', qty: 1 }, { id: 'sg90', qty: 2 }], logicCapacity: 2000, battery: { volts: 7.4, capacityMah: 1500 } });
  const message = power.summaryMessage(result, { sourceLabel: 'Step-down LM2596', logicCapacity: 2000, separateMotorSupply: true });
  assert.match(message, /- 2× Servo SG90/);
  assert.match(message, /Sumber 5 V: Step-down LM2596 \(2000 mA\)/);
  assert.match(message, /catu terpisah/);
  assert.match(message, /Perkiraan baterai: ±\d/);
});

test('loadBreakdown sorts heaviest peak consumers first with percentage shares', () => {
  const result = power.calculate({ rows: [{ id: 'arduino-uno', qty: 1 }, { id: 'sg90', qty: 2 }, { id: 'hc-sr04', qty: 1 }], logicCapacity: 2000 });
  const breakdown = power.loadBreakdown(result.items);
  assert.equal(breakdown[0].id, 'sg90');
  assert.equal(breakdown[0].peakTotal, 1400);
  assert.ok(breakdown[0].share > breakdown[1].share);
  assert.equal(power.loadBreakdown([]).length, 0);
});

test('recommendFix suggests separating motor supply first, then upgrading 5 V source', () => {
  const shared = power.calculate({ rows: [{ id: 'arduino-uno', qty: 1 }, { id: 'sg90', qty: 1 }], logicCapacity: 500, separateMotorSupply: false });
  assert.equal(power.recommendFix(shared, { separateMotorSupply: false }).type, 'separate-motor');

  const tight = power.calculate({ rows: [{ id: 'esp32', qty: 2 }], logicCapacity: 500, separateMotorSupply: true });
  const fix = power.recommendFix(tight, { separateMotorSupply: true });
  assert.equal(fix.type, 'switch-source');
  assert.equal(fix.sourceId, 'lm2596');

  const ok = power.calculate({ rows: [{ id: 'arduino-uno', qty: 1 }], logicCapacity: 500, separateMotorSupply: true });
  assert.equal(power.recommendFix(ok, { separateMotorSupply: true }), null);
  assert.ok(Array.isArray(power.BATTERY_PRESETS) && power.BATTERY_PRESETS.length >= 4);
});
