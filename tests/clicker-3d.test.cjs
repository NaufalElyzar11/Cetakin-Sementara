'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../clicker-core.js');
const T = require('../clicker-3d.js');
const { DESIGNS } = require('../clicker-gallery.js');

const ASSET_DIR = path.join(__dirname, '..', 'assets', 'clicker', '3d');
const packCache = new Map();

async function loadLocalPack(name) {
  if (!packCache.has(name)) {
    const filePath = path.join(ASSET_DIR, `${name}.c3d`);
    assert.ok(fs.existsSync(filePath), `File paket 3D tidak ditemukan: ${filePath}`);
    packCache.set(name, await T.decodeC3D(fs.readFileSync(filePath)));
  }
  return packCache.get(name);
}

async function loadPacksFor(state) {
  const uniqueCharms = [...new Set(state.charms || [])];
  const [keycap, base, ...charmPacks] = await Promise.all([
    loadLocalPack('keycap'),
    loadLocalPack(T.packKey(state)),
    ...uniqueCharms.map((id) => loadLocalPack(id)),
  ]);
  const charms = Object.fromEntries(uniqueCharms.map((id, i) => [id, charmPacks[i]]));
  return { keycap, base, charms };
}

function regionArea(d) {
  return T.group(T.parsePath(d)).reduce((sum, polygon) => sum + Math.abs(T.area(polygon.outer)) - polygon.holes.reduce((h, ring) => h + Math.abs(T.area(ring)), 0), 0);
}
function triangleArea(tris) {
  let sum = 0, negative = 0;
  for (let i = 0; i < tris.length; i += 6) {
    const s = ((tris[i + 2] - tris[i]) * (tris[i + 5] - tris[i + 1]) - (tris[i + 3] - tris[i + 1]) * (tris[i + 4] - tris[i])) / 2;
    sum += Math.abs(s);
    if (s < -1e-9) negative++;
  }
  return { sum, negative };
}

test('semua kontur huruf dan simbol ditriangulasi tanpa celah atau tumpang tindih', () => {
  const shapes = [];
  for (const [font, glyphs] of Object.entries(C.assets.glyphs)) for (const [char, glyph] of Object.entries(glyphs)) shapes.push([`${font}/${char}`, glyph.path]);
  for (const [key, emoji] of Object.entries(C.assets.emojis)) shapes.push([key, emoji.outline]);
  for (const [name, d] of shapes) {
    const want = regionArea(d);
    const got = triangleArea(T.triangulate(d).tris);
    assert.equal(got.negative, 0, `${name}: ada segitiga terbalik`);
    assert.ok(Math.abs(got.sum - want) / want < 1e-3, `${name}: luas ${got.sum} != ${want}`);
  }
});

test('semua 38 paket .c3d CAD (termasuk 4 charm Seri Cafe) valid, dapat didekode, dan ukurannya ringan', async () => {
  const files = fs.readdirSync(ASSET_DIR).filter((name) => name.endsWith('.c3d'));
  assert.equal(files.length, 38);
  let totalBytes = 0;
  const keycap = await loadLocalPack('keycap');
  assert.equal(keycap.parts.length, 1);
  assert.ok(keycap.parts[0].tris > 500);

  for (const [shape, base] of Object.entries(C.assets.bases)) {
    const single = await loadLocalPack(`${shape}-single`);
    assert.equal(single.parts.length, 1, `${shape}-single`);
    for (const mode of C.availableModes(shape, 2)) {
      const pack = await loadLocalPack(`${shape}-${mode}`);
      assert.equal(pack.parts.length, 3, `${shape}-${mode}`);
      for (const part of pack.parts) assert.ok(part.tris > 200, `${shape}-${mode}`);
    }
  }
  for (const [charmId, charmMeta] of Object.entries(C.assets.charms)) {
    const pack = await loadLocalPack(charmId);
    assert.equal(pack.parts.length, charmMeta.meshColors.length, charmId);
    for (const part of pack.parts) assert.ok(part.tris > 100, charmId);
  }
  for (const file of files) totalBytes += fs.statSync(path.join(ASSET_DIR, file)).size;
  assert.ok(totalBytes < 1_500_000, `Total ukuran .c3d terlalu besar: ${totalBytes} byte`);
});

test('model 3D CAD dibangun untuk semua contoh galeri (dengan dan tanpa charm) dengan tinggi asli', async () => {
  for (const item of DESIGNS) {
    const state = C.normalize(item.design);
    const packs = await loadPacksFor(state);
    const model = T.build(state, C, packs);
    const triangles = model.positions.length / 9;
    assert.ok(Number.isInteger(triangles) && triangles > 2000, item.id);
    assert.equal(model.colors.length, triangles * 3, item.id);
    assert.ok(!model.positions.some(Number.isNaN), item.id);
    assert.equal(model.keys.length, state.keys.length, item.id);
    const maxWidth = state.charms.length ? 110 : 60;
    assert.ok(model.size[0] > 24 && model.size[0] < maxWidth, `${item.id}: lebar ${model.size[0]}`);
    // Tinggi base 18 mm + keycap & relief sampai Z=25,685 mm + busur bawah ring gantungan di bawah Z=0.
    assert.ok(model.size[2] > 25 && model.size[2] < 36, `${item.id}: tinggi ${model.size[2]}`);
    for (let i = 1; i < model.keys.length; i++) assert.ok(model.keys[i][1] < model.keys[i - 1][1], item.id);
  }
});

test('semua bentuk base dan mode (1, 2, 4, 7 tombol) terakit tanpa error', async () => {
  for (const shape of Object.keys(C.assets.bases)) {
    for (const count of [1, 2, 4, 7]) {
      for (const mode of C.availableModes(shape, count)) {
        const keys = Array.from({ length: count }, (_, i) => ({ type: 'letter', value: 'ABCDEFG'[i], cap: 'white', ink: 'black' }));
        const state = C.normalize({ shape, mode, base: 'blue', font: 'nunito', keys });
        const model = T.build(state, C, await loadPacksFor(state));
        assert.equal(model.keys.length, count, `${shape}/${mode}/${count}`);
        assert.ok(model.positions.length / 9 > 2000, `${shape}/${mode}/${count}`);
        assert.ok(!model.positions.some(Number.isNaN), `${shape}/${mode}/${count}`);
      }
    }
  }
});

test('warna base, keycap, dan huruf/simbol mengikuti pilihan pada desain', async () => {
  const state = C.normalize({
    shape: 'hex',
    mode: 'compact',
    base: 'red',
    keys: [
      { type: 'letter', value: 'A', cap: 'purple', ink: 'white' },
      { type: 'emoji', value: 'symbol-love', cap: 'white', ink: 'black' },
    ],
  });
  const model = T.build(state, C, await loadPacksFor(state));
  const colors = new Set();
  for (let i = 0; i < model.colors.length; i += 3) {
    colors.add(`#${[...model.colors.slice(i, i + 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`.toUpperCase());
  }
  for (const name of ['red', 'purple', 'white', 'black']) assert.ok(colors.has(C.COLORS[name].hex.toUpperCase()), name);
});
