/* Pratinjau 3D Clicker Lab: kontur 2D di clicker-assets.js diekstrusi menjadi model sederhana.
   Bukan model cetak. Ukuran tinggi (z) adalah perkiraan visual; ukuran tampak atas memakai kontur CAD asli.
   Dipakai oleh clicker.js (mode 3D) bersama cetak-3d-viewer.js. Sumbu z ke atas, satuan mm. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinClicker3D = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // Ketinggian perkiraan (mm). Keycap mengikuti tinggi STL asli (7 mm).
  const HEIGHT = Object.freeze({ base: 5, switchTop: 8.4, capBottom: 7.6, cap: 7, inlay: 0.05, joint: 3.4, hinge: 4.4 });
  const RING = Object.freeze({ radius: 8.25, tube: 0.75, color: '#b9c1c7' });
  const SWITCH_COLOR = '#2c3238';
  const SAMPLES = 72;

  // ---------- Kontur ----------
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
    // Buang titik segaris supaya ear clipping tidak tersandung segitiga nol.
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
  // Even-odd seperti SVG: cincin di dalam cincin lain berselang-seling menjadi lubang dan pulau.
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
    // Titik ujung jembatan yang sudah terpakai tidak dipakai lagi: titik yang muncul tiga kali membuat ear clipping gagal.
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
    // strict = 0: titik di tepi segitiga ikut menghalangi; 1: hanya titik di dalam.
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
        // Kontur tidak bersih: potong paksa satu sudut cembung agar proses tetap selesai.
        let v = i;
        for (let k = 0; k < count; k++, v = next[v]) if (cross(points[prev[v]], points[v], points[next[v]]) > 0) break;
        out.push(prev[v], v, next[v]); i = next[v]; remove(v); strict = 0;
      }
    }
    if (count === 3 && Math.abs(cross(points[prev[i]], points[i], points[next[i]])) > 1e-12) out.push(prev[i], i, next[i]);
    return out;
  }
  // Hasil: { tris: [x,y,...] per titik segitiga, rings: semua kontur untuk dinding samping }.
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
  const cache = new Map();
  function shapeOf(d) {
    if (!cache.has(d)) cache.set(d, triangulate(d));
    return cache.get(d);
  }

  // ---------- Mesh ----------
  function rgb(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mesh() {
    const pos = [], col = [];
    return {
      pos, col,
      tri(a, b, c, color) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); col.push(color[0], color[1], color[2]); },
      quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); },
    };
  }
  // Ekstrusi kontur SVG (sumbu y SVG ke bawah, dibalik menjadi y ke atas).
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
  function roundedRect(x, y, w, h, r, steps = 6) {
    const pts = [];
    const corner = (cx, cy, start) => { for (let i = 0; i <= steps; i++) { const t = start + (Math.PI / 2) * (i / steps); pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
    corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0); corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
    return pts;
  }
  function ellipse(cx, cy, rx, ry, steps = 28) {
    return Array.from({ length: steps }, (_, i) => { const t = (i / steps) * Math.PI * 2; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  }
  const ringPath = (pts) => `M${pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' L')} Z`;

  // Jari-jari kontur bintang (dari titik 0,0) pada sudut tertentu, untuk loft keycap.
  function radiusAt(ring, angle) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let best = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i], ex = b[0] - a[0], ey = b[1] - a[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = (a[0] * ey - a[1] * ex) / den, s = (a[0] * dy - a[1] * dx) / den;
      if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
    }
    return best;
  }
  const keycapCache = new Map();
  function keycapProfile(keycap) {
    if (!keycapCache.has(keycap.path)) {
      const bottom = parsePath(keycap.path)[0], top = parsePath(keycap.face)[0];
      const angles = Array.from({ length: SAMPLES }, (_, i) => (i / SAMPLES) * Math.PI * 2);
      keycapCache.set(keycap.path, angles.map((a) => ({ c: Math.cos(a), s: Math.sin(a), rb: radiusAt(bottom, a), rt: radiusAt(top, a) })));
    }
    return keycapCache.get(keycap.path);
  }
  function addKeycap(m, profile, oy, z0, z1, color) {
    const P = (x, y, z) => [x, -(y + oy), z];
    const lip = z0 + (z1 - z0) * 0.12;
    for (let i = 0; i < profile.length; i++) {
      const a = profile[i], b = profile[(i + 1) % profile.length];
      const a0 = P(a.c * a.rb, a.s * a.rb, z0), b0 = P(b.c * b.rb, b.s * b.rb, z0);
      const a1 = P(a.c * a.rb, a.s * a.rb, lip), b1 = P(b.c * b.rb, b.s * b.rb, lip);
      // Bagian atas sedikit menyempit ke arah permukaan atas (bentuk keycap).
      const ta = a.rt + (a.rb - a.rt) * 0.18, tb = b.rt + (b.rb - b.rt) * 0.18;
      const a2 = P(a.c * ta, a.s * ta, z1), b2 = P(b.c * tb, b.s * tb, z1);
      m.quad(a0, b0, b1, a1, color);
      m.quad(a1, b1, b2, a2, color);
      m.tri(P(0, 0, z1), a2, b2, color);
      m.tri(P(0, 0, z0), b0, a0, color);
    }
  }
  function addRing(m, cy, cz, color) {
    const R = RING.radius, r = RING.tube, U = 40, V = 10;
    const at = (u, v) => {
      const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      return [r * sv, cy + (R + r * cv) * cu, cz + (R + r * cv) * su];
    };
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const u0 = (i / U) * Math.PI * 2, u1 = ((i + 1) / U) * Math.PI * 2, v0 = (j / V) * Math.PI * 2, v1 = ((j + 1) / V) * Math.PI * 2;
      m.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), color);
    }
  }

  // Bangun model dari state Clicker Lab yang sudah dinormalisasi. C = window.CetakinClicker.
  function build(state, C) {
    const assets = C.assets, m = mesh();
    const profile = C.layout(state), pitch = profile.pitch, color = rgb(C.COLORS[state.base].hex);
    const solid = state.mode === 'solid';
    const capProfile = keycapProfile(assets.keycap);
    const capTop = HEIGHT.capBottom + HEIGHT.cap;
    const switchShape = shapeOf(ringPath(roundedRect(-7, -7, 14, 14, 1.2, 3)));
    state.keys.forEach((key, i) => {
      const y = i * pitch;
      extrude(m, shapeOf(i === 0 ? profile.head : profile.path), 0, HEIGHT.base, color, 0, y);
      extrude(m, switchShape, HEIGHT.base, HEIGHT.switchTop, rgb(SWITCH_COLOR), 0, y, { bottom: false });
      addKeycap(m, capProfile, y, HEIGHT.capBottom, capTop, rgb(C.COLORS[key.cap].hex));
      const ink = rgb(C.COLORS[key.ink].hex);
      let d = '';
      if (key.type === 'letter' && key.value && assets.glyphs[state.font][key.value]) d = assets.glyphs[state.font][key.value].path;
      if (key.type === 'emoji' && Object.prototype.hasOwnProperty.call(assets.emojis, key.value)) d = assets.emojis[key.value].outline;
      if (d) extrude(m, shapeOf(d), capTop, capTop + HEIGHT.inlay, ink, 0, y, { bottom: false, sides: false });
    });
    state.keys.slice(1).forEach((_, i) => {
      if (solid) {
        if (profile.spineWidth) extrude(m, shapeOf(ringPath(roundedRect(-profile.spineWidth / 2, 0, profile.spineWidth, pitch, 0.01, 1))), 0, HEIGHT.base, color, 0, i * pitch);
        return;
      }
      extrude(m, shapeOf(ringPath(roundedRect(-3.5, 9, 7, pitch - 18, 3.4, 5))), 0.8, HEIGHT.joint, color, 0, i * pitch);
      extrude(m, shapeOf(ringPath(ellipse(0, pitch / 2, 4.8, 3.5))), 0.6, HEIGHT.hinge, color, 0, i * pitch);
    });
    const last = (state.keys.length - 1) * pitch;
    if (state.shape === 'feet') {
      extrude(m, shapeOf(ringPath(ellipse(-7, 16, 5.4, 5.8))), 0, HEIGHT.base, color, 0, last);
      extrude(m, shapeOf(ringPath(ellipse(7, 16, 5.4, 5.8))), 0, HEIGHT.base, color, 0, last);
    }
    // Ring berdiri tegak dan masuk ke lubang gantungan.
    addRing(m, -profile.eyelet[1] + RING.radius, HEIGHT.base / 2, rgb(RING.color));

    const positions = new Float32Array(m.pos);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], positions[i + k]); max[k] = Math.max(max[k], positions[i + k]); }
    const shift = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
    for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) positions[i + k] += shift[k];
    const keys = state.keys.map((_, i) => [shift[0], -i * pitch + shift[1], capTop + shift[2]]);
    return { positions, colors: new Uint8Array(m.col), size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], keys };
  }

  return { HEIGHT, parsePath, group, triangulate, mergeHoles, earClip, build, area };
});
