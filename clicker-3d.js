/* Pratinjau 3D Clicker Lab dari mesh CAD asli (assets/clicker/3d/*.c3d).
   Base dan badan keycap berasal dari STL produksi (disederhanakan ringan dengan toleransi 0,03-0,05 mm).
   Huruf dan simbol diekstrusi 1,485 mm di atas muka keycap sesuai model CAD. Sumbu Z ke atas, satuan mm. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinClicker3D = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // Dimensi vertikal asli CAD (mm): base Z=0..18,001; keycap Z=17,2..24,2; relief huruf/simbol Z=24,2..25,685.
  const HEIGHT = Object.freeze({
    base: 18.001,
    switchBottom: 10.4,
    switchTop: 17.8,
    capBottom: 17.2,
    cap: 7.0,
    reliefBase: 24.15,
    reliefTop: 25.685,
    eyeletCenterZ: 2.3,
  });
  const RING = Object.freeze({ radius: 8.0, tube: 0.72, color: '#b9c1c7' });
  const SWITCH_COLOR = '#2c3238';
  const DEFAULT_ASSET_BASE = './assets/clicker/3d/';

  // ---------- Kontur 2D (untuk ekstrusi relief huruf, simbol, dan bodi switch) ----------
  function parsePath(d) {
    const rings = [];
    let ring = null;
    for (const match of String(d || '').matchAll(/([MLZ])([^MLZ]*)/gi)) {
      const command = match[1].toUpperCase();
      if (command === 'Z') { if (ring) rings.push(ring); ring = null; continue; }
      if (command === 'M') { if (ring) rings.push(ring); ring = []; }
      const nums = match[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) ring.push([nums[i], nums[i + 1]]);
    }
    if (ring) rings.push(ring);
    return rings.map(clean).filter((r) => r.length >= 3 && Math.abs(area(r)) > 1e-6);
  }
  function clean(ring) {
    const out = [];
    for (const p of ring) {
      const q = out[out.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(p);
    }
    while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-6) out.pop();
    let changed = true;
    while (changed && out.length > 3) {
      changed = false;
      for (let i = 0; i < out.length && out.length > 3; i++) {
        const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
        if (Math.abs(cross(a, b, c)) < 1e-9) { out.splice(i, 1); changed = true; i--; }
      }
    }
    return out;
  }
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function area(ring) {
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
    return sum / 2;
  }
  function inside(point, ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }
  function group(rings) {
    const depth = rings.map((ring, i) => rings.reduce((count, other, j) => count + (i !== j && inside(ring[0], other) ? 1 : 0), 0));
    const polygons = [];
    const outerIndex = new Map();
    rings.forEach((ring, i) => {
      if (depth[i] % 2) return;
      outerIndex.set(i, polygons.length);
      polygons.push({ outer: area(ring) > 0 ? ring.slice() : ring.slice().reverse(), holes: [] });
    });
    rings.forEach((ring, i) => {
      if (!(depth[i] % 2)) return;
      const parent = rings.findIndex((other, j) => j !== i && depth[j] === depth[i] - 1 && inside(ring[0], other));
      if (parent < 0 || !outerIndex.has(parent)) return;
      polygons[outerIndex.get(parent)].holes.push(area(ring) < 0 ? ring.slice() : ring.slice().reverse());
    });
    return polygons;
  }

  // ---------- Triangulasi (ear clipping + jembatan lubang) ----------
  function segmentsCross(a, b, c, d) {
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
  }
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  function blocked(a, b, rings) {
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const c = ring[j], d = ring[i];
        if (same(c, a) || same(c, b) || same(d, a) || same(d, b)) continue;
        if (segmentsCross(a, b, c, d)) return true;
      }
    }
    return false;
  }
  function mergeHoles(outer, holes) {
    let poly = outer.slice();
    const pending = holes.map((h) => h.slice()).sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])));
    const used = new Set();
    const keyOf = (p) => `${p[0]},${p[1]}`;
    pending.forEach((hole, h) => {
      const others = pending.slice(h + 1);
      const stride = Math.max(1, Math.floor(hole.length / 32));
      const pairs = [];
      for (let i = 0; i < poly.length; i++) for (let j = 0; j < hole.length; j += stride) {
        pairs.push([Math.hypot(poly[i][0] - hole[j][0], poly[i][1] - hole[j][1]), i, j]);
      }
      pairs.sort((x, y) => x[0] - y[0]);
      const valid = (pair, fresh) => {
        const a = poly[pair[1]], b = hole[pair[2]];
        if (fresh && used.has(keyOf(a))) return false;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        return !blocked(a, b, [poly, hole, ...others]) && inside(mid, poly) && !inside(mid, hole);
      };
      const bridge = pairs.find((pair) => valid(pair, true)) || pairs.find((pair) => valid(pair, false)) || pairs[0];
      const [, pi, hi] = bridge;
      used.add(keyOf(poly[pi])); used.add(keyOf(hole[hi]));
      const loop = hole.slice(hi).concat(hole.slice(0, hi));
      poly = poly.slice(0, pi + 1).concat(loop, [hole[hi], poly[pi]], poly.slice(pi + 1));
    });
    return poly;
  }
  function earClip(points) {
    const n = points.length, prev = new Int32Array(n), next = new Int32Array(n), out = [];
    for (let i = 0; i < n; i++) { prev[i] = (i - 1 + n) % n; next[i] = (i + 1) % n; }
    let count = n, i = 0, stall = 0;
    const remove = (v) => { next[prev[v]] = next[v]; prev[next[v]] = prev[v]; count--; };
    function isEar(a, b, c, strict) {
      const A = points[a], B = points[b], Cc = points[c], e = strict ? 1e-12 : -1e-12;
      if (cross(A, B, Cc) <= 1e-12) return false;
      for (let p = next[c]; p !== a; p = next[p]) {
        const P = points[p];
        if (same(P, A) || same(P, B) || same(P, Cc)) continue;
        if (cross(A, B, P) > e && cross(B, Cc, P) > e && cross(Cc, A, P) > e) return false;
      }
      return true;
    }
    let strict = 0;
    while (count > 3) {
      const a = prev[i], c = next[i];
      if (Math.abs(cross(points[a], points[i], points[c])) <= 1e-12) { remove(i); i = c; stall = 0; continue; }
      if (isEar(a, i, c, strict)) { out.push(a, i, c); remove(i); i = c; stall = 0; strict = 0; continue; }
      i = c;
      if (++stall > count) {
        stall = 0;
        if (!strict) { strict = 1; continue; }
        let v = i;
        for (let k = 0; k < count; k++, v = next[v]) if (cross(points[prev[v]], points[v], points[next[v]]) > 0) break;
        out.push(prev[v], v, next[v]); i = next[v]; remove(v); strict = 0;
      }
    }
    if (count === 3 && Math.abs(cross(points[prev[i]], points[i], points[next[i]])) > 1e-12) out.push(prev[i], i, next[i]);
    return out;
  }
  function triangulate(d) {
    const rings = parsePath(d);
    const tris = [];
    for (const polygon of group(rings)) {
      const points = mergeHoles(polygon.outer, polygon.holes);
      const index = earClip(points);
      for (const k of index) tris.push(points[k][0], points[k][1]);
    }
    return { tris, rings };
  }
  const shapeCache = new Map();
  function shapeOf(d) {
    if (!shapeCache.has(d)) shapeCache.set(d, triangulate(d));
    return shapeCache.get(d);
  }

  // ---------- Decoder .c3d (C3D1 + gzip) ----------
  function parseC3D(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;
    const partCount = view.getUint8(offset); offset += 1;
    const scale = view.getFloat32(offset, true); offset += 4;
    const parts = [];
    for (let p = 0; p < partCount; p++) {
      const vertCount = view.getUint32(offset, true); offset += 4;
      const triCount = view.getUint32(offset, true); offset += 4;
      const verts = new Float32Array(vertCount * 3);
      for (let i = 0; i < vertCount * 3; i++) {
        verts[i] = view.getInt16(offset, true) * scale;
        offset += 2;
      }
      const wide = vertCount >= 65536;
      const positions = new Float32Array(triCount * 9);
      for (let t = 0; t < triCount; t++) {
        for (let k = 0; k < 3; k++) {
          const idx = wide ? view.getUint32(offset, true) : view.getUint16(offset, true);
          offset += wide ? 4 : 2;
          const v = idx * 3, o = t * 9 + k * 3;
          positions[o] = verts[v];
          positions[o + 1] = verts[v + 1];
          positions[o + 2] = verts[v + 2];
        }
      }
      parts.push({ positions, tris: triCount });
    }
    return { parts, scale };
  }

  async function gunzip(bytes) {
    if (typeof DecompressionStream === 'function') {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (typeof module === 'object' && module.exports) {
      return new Uint8Array(require('node:zlib').gunzipSync(bytes));
    }
    throw new Error('Browser ini belum mendukung dekompresi model 3D.');
  }

  async function decodeC3D(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.byteLength < 10 || bytes[0] !== 67 || bytes[1] !== 51 || bytes[2] !== 68 || bytes[3] !== 49) {
      throw new Error('Format file model 3D tidak valid.');
    }
    const raw = await gunzip(bytes.subarray(4));
    return parseC3D(raw);
  }

  const packPromises = new Map();
  const readyPacks = new Map();

  function packKey(state) {
    return `${state.shape}-${state.keys.length === 1 ? 'single' : state.mode}`;
  }

  function loadPack(name, baseUrl = DEFAULT_ASSET_BASE) {
    if (readyPacks.has(name)) return Promise.resolve(readyPacks.get(name));
    if (packPromises.has(name)) return packPromises.get(name);
    const promise = (async () => {
      const response = await fetch(`${baseUrl}${name}.c3d`);
      if (!response.ok) throw new Error(`Gagal memuat model 3D (${name}: HTTP ${response.status}).`);
      const decoded = await decodeC3D(await response.arrayBuffer());
      readyPacks.set(name, decoded);
      return decoded;
    })().catch((error) => {
      packPromises.delete(name);
      throw error;
    });
    packPromises.set(name, promise);
    return promise;
  }

  async function loadForState(state, baseUrl = DEFAULT_ASSET_BASE) {
    const key = packKey(state);
    const uniqueCharms = [...new Set(state.charms || [])];
    const [keycap, base, ...charmPacks] = await Promise.all([
      loadPack('keycap', baseUrl),
      loadPack(key, baseUrl),
      ...uniqueCharms.map((id) => loadPack(id, baseUrl)),
    ]);
    const charms = Object.fromEntries(uniqueCharms.map((id, i) => [id, charmPacks[i]]));
    return { keycap, base, key, charms };
  }

  // ---------- Builder Mesh ----------
  function rgb(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function createBuffer() {
    const chunks = [];
    let totalTris = 0;
    return {
      addPart(part, dx, dy, dz, color, rotZ = 0) {
        chunks.push({ type: 'part', part, dx, dy, dz, color, rotZ });
        totalTris += part.tris;
      },
      addDynamic(pos, col) {
        if (!pos.length) return;
        chunks.push({ type: 'raw', pos, col });
        totalTris += pos.length / 9;
      },
      build() {
        const positions = new Float32Array(totalTris * 9);
        const colors = new Uint8Array(totalTris * 3);
        let pOff = 0, cOff = 0;
        for (const chunk of chunks) {
          if (chunk.type === 'part') {
            const src = chunk.part.positions, dx = chunk.dx, dy = chunk.dy, dz = chunk.dz;
            if (chunk.rotZ) {
              const c = Math.cos(chunk.rotZ), s = Math.sin(chunk.rotZ);
              for (let i = 0; i < src.length; i += 3) {
                const x = src[i], y = src[i + 1];
                positions[pOff++] = x * c - y * s + dx;
                positions[pOff++] = x * s + y * c + dy;
                positions[pOff++] = src[i + 2] + dz;
              }
            } else {
              for (let i = 0; i < src.length; i += 3) {
                positions[pOff++] = src[i] + dx;
                positions[pOff++] = src[i + 1] + dy;
                positions[pOff++] = src[i + 2] + dz;
              }
            }
            const [r, g, b] = chunk.color;
            for (let t = 0; t < chunk.part.tris; t++) {
              colors[cOff++] = r; colors[cOff++] = g; colors[cOff++] = b;
            }
          } else {
            positions.set(chunk.pos, pOff);
            pOff += chunk.pos.length;
            colors.set(chunk.col, cOff);
            cOff += chunk.col.length;
          }
        }
        return { positions, colors };
      },
    };
  }

  function dynamicMesh() {
    const pos = [], col = [];
    return {
      pos, col,
      tri(a, b, c, color) {
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        col.push(color[0], color[1], color[2]);
      },
      quad(a, b, c, d, color) {
        this.tri(a, b, c, color);
        this.tri(a, c, d, color);
      },
    };
  }

  function extrude(m, shape, z0, z1, color, dx = 0, dy = 0, options = {}) {
    const P = (x, y, z) => [x + dx, -(y + dy), z];
    const t = shape.tris;
    for (let i = 0; i < t.length; i += 6) {
      m.tri(P(t[i], t[i + 1], z1), P(t[i + 2], t[i + 3], z1), P(t[i + 4], t[i + 5], z1), color);
      if (options.bottom !== false) m.tri(P(t[i], t[i + 1], z0), P(t[i + 4], t[i + 5], z0), P(t[i + 2], t[i + 3], z0), color);
    }
    if (options.sides === false) return;
    for (const ring of shape.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i];
        m.quad(P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1), color);
      }
    }
  }

  function roundedRect(x, y, w, h, r, steps = 4) {
    const pts = [];
    const corner = (cx, cy, start) => {
      for (let i = 0; i <= steps; i++) {
        const t = start + (Math.PI / 2) * (i / steps);
        pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
    };
    corner(x + w - r, y + r, -Math.PI / 2);
    corner(x + w - r, y + h - r, 0);
    corner(x + r, y + h - r, Math.PI / 2);
    corner(x + r, y + r, Math.PI);
    return pts;
  }
  const ringPath = (pts) => `M${pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' L')} Z`;
  const switchShape = shapeOf(ringPath(roundedRect(-6.8, -6.8, 13.6, 13.6, 1.0, 3)));

  function addRing(m, cy, cz, color, cx = 0, radius = RING.radius, tube = RING.tube) {
    const R = radius, r = tube, U = 36, V = 10;
    const at = (u, v) => {
      const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      return [cx + r * sv, cy + (R + r * cv) * cu, cz + (R + r * cv) * su];
    };
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const u0 = (i / U) * Math.PI * 2, u1 = ((i + 1) / U) * Math.PI * 2;
      const v0 = (j / V) * Math.PI * 2, v1 = ((j + 1) / V) * Math.PI * 2;
      m.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), color);
    }
  }

  function addTube(m, a, b, radius, color) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const tx = dx / len, ty = dy / len, tz = dz / len;
    const ref = Math.abs(tz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let ux = ty * ref[2] - tz * ref[1], uy = tz * ref[0] - tx * ref[2], uz = tx * ref[1] - ty * ref[0];
    const ulen = Math.hypot(ux, uy, uz);
    ux /= ulen; uy /= ulen; uz /= ulen;
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
    const S = 8;
    const ring = (p, t) => {
      const c = Math.cos(t), s = Math.sin(t);
      return [p[0] + radius * (c * ux + s * vx), p[1] + radius * (c * uy + s * vy), p[2] + radius * (c * uz + s * vz)];
    };
    for (let i = 0; i < S; i++) {
      const t0 = (i / S) * Math.PI * 2, t1 = ((i + 1) / S) * Math.PI * 2;
      m.quad(ring(a, t0), ring(b, t0), ring(b, t1), ring(a, t1), color);
    }
  }

  // Bangun model 3D dari state Clicker Lab yang sudah dinormalisasi + paket CAD yang sudah dimuat.
  function build(state, C, packs = null) {
    const key = packKey(state);
    const keycapPack = packs?.keycap || readyPacks.get('keycap');
    const basePack = packs?.base || readyPacks.get(key);
    if (!keycapPack || !basePack) throw new Error(`Paket model 3D belum dimuat (${key}).`);

    const assets = C.assets;
    const profile = C.layout(state);
    const pitch = profile.pitch;
    const baseColor = rgb(C.COLORS[state.base].hex);
    const switchColor = rgb(SWITCH_COLOR);
    const count = state.keys.length;

    const buf = createBuffer();
    const dyn = dynamicMesh();

    // 1. Base CAD asli (single atau head + middle*(count-2) + tail)
    if (count === 1) {
      buf.addPart(basePack.parts[0], 0, 0, 0, baseColor);
    } else {
      const [head, middle, tail] = basePack.parts;
      buf.addPart(head, 0, 0, 0, baseColor);
      for (let i = 1; i < count - 1; i++) buf.addPart(middle, 0, -i * pitch, 0, baseColor);
      buf.addPart(tail, 0, -(count - 1) * pitch, 0, baseColor);
    }

    // 2. Switch, keycap CAD asli, dan relief huruf/simbol 1,485 mm untuk tiap tombol
    const keycapPart = keycapPack.parts[0];
    state.keys.forEach((item, i) => {
      const cadY = -i * pitch;
      const svgY = i * pitch;
      extrude(dyn, switchShape, HEIGHT.switchBottom, HEIGHT.switchTop, switchColor, 0, svgY, { bottom: false });
      buf.addPart(keycapPart, 0, cadY, HEIGHT.capBottom, rgb(C.COLORS[item.cap].hex));

      let d = '';
      if (item.type === 'letter' && item.value && assets.glyphs[state.font][item.value]) {
        d = assets.glyphs[state.font][item.value].path;
      } else if (item.type === 'emoji' && Object.prototype.hasOwnProperty.call(assets.emojis, item.value)) {
        d = assets.emojis[item.value].outline;
      }
      if (d) {
        extrude(dyn, shapeOf(d), HEIGHT.reliefBase, HEIGHT.reliefTop, rgb(C.COLORS[item.ink].hex), 0, svgY, { bottom: false, sides: true });
      }
    });

    // 3. Ring gantungan melalui lubang eyelet belakang base (Z=0..4,6 mm, pusat Z=2,3 mm)
    const ringColor = rgb(RING.color);
    const ringY = -profile.eyelet[1] + RING.radius;
    addRing(dyn, ringY, HEIGHT.eyeletCenterZ, ringColor);

    // 4. Charm Mini Seri Cafe (opsional, maksimal 2 di sisi kanan + rantai penghubung)
    const charms = (state.charms || []).filter((id) => assets.charms && Object.prototype.hasOwnProperty.call(assets.charms, id));
    if (charms.length) {
      const clickerRight = Math.max(profile.bounds[2], assets.keycap.bounds[2]);
      const charmZ = 4.0;
      let prevBottomY = count === 1 ? 14 : 8;
      charms.forEach((charmId, idx) => {
        const charmPack = packs?.charms?.[charmId] || readyPacks.get(charmId);
        const charmMeta = assets.charms[charmId];
        if (!charmPack) throw new Error(`Paket model 3D charm belum dimuat (${charmId}).`);
        const cx = clickerRight + 7 - charmMeta.bounds[0];
        const cy = idx === 0 ? (count === 1 ? -2 : -12) : prevBottomY - charmMeta.bounds[3] - 6;
        const rotZ = ((idx === 0 ? 8 : -7) * Math.PI) / 180;
        prevBottomY = cy + charmMeta.bounds[1];
        charmPack.parts.forEach((part, partIdx) => {
          buf.addPart(part, cx, cy, charmZ, rgb(charmMeta.meshHex[partIdx]), rotZ);
        });
        const eyeCadX = charmMeta.eyelet[0];
        const eyeCadY = -charmMeta.eyelet[1];
        const cos = Math.cos(rotZ), sin = Math.sin(rotZ);
        const ex = cx + eyeCadX * cos - eyeCadY * sin;
        const ey = cy + eyeCadX * sin + eyeCadY * cos;
        const ez = charmZ + HEIGHT.eyeletCenterZ;
        addRing(dyn, ey + 2.0, ez, ringColor, ex, 3.0, 0.52);
        const start = [4.0, ringY - 3.0, HEIGHT.eyeletCenterZ];
        const mid = [idx === 0 ? (start[0] + ex) * 0.55 : clickerRight + 3.0, (start[1] + ey) * 0.52, (HEIGHT.eyeletCenterZ + ez) * 0.5];
        const end = [ex, ey + 2.0, ez];
        addTube(dyn, start, mid, 0.55, ringColor);
        addTube(dyn, mid, end, 0.55, ringColor);
      });
    }

    buf.addDynamic(dyn.pos, dyn.col);

    const { positions, colors } = buf.build();
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (positions[i + k] < min[k]) min[k] = positions[i + k];
        if (positions[i + k] > max[k]) max[k] = positions[i + k];
      }
    }
    const shift = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] += shift[0];
      positions[i + 1] += shift[1];
      positions[i + 2] += shift[2];
    }
    const keys = state.keys.map((_, i) => [shift[0], -i * pitch + shift[1], HEIGHT.reliefTop + shift[2]]);
    return { positions, colors, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], keys };
  }

  return {
    HEIGHT,
    packKey,
    parseC3D,
    decodeC3D,
    loadPack,
    loadForState,
    parsePath,
    group,
    triangulate,
    mergeHoles,
    earClip,
    build,
    area,
  };
});
