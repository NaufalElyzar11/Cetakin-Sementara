'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../clicker-core.js');
const T = require('../clicker-3d.js');
const { DESIGNS } = require('../clicker-gallery.js');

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

test('semua kontur base, huruf, dan simbol ditriangulasi tanpa celah atau tumpang tindih', () => {
  const shapes = [['keycap', C.assets.keycap.path]];
  for (const [shape, base] of Object.entries(C.assets.bases)) {
    for (const [mode, profile] of Object.entries(base.profiles)) shapes.push([`${shape}/${mode}/head`, profile.head], [`${shape}/${mode}/path`, profile.path]);
  }
  for (const [font, glyphs] of Object.entries(C.assets.glyphs)) for (const [char, glyph] of Object.entries(glyphs)) shapes.push([`${font}/${char}`, glyph.path]);
  for (const [key, emoji] of Object.entries(C.assets.emojis)) shapes.push([key, emoji.outline]);
  for (const [name, d] of shapes) {
    const want = regionArea(d);
    const got = triangleArea(T.triangulate(d).tris);
    assert.equal(got.negative, 0, `${name}: ada segitiga terbalik`);
    assert.ok(Math.abs(got.sum - want) / want < 1e-3, `${name}: luas ${got.sum} ≠ ${want}`);
  }
});

test('lubang gantungan di base kepala tetap berlubang', () => {
  const profile = C.assets.bases.round.profiles.solid;
  const [polygon] = T.group(T.parsePath(profile.head));
  assert.equal(polygon.holes.length, 1);
});

test('model 3D dibangun untuk semua contoh galeri dengan warna per segitiga dan posisi tiap tombol', () => {
  for (const item of DESIGNS) {
    const state = C.normalize(item.design);
    const model = T.build(state, C);
    const triangles = model.positions.length / 9;
    assert.ok(Number.isInteger(triangles) && triangles > 1000, item.id);
    assert.equal(model.colors.length, triangles * 3, item.id);
    assert.ok(!model.positions.some(Number.isNaN), item.id);
    assert.equal(model.keys.length, state.keys.length, item.id);
    assert.ok(model.size[0] > 20 && model.size[0] < 70, `${item.id}: lebar ${model.size[0]}`);
    assert.ok(model.size[2] > 15 && model.size[2] < 30, `${item.id}: tinggi ${model.size[2]}`);
    // Tombol pertama paling dekat gantungan (y paling besar), berurutan ke bawah.
    for (let i = 1; i < model.keys.length; i++) assert.ok(model.keys[i][1] < model.keys[i - 1][1], item.id);
  }
});

test('warna base dan keycap mengikuti pilihan pada desain', () => {
  const state = C.normalize({ shape: 'hex', mode: 'compact', base: 'red', keys: [{ type: 'letter', value: 'A', cap: 'purple', ink: 'white' }, { type: 'letter', value: 'B', cap: 'white', ink: 'black' }] });
  const model = T.build(state, C);
  const colors = new Set();
  for (let i = 0; i < model.colors.length; i += 3) colors.add(`#${[...model.colors.slice(i, i + 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`.toUpperCase());
  for (const name of ['red', 'purple', 'white', 'black']) assert.ok(colors.has(C.COLORS[name].hex.toUpperCase()), name);
});
