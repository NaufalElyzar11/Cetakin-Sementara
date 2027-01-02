'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../clicker-core.js');
const { DESIGNS } = require('../clicker-gallery.js');

test('every gallery design passes the Clicker Lab rules unchanged', () => {
  assert.ok(DESIGNS.length >= 4);
  const ids = new Set();
  for (const item of DESIGNS) {
    assert.ok(item.id && !ids.has(item.id), `unique id ${item.id}`);
    ids.add(item.id);
    assert.ok(item.title && item.note, `${item.id} has text`);
    const design = C.normalize({ ...item.design, quantity: 1, note: '' });
    assert.deepEqual(C.validate(design), [], `${item.id} is orderable`);
    // normalize must not silently swap the shape, mode, colours or keys the gallery promises.
    for (const field of ['shape', 'mode', 'base', 'font']) assert.equal(design[field], item.design[field], `${item.id}.${field}`);
    assert.deepEqual(design.keys, item.design.keys, `${item.id} keys`);
    assert.deepEqual(design.charms, item.design.charms || [], `${item.id} charms`);
  }
  const withCharms = DESIGNS.filter((item) => (item.design.charms || []).length > 0);
  const withoutCharms = DESIGNS.filter((item) => !(item.design.charms || []).length);
  assert.ok(withCharms.length >= 2, 'gallery showcases Cafe charm examples');
  assert.ok(withoutCharms.length > withCharms.length, 'most gallery examples stay without charms');
});

test('gallery links round-trip through the design link format', () => {
  for (const item of DESIGNS) {
    const design = C.normalize({ ...item.design, quantity: 1, note: '' });
    assert.deepEqual(C.decode(C.encode(design)), design);
  }
});
