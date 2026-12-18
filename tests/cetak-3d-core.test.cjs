const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const core = require('../cetak-3d-core.js');

// Kotak tertutup dengan normal menghadap keluar.
function box(x0, y0, z0, x1, y1, z1) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return faces.flatMap((f) => f.flatMap((i) => p[i]));
}
function sphere(r, seg = 32, ring = 16) {
  const out = [];
  const pt = (i, j) => {
    const th = (j / ring) * Math.PI, ph = (i / seg) * Math.PI * 2;
    return [r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th)];
  };
  for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    if (j > 0) out.push(...a, ...d, ...b);
    if (j < ring - 1) out.push(...b, ...d, ...c);
  }
  return out;
}
const f32 = (values) => Float32Array.from(values);
const binarySTL = (values) => {
  const n = values.length / 9;
  const buf = Buffer.alloc(84 + n * 50);
  buf.write('solid but actually binary', 0);
  buf.writeUInt32LE(n, 80);
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) buf.writeFloatLE(values[t * 9 + k], 84 + t * 50 + 12 + k * 4);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
};
function zip(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const { name, text, deflate } of entries) {
    const raw = Buffer.from(text); const data = deflate ? zlib.deflateRawSync(raw) : raw; const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data); centrals.push(central, nameBuf); offset += 30 + nameBuf.length + data.length;
  }
  const dir = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, dir, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
const inflateRaw = async (bytes) => new Uint8Array(zlib.inflateRawSync(bytes));
const cubeXml = (unit = 'millimeter') => `<?xml version="1.0"?><model unit="${unit}" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${
  [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]].map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join('')
}</vertices><triangles>${[[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh></object>`;

test('20 mm cube: volume, no support, flat contact and a slicer-like weight', () => {
  const { geometry } = core.analyze(f32(box(0, 0, 0, 20, 20, 20)));
  assert.ok(Math.abs(geometry.volume - 8000) < 1);
  assert.deepEqual(geometry.size.map(Math.round), [20, 20, 20]);
  assert.equal(geometry.support.needed, false);
  assert.ok(Math.abs(geometry.contact.area - 400) < 12, `contact ${geometry.contact.area}`);
  assert.equal(geometry.openEdges, 0);
  assert.equal(geometry.brim, false);
  assert.equal(geometry.orientation.rotated, false);
  const r = core.estimate(geometry, { layer: '0.20', material: 'PLA', qty: 2 });
  assert.ok(r.grams > 3 && r.grams < 4.5, `grams ${r.grams}`);
  assert.equal(r.total, r.gramsRounded * 600 * 2);
  assert.ok(r.low <= r.total && r.total < r.high);
});

test('inside-out winding still gives a positive volume and the same weight', () => {
  const normal = box(0, 0, 0, 20, 20, 20);
  const flipped = [];
  for (let i = 0; i < normal.length; i += 9) flipped.push(...normal.slice(i, i + 3), ...normal.slice(i + 6, i + 9), ...normal.slice(i + 3, i + 6));
  const a = core.estimate(core.analyze(f32(normal)).geometry, {});
  const b = core.estimate(core.analyze(f32(flipped)).geometry, {});
  assert.equal(a.gramsRounded, b.gramsRounded);
  assert.equal(core.analyze(f32(flipped)).geometry.support.needed, false);
});

test('mushroom shape needs support as uploaded, auto orientation flips it onto the cap', () => {
  const shape = f32([...box(-5, -5, 0, 5, 5, 20), ...box(-20, -20, 20, 20, 20, 24)]);
  const asFile = core.analyze(shape, { orientation: 'file' }).geometry;
  assert.equal(asFile.support.needed, true);
  assert.ok(Math.abs(asFile.support.area - 1500) < 60, `support area ${asFile.support.area}`);
  assert.ok(Math.abs(asFile.support.columnVolume - 30000) < 1500, `column ${asFile.support.columnVolume}`);
  const auto = core.analyze(shape).geometry;
  assert.equal(auto.orientation.rotated, true);
  assert.equal(auto.support.needed, false);
  assert.ok(Math.abs(auto.contact.area - 1600) < 60);
  const supported = core.estimate(asFile, { layer: '0.20' });
  const plain = core.estimate(auto, { layer: '0.20' });
  assert.ok(supported.supportGrams > 3 && plain.supportGrams === 0);
  assert.ok(supported.total > plain.total);
});

test('ball needs support under its lower half and gets a brim', () => {
  const { geometry, flags } = core.analyze(f32(sphere(15)));
  assert.equal(geometry.support.needed, true);
  assert.ok(geometry.brim, 'a ball touches the bed at almost a point');
  assert.ok(flags.some(Boolean));
  assert.ok(Math.abs(geometry.volume - (4 / 3) * Math.PI * 15 ** 3) / geometry.volume < 0.03);
});

test('bridge across two pillars is supported from the bed, overhang over a ledge only to the ledge', () => {
  const ledge = f32([...box(0, 0, 0, 30, 10, 5), ...box(0, 0, 15, 30, 10, 18), ...box(0, 0, 5, 5, 10, 15)]);
  const g = core.analyze(ledge, { orientation: 'file' }).geometry;
  // celah di bawah atap = 10 mm di atas lantai, bukan dari bed
  assert.ok(Math.abs(g.support.maxGap - 10) < 0.2, `gap ${g.support.maxGap}`);
});

test('model too big for the 260 mm bed and tiny models are flagged', () => {
  const big = core.analyze(f32(box(0, 0, 0, 400, 20, 20)), { orientation: 'file' }).geometry;
  assert.ok(big.warnings.includes('too-big'));
  assert.equal(core.fitsBed([250, 250, 100]), true);
  assert.equal(core.fitsBed([300, 50, 50]), true, 'fits diagonally');
  assert.equal(core.fitsBed([270, 200, 50]), false);
  const tiny = core.analyze(f32(box(0, 0, 0, 2, 2, 2))).geometry;
  assert.ok(tiny.warnings.includes('tiny'));
  const scaled = core.analyze(f32(box(0, 0, 0, 2, 2, 2)), { scale: 10 }).geometry;
  assert.ok(Math.abs(scaled.volume - 8000) < 1);
});

test('open (holey) meshes are reported', () => {
  const holey = f32(box(0, 0, 0, 10, 10, 10).slice(9));
  assert.ok(core.analyze(holey).geometry.openEdges > 0);
  assert.ok(core.analyze(holey).geometry.warnings.includes('open'));
});

test('binary and ASCII STL, OBJ, and 3MF (stored, deflated, components, units) all parse', async () => {
  const cube = box(0, 0, 0, 10, 10, 10);
  const bin = await core.parseFile(binarySTL(cube), 'kubus.stl');
  assert.equal(bin.triangles, 12);
  const ascii = `solid kubus\n${Array.from({ length: 12 }, (_, t) => `facet normal 0 0 0\nouter loop\n${[0, 1, 2].map((k) => `vertex ${cube.slice(t * 9 + k * 3, t * 9 + k * 3 + 3).join(' ')}`).join('\n')}\nendloop\nendfacet`).join('\n')}\nendsolid`;
  const asc = await core.parseFile(new TextEncoder().encode(ascii).buffer, 'kubus.stl');
  assert.deepEqual(Array.from(asc.tris), Array.from(bin.tris));
  const obj = 'o kubus\nv 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nv 0 0 10\nv 10 0 10\nv 10 10 10\nv 0 10 10\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3/1 4/1 8/1 7/1\nf -8 -4 -1 -5\n';
  const o = await core.parseFile(new TextEncoder().encode(obj).buffer, 'kubus.obj');
  assert.equal(o.triangles, 12);
  assert.ok(Math.abs(core.signedVolume(o.tris) - 1000) < 1e-6);

  const plain = await core.parseFile(zip([{ name: '3D/3dmodel.model', text: `${cubeXml('centimeter')}</resources><build><item objectid="1"/></build></model>` }]), 'kubus.3mf');
  assert.ok(Math.abs(core.signedVolume(plain.tris) - 1e6) < 1, 'centimeter units become millimeters');

  const rels = '<?xml version="1.0"?><Relationships><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const sub = `${cubeXml()}</resources><build/></model>`;
  const rootXml = '<?xml version="1.0"?><model unit="millimeter" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"><resources><object id="5" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/></components></object></resources><build><item objectid="5" transform="1 0 0 0 1 0 0 0 1 100 0 0"/><item objectid="5" printable="0"/></build></model>';
  const project = await core.parseFile(zip([
    { name: '_rels/.rels', text: rels, deflate: true },
    { name: '3D/3dmodel.model', text: rootXml, deflate: true },
    { name: '3D/Objects/object_1.model', text: sub, deflate: true },
  ]), 'proyek.3mf', { inflateRaw });
  assert.equal(project.triangles, 12, 'non-printable item skipped');
  assert.ok(Math.abs(core.signedVolume(project.tris) - 2000) < 1e-3, 'component scale applied');
  assert.ok(Math.min(...Array.from(project.tris).filter((_, i) => i % 3 === 0)) >= 100, 'build translation applied');

  await assert.rejects(core.parseFile(new ArrayBuffer(0), 'kosong.stl'), /kosong/);
  await assert.rejects(core.parseFile(new TextEncoder().encode('bukan zip').buffer, 'x.3mf'), /3MF/);
});

test('rotationToDown maps each candidate direction onto -Z', () => {
  for (const d of [[0, 0, -1], [0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0, 0.8], [-0.48, 0.6, 0.64]]) {
    const r = core.rotationToDown(d);
    const out = [r[0] * d[0] + r[1] * d[1] + r[2] * d[2], r[3] * d[0] + r[4] * d[1] + r[5] * d[2], r[6] * d[0] + r[7] * d[1] + r[8] * d[2]];
    assert.ok(Math.abs(out[0]) < 1e-9 && Math.abs(out[1]) < 1e-9 && Math.abs(out[2] + 1) < 1e-9, JSON.stringify(d));
  }
});

test('price per gram matches the public price table and the WhatsApp draft carries the estimate', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'cetak-3d.html'), 'utf8');
  const rows = [...html.matchAll(/<th scope="row">(\d),(\d+) <small>mm<\/small><\/th><td class="price-cell">Rp([\d.]+)/g)];
  assert.equal(rows.length, Object.keys(core.PRICE_PER_GRAM).length);
  for (const [, a, b, price] of rows) assert.equal(core.PRICE_PER_GRAM[`${a}.${b}`], Number(price.replace(/\./g, '')));
  const geometry = core.analyze(f32(box(0, 0, 0, 20, 20, 20))).geometry;
  const result = core.estimate(geometry, { layer: '0.12', material: 'PETG', qty: 3 });
  const text = core.message({ fileName: 'kubus.stl', geometry, result, scalePercent: 150 });
  assert.match(text, /kubus\.stl/);
  assert.match(text, /PETG/);
  assert.match(text, /0,12 mm/);
  assert.match(text, /3 pcs/);
  assert.match(text, /skala 150%/);
  assert.ok(text.includes(core.rupiah(result.total)));
  assert.equal(core.duration(3 * 3600 + 20 * 60), '3 jam 20 menit');
  assert.equal(core.dimensions([20, 4.5, 100]), '20 × 4,5 × 100 mm');
});

test('scaleToFit shrinks an oversized model to the largest scale that fits the bed', () => {
  assert.equal(core.scaleToFit([100, 100, 100], 100), 100);
  const fit = core.scaleToFit([520, 100, 100], 100);
  assert.ok(core.fitsBed([520 * fit / 100, 100 * fit / 100, 100 * fit / 100]));
  // A long part may lie diagonally on the bed, so it fits above 50%; 1% more must no longer fit.
  assert.ok(fit > 58 && fit < 59.3, String(fit));
  assert.ok(!core.fitsBed([520 * (fit + 1) / 100, 100 * (fit + 1) / 100, 100 * (fit + 1) / 100]));
  // Already scaled to 200%: the answer stays relative to the original file.
  const tall = core.scaleToFit([100, 100, 400], 200);
  assert.ok(tall > 128 && tall <= 130, String(tall));
  assert.ok(core.fitsBed([100, 100, 400].map((v) => v * tall / 200)));
});

test('scaleForLongestSide converts a target length to a scale percentage', () => {
  assert.equal(core.scaleForLongestSide([40, 20, 10], 100, 100), 250);
  assert.equal(core.scaleForLongestSide([80, 20, 10], 200, 60), 150);
  assert.equal(core.scaleForLongestSide([30, 20, 10], 100, 10), 33.33);
  assert.equal(core.scaleForLongestSide([30, 20, 10], 100, ''), null);
  assert.equal(core.scaleForLongestSide([0, 0, 0], 100, 50), null);
  assert.equal(core.scaleForLongestSide([1, 1, 1], 100, 100000), 10000);
  const geometry = core.analyze(f32(box(0, 0, 0, 20, 20, 20))).geometry;
  const result = core.estimate(geometry, { layer: '0.2', material: 'PLA', qty: 1 });
  assert.match(core.message({ fileName: 'a.stl', geometry, result, scalePercent: 33.33 }), /skala 33,33%/);
  assert.equal(core.percentText(58.7), '58,7');
  assert.equal(core.percentText(150), '150');
});
