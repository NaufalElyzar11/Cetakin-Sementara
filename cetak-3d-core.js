// Mesin perkiraan cetak 3D dari file STL/3MF/OBJ. Semua dihitung di browser pengunjung,
// file tidak dikirim ke server. Dipakai oleh cetak-3d-worker.js, cetak-3d.js, dan tes Node.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinPrint = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Harga per gram mengikuti daftar harga cetak 3D. Ubah bersama tabel di cetak-3d.html dan ringkasan di index.html.
  const PRICE_PER_GRAM = Object.freeze({ '0.28': 400, '0.20': 600, '0.16': 750, '0.12': 850, '0.10': 1100 });
  const LAYERS = Object.freeze(['0.28', '0.20', '0.16', '0.12', '0.10']);
  const MATERIALS = Object.freeze({
    PLA: Object.freeze({ label: 'PLA', density: 1.24 }),
    PETG: Object.freeze({ label: 'PETG', density: 1.27 }),
  });
  const PRINTER = Object.freeze({ name: 'Anycubic Kobra X', bed: Object.freeze([260, 260, 260]) });

  // Profil slicer yang ditiru. Samakan dengan profil yang dipakai di workshop, lalu kalibrasi
  // `calibration` dengan membandingkan beberapa file terhadap berat hasil slicer.
  const PROFILE = Object.freeze({
    wallLoops: 2, lineWidth: 0.42,          // dinding 2 garis
    topLayers: 5, topMin: 1.0,              // lapisan atas: 5 layer, minimal 1 mm
    bottomLayers: 3, bottomMin: 0.5,        // lapisan bawah: 3 layer, minimal 0,5 mm
    infill: 0.15,                           // isian 15%
    infillFactor: 1.07,                     // garis isian grid saling menumpuk di persilangan
    supportAngle: 30,                       // overhang lebih landai dari 30° terhadap bidang datar diberi support (default Orca/Anycubic Slicer Next)
    supportDensity: 0.12,                   // kerapatan badan support
    supportMargin: 1.5,                       // mm. Support dilebarkan sejauh ini di sekeliling area overhang
    interfaceLayers: 2, interfaceDensity: 0.5,
    maxBridge: 10,                          // mm. Jembatan datar sependek ini tidak diberi support
    minSupportArea: 20,                     // mm². Overhang lebih kecil dari ini dianggap tidak butuh support
    minSupportGap: 0.4,                     // mm. Celah setipis ini dijembatani tanpa support
    shellSlope: 3,                          // >1 meniru "ensure vertical shell thickness" pada permukaan miring
    gapFill: 0.6,                           // mm. Sisa ruang dalam setipis ini diisi padat
    brimWidth: 5,
    flowRate: 6,                            // mm³/detik rata-rata pada layer 0,20 (perkiraan kasar)
    layerSeconds: 2.5, startSeconds: 300,
    calibration: 1.0,                       // pengali berat hasil kalibrasi terhadap slicer
    tolerance: 0.15,                        // kisaran harga ±15%
  });
  const MAX_FILE_BYTES = 200 * 1024 * 1024;

  // ---------- Membaca file ----------

  function extensionOf(name) { return ((/\.([a-z0-9]+)$/i.exec(String(name || '')) || [])[1] || '').toLowerCase(); }

  function detectFormat(name, bytes) {
    if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return '3mf';
    const ext = extensionOf(name);
    if (ext === '3mf') throw new Error('File 3MF ini rusak atau bukan arsip 3MF.');
    if (ext === 'obj') return 'obj';
    return 'stl';
  }

  function cleanTriangles(values) {
    const src = values instanceof Float32Array ? values : Float32Array.from(values);
    let bad = 0;
    for (let i = 0; i < src.length; i++) if (!Number.isFinite(src[i])) { bad = 1; break; }
    if (!bad) return src;
    const out = new Float32Array(src.length);
    let o = 0;
    for (let t = 0; t < src.length; t += 9) {
      let ok = true;
      for (let k = 0; k < 9; k++) if (!Number.isFinite(src[t + k])) { ok = false; break; }
      if (ok) { out.set(src.subarray(t, t + 9), o); o += 9; }
    }
    return out.slice(0, o);
  }

  function parseSTL(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = bytes.length >= 84 ? view.getUint32(80, true) : 0;
    const expected = 84 + count * 50;
    const binary = count > 0 && expected <= bytes.length;
    const readBinary = () => {
      const out = new Float32Array(count * 9);
      for (let t = 0, o = 84 + 12; t < count; t++, o += 50) {
        for (let k = 0; k < 9; k++) out[t * 9 + k] = view.getFloat32(o + k * 4, true);
      }
      return cleanTriangles(out);
    };
    let head = '';
    for (let i = 0; i < Math.min(bytes.length, 512); i++) head += String.fromCharCode(bytes[i]);
    const looksAscii = /^\s*solid/i.test(head) && expected !== bytes.length;
    if (!looksAscii && binary) return readBinary();
    const text = new TextDecoder().decode(bytes);
    const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    const values = [];
    let match;
    while ((match = re.exec(text))) values.push(+match[1], +match[2], +match[3]);
    const usable = values.length - (values.length % 9);
    if (!usable && binary) return readBinary();
    if (!usable) throw new Error('File STL tidak berisi segitiga yang bisa dibaca.');
    return cleanTriangles(values.slice(0, usable));
  }

  function parseOBJ(buffer) {
    const text = new TextDecoder().decode(new Uint8Array(buffer));
    const verts = [];
    const tris = [];
    const lines = text.split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('v ')) {
        const p = line.split(/\s+/);
        verts.push(+p[1], +p[2], +p[3]);
      } else if (line.startsWith('f ')) {
        const count = verts.length / 3;
        const ids = line.split(/\s+/).slice(1).map((token) => {
          const index = parseInt(token.split('/')[0], 10);
          return index < 0 ? count + index : index - 1;
        }).filter((index) => index >= 0 && index < count);
        for (let k = 1; k + 1 < ids.length; k++) {
          for (const id of [ids[0], ids[k], ids[k + 1]]) tris.push(verts[id * 3], verts[id * 3 + 1], verts[id * 3 + 2]);
        }
      }
    }
    if (!tris.length) throw new Error('File OBJ tidak berisi permukaan (face) yang bisa dibaca.');
    return cleanTriangles(tris);
  }

  async function inflateRawDefault(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Browser ini belum bisa membuka 3MF. Coba ekspor STL atau pakai Chrome/Firefox/Safari terbaru.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Membaca isi arsip ZIP (3MF). Hanya file yang lolos `wanted` yang dibuka.
  async function unzip(buffer, wanted, inflateRaw = inflateRawDefault) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('File 3MF rusak (arsip tidak lengkap).');
    let entries = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);
    if (offset === 0xffffffff || entries === 0xffff) {
      const locator = eocd - 20;
      if (locator >= 0 && view.getUint32(locator, true) === 0x07064b50) {
        const z64 = Number(view.getBigUint64(locator + 8, true));
        entries = Number(view.getBigUint64(z64 + 32, true));
        offset = Number(view.getBigUint64(z64 + 48, true));
      }
    }
    const decoder = new TextDecoder();
    const files = new Map();
    for (let n = 0; n < entries && offset + 46 <= bytes.length; n++) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      const method = view.getUint16(offset + 10, true);
      let compressed = view.getUint32(offset + 20, true);
      const nameLength = view.getUint16(offset + 28, true);
      const extraLength = view.getUint16(offset + 30, true);
      const commentLength = view.getUint16(offset + 32, true);
      let local = view.getUint32(offset + 42, true);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
      let extra = offset + 46 + nameLength;
      const extraEnd = extra + extraLength;
      while (extra + 4 <= extraEnd) {
        const id = view.getUint16(extra, true);
        const size = view.getUint16(extra + 2, true);
        if (id === 0x0001) {
          let p = extra + 4;
          if (view.getUint32(offset + 24, true) === 0xffffffff) p += 8;
          if (compressed === 0xffffffff) { compressed = Number(view.getBigUint64(p, true)); p += 8; }
          if (local === 0xffffffff) local = Number(view.getBigUint64(p, true));
        }
        extra += 4 + size;
      }
      offset = extraEnd + commentLength;
      if (!wanted(name)) continue;
      if (view.getUint32(local, true) !== 0x04034b50) continue;
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + compressed);
      if (method === 0) files.set(name, data);
      else if (method === 8) files.set(name, await inflateRaw(data));
      else throw new Error('Kompresi file 3MF ini belum didukung. Coba ekspor STL.');
    }
    return files;
  }

  const TAG = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*)>/g;
  const ATTR = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  function attributes(text) {
    const out = {};
    ATTR.lastIndex = 0;
    let match;
    while ((match = ATTR.exec(text))) {
      const key = match[1];
      const value = match[2] !== undefined ? match[2] : match[3];
      out[key] = value;
      const local = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key;
      if (!(local in out)) out[local] = value;
    }
    return out;
  }

  function parseModelXml(xml) {
    const objects = new Map();
    const build = [];
    let unit = 'millimeter';
    let current = null;
    TAG.lastIndex = 0;
    let match;
    while ((match = TAG.exec(xml))) {
      const closing = match[1] === '/';
      const name = match[2].includes(':') ? match[2].slice(match[2].indexOf(':') + 1) : match[2];
      const body = match[3];
      if (name === 'vertex' && current) {
        const a = attributes(body);
        current.verts.push(+a.x, +a.y, +a.z);
      } else if (name === 'triangle' && current) {
        const a = attributes(body);
        current.tris.push(+a.v1, +a.v2, +a.v3);
      } else if (name === 'object') {
        if (closing) current = null;
        else {
          const a = attributes(body);
          current = { id: a.id, verts: [], tris: [], comps: [] };
          objects.set(a.id, current);
          if (/\/\s*$/.test(body)) current = null;
        }
      } else if (name === 'component' && current && !closing) {
        const a = attributes(body);
        current.comps.push({ id: a.objectid, transform: a.transform, path: a.path });
      } else if (name === 'item' && !closing) {
        const a = attributes(body);
        build.push({ id: a.objectid, transform: a.transform, path: a.path, printable: a.printable });
      } else if (name === 'model' && !closing) {
        unit = attributes(body).unit || unit;
      }
    }
    return { objects, build, unit };
  }

  const IDENTITY = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  function parseTransform(text) {
    if (!text) return IDENTITY;
    const m = String(text).trim().split(/\s+/).map(Number);
    return m.length === 12 && m.every(Number.isFinite) ? m : IDENTITY;
  }
  // Matriks 3MF memakai vektor baris: titik dikalikan `child` dulu, lalu `parent`.
  function combine(child, parent) {
    const out = new Array(12);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = child[r * 3] * parent[c] + child[r * 3 + 1] * parent[3 + c] + child[r * 3 + 2] * parent[6 + c];
    }
    for (let c = 0; c < 3; c++) out[9 + c] = child[9] * parent[c] + child[10] * parent[3 + c] + child[11] * parent[6 + c] + parent[9 + c];
    return out;
  }
  const UNIT_MM = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
  const stripSlash = (path) => String(path || '').replace(/^\/+/, '');

  async function parse3MF(buffer, inflateRaw) {
    const files = await unzip(buffer, (name) => /\.model$/i.test(name) || /^_rels\/\.rels$/i.test(name), inflateRaw);
    const decoder = new TextDecoder();
    let rootPath = '';
    const rels = files.get('_rels/.rels');
    if (rels) {
      const relXml = decoder.decode(rels);
      const re = /<Relationship\b([^>]*)>/g;
      let match;
      while ((match = re.exec(relXml))) {
        const a = attributes(match[1]);
        if (/3dmodel/i.test(a.Type || '') && a.Target) rootPath = stripSlash(a.Target);
      }
    }
    const models = new Map();
    for (const [name, data] of files) if (/\.model$/i.test(name)) models.set(name, parseModelXml(decoder.decode(data)));
    if (!models.has(rootPath)) rootPath = [...models.keys()].find((name) => /^3d\/3dmodel\.model$/i.test(name)) || [...models.keys()][0];
    const root = models.get(rootPath);
    if (!root) throw new Error('File 3MF tidak berisi model 3D.');
    const unit = UNIT_MM[root.unit] || 1;
    let out = new Float32Array(1 << 16);
    let length = 0;
    const push = (x, y, z) => {
      if (length + 3 > out.length) { const bigger = new Float32Array(out.length * 2); bigger.set(out); out = bigger; }
      out[length++] = x * unit; out[length++] = y * unit; out[length++] = z * unit;
    };
    const visit = (path, id, m, depth) => {
      const model = models.get(path);
      const object = model && model.objects.get(id);
      if (!object || depth > 16) return;
      const v = object.verts;
      const t = object.tris;
      for (let i = 0; i + 2 < t.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const p = t[i + k] * 3;
          const x = v[p], y = v[p + 1], z = v[p + 2];
          push(x * m[0] + y * m[3] + z * m[6] + m[9], x * m[1] + y * m[4] + z * m[7] + m[10], x * m[2] + y * m[5] + z * m[8] + m[11]);
        }
      }
      for (const comp of object.comps) visit(comp.path ? stripSlash(comp.path) : path, comp.id, combine(parseTransform(comp.transform), m), depth + 1);
    };
    const items = root.build.filter((item) => item.printable !== '0');
    if (items.length) for (const item of items) visit(item.path ? stripSlash(item.path) : rootPath, item.id, parseTransform(item.transform), 0);
    else for (const id of root.objects.keys()) visit(rootPath, id, IDENTITY, 0);
    if (!length) throw new Error('File 3MF tidak berisi segitiga yang bisa dibaca.');
    return cleanTriangles(out.subarray(0, length - (length % 9)));
  }

  async function parseFile(buffer, name, options = {}) {
    if (!buffer || !buffer.byteLength) throw new Error('File kosong.');
    if (buffer.byteLength > MAX_FILE_BYTES) throw new Error('File lebih dari 200 MB. Kirim lewat WhatsApp saja, nanti kami cek.');
    const bytes = new Uint8Array(buffer);
    const format = detectFormat(name, bytes);
    const tris = format === '3mf' ? await parse3MF(buffer, options.inflateRaw) : format === 'obj' ? parseOBJ(buffer) : parseSTL(buffer);
    if (tris.length < 9 * 4) throw new Error('Model terlalu sederhana atau kosong. Pastikan file berisi benda 3D tertutup.');
    return { tris, format, triangles: tris.length / 9 };
  }

  // ---------- Geometri ----------

  function signedVolume(tris) {
    let sum = 0;
    for (let i = 0; i < tris.length; i += 9) {
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
      const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
      const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
      sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    return sum / 6;
  }

  // Menghitung sisi terbuka: tepi yang tidak dipakai tepat dua segitiga (model bolong/tidak rapat).
  function openEdges(tris) {
    const n = tris.length / 9;
    if (n > 2500000) return -1;
    // Menyatukan titik yang sama (dibulatkan 0,1 µm) dengan tabel hash bertipe agar cepat.
    let size = 1;
    while (size < n * 6) size <<= 1;
    const mask = size - 1;
    const slots = new Int32Array(size).fill(-1);
    const qx = new Int32Array(n * 3), qy = new Int32Array(n * 3), qz = new Int32Array(n * 3);
    let total = 0;
    const verts = new Uint32Array(n * 3);
    for (let v = 0; v < n * 3; v++) {
      const x = Math.round(tris[v * 3] * 1e4), y = Math.round(tris[v * 3 + 1] * 1e4), z = Math.round(tris[v * 3 + 2] * 1e4);
      let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
      for (;;) {
        const id = slots[slot];
        if (id < 0) { slots[slot] = total; qx[total] = x; qy[total] = y; qz[total] = z; verts[v] = total++; break; }
        if (qx[id] === x && qy[id] === y && qz[id] === z) { verts[v] = id; break; }
        slot = (slot + 1) & mask;
      }
    }
    const keys = new Float64Array(n * 3);
    let m = 0;
    for (let t = 0; t < n; t++) {
      for (let k = 0; k < 3; k++) {
        const a = verts[t * 3 + k], b = verts[t * 3 + ((k + 1) % 3)];
        if (a !== b) keys[m++] = a < b ? a * total + b : b * total + a;
      }
    }
    const sorted = keys.subarray(0, m).sort();
    let open = 0;
    for (let i = 0; i < m;) {
      let j = i + 1;
      while (j < m && sorted[j] === sorted[i]) j++;
      if (j - i !== 2) open++;
      i = j;
    }
    return open;
  }

  function normalize(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  // Arah "bawah" kandidat: enam sumbu + permukaan datar terbesar pada model.
  function candidateDirections(tris, flip) {
    const bins = new Map();
    let total = 0;
    const sign = flip ? -1 : 1;
    for (let i = 0; i < tris.length; i += 9) {
      const ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2];
      const vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2];
      const cx = (uy * vz - uz * vy) * sign, cy = (uz * vx - ux * vz) * sign, cz = (ux * vy - uy * vx) * sign;
      const len = Math.hypot(cx, cy, cz);
      if (!len) continue;
      const area = len / 2;
      total += area;
      const key = ((Math.round(cx / len * 24) + 24) * 49 + Math.round(cy / len * 24) + 24) * 49 + Math.round(cz / len * 24) + 24;
      const bin = bins.get(key);
      if (bin) { bin.a += area; bin.x += cx / 2; bin.y += cy / 2; bin.z += cz / 2; } else bins.set(key, { a: area, x: cx / 2, y: cy / 2, z: cz / 2 });
    }
    const dirs = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
    const flats = [...bins.values()].filter((bin) => bin.a > total * 0.02).sort((a, b) => b.a - a.a).slice(0, 8);
    for (const bin of flats) {
      const d = normalize([bin.x, bin.y, bin.z]);
      if (!dirs.some((e) => e[0] * d[0] + e[1] * d[1] + e[2] * d[2] > 0.99)) dirs.push(d);
    }
    return dirs;
  }

  // Rotasi yang membawa arah `d` ke bawah (0,0,-1).
  function rotationToDown(d) {
    const c = -d[2];
    if (c > 0.999999) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (c < -0.999999) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
    const v = [d[1] * -1, -d[0] * -1, 0];
    const k = 1 / (1 + c);
    return [
      v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1],
      v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0],
      v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c,
    ];
  }

  // Memutar, menskalakan, lalu menaruh model di tengah bed dengan dasar di z = 0.
  function place(src, rotation, scale, flip, target) {
    const out = target && target.length === src.length ? target : new Float32Array(src.length);
    const r = rotation;
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < src.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const s = i + (flip && k ? (k === 1 ? 6 : 3) : k * 3);
        const x = src[s] * scale, y = src[s + 1] * scale, z = src[s + 2] * scale;
        const X = r[0] * x + r[1] * y + r[2] * z, Y = r[3] * x + r[4] * y + r[5] * z, Z = r[6] * x + r[7] * y + r[8] * z;
        const o = i + k * 3;
        out[o] = X; out[o + 1] = Y; out[o + 2] = Z;
        if (X < minX) minX = X; if (X > maxX) maxX = X;
        if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
        if (Z < minZ) minZ = Z; if (Z > maxZ) maxZ = Z;
      }
    }
    const ox = (minX + maxX) / 2, oy = (minY + maxY) / 2;
    for (let i = 0; i < out.length; i += 3) { out[i] -= ox; out[i + 1] -= oy; out[i + 2] -= minZ; }
    return { tris: out, size: [maxX - minX, maxY - minY, maxZ - minZ] };
  }

  // Menembakkan sinar sejajar sumbu (`axis` 0 = X, 1 = Y, 2 = Z) melalui grid sel, lalu mengurutkan
  // titik tembus tiap sinar. Nilai `type`: 1 keluar dari benda, -1 masuk, -2 masuk lewat overhang curam (hanya Z).
  function buildGrid(tris, size, axis, cell, steepCos) {
    const iu = (axis + 1) % 3, iv = (axis + 2) % 3, iw = axis;
    const extent = [size[0], size[1], size[2]];
    const low = [-size[0] / 2, -size[1] / 2, 0];
    const minU = low[iu], minV = low[iv];
    const nx = Math.max(1, Math.ceil(extent[iu] / cell)), ny = Math.max(1, Math.ceil(extent[iv] / cell));
    const jx = cell * 0.01731, jy = cell * 0.02917;
    let cap = 1 << 16;
    let hz = new Float32Array(cap), hc = new Int32Array(cap), ht = new Int8Array(cap);
    let count = 0;
    for (let i = 0; i < tris.length; i += 9) {
      const x0 = tris[i + iu], y0 = tris[i + iv], z0 = tris[i + iw];
      const x1 = tris[i + 3 + iu], y1 = tris[i + 3 + iv], z1 = tris[i + 3 + iw];
      const x2 = tris[i + 6 + iu], y2 = tris[i + 6 + iv], z2 = tris[i + 6 + iw];
      const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0, vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
      const cz = ux * vy - uy * vx;
      const len = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, cz);
      if (!len || Math.abs(cz) < len * 1e-6) continue;
      const type = cz > 0 ? 1 : (axis === 2 && -cz / len > steepCos ? -2 : -1);
      const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
      const i0 = Math.max(0, Math.ceil((Math.min(x0, x1, x2) - minU - jx) / cell - 0.5));
      const i1 = Math.min(nx - 1, Math.floor((Math.max(x0, x1, x2) - minU - jx) / cell - 0.5));
      const j0 = Math.max(0, Math.ceil((Math.min(y0, y1, y2) - minV - jy) / cell - 0.5));
      const j1 = Math.min(ny - 1, Math.floor((Math.max(y0, y1, y2) - minV - jy) / cell - 0.5));
      for (let j = j0; j <= j1; j++) {
        const py = minV + jy + (j + 0.5) * cell;
        for (let c = i0; c <= i1; c++) {
          const px = minU + jx + (c + 0.5) * cell;
          const l0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d;
          if (l0 < 0) continue;
          const l1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d;
          if (l1 < 0 || l0 + l1 > 1) continue;
          if (count === cap) {
            cap *= 2;
            const z = new Float32Array(cap); z.set(hz); hz = z;
            const cc = new Int32Array(cap); cc.set(hc); hc = cc;
            const tt = new Int8Array(cap); tt.set(ht); ht = tt;
          }
          hz[count] = l0 * z0 + l1 * z1 + (1 - l0 - l1) * z2;
          hc[count] = j * nx + c;
          ht[count] = type;
          count++;
        }
      }
    }
    const cells = nx * ny;
    const start = new Int32Array(cells + 1);
    for (let h = 0; h < count; h++) start[hc[h] + 1]++;
    for (let c = 0; c < cells; c++) start[c + 1] += start[c];
    const fill = start.slice(0, cells);
    const order = new Int32Array(count);
    for (let h = 0; h < count; h++) order[fill[hc[h]]++] = h;
    for (let c = 0; c < cells; c++) {
      const a = start[c], b = start[c + 1];
      for (let p = a + 1; p < b; p++) {
        const value = order[p];
        let q = p - 1;
        while (q >= a && hz[order[q]] > hz[value]) { order[q + 1] = order[q]; q--; }
        order[q + 1] = value;
      }
    }
    return { axis, iu, iv, nx, ny, cell, minU, minV, jx, jy, start, order, hz, ht };
  }

  // Panjang bagian padat yang dilalui sinar sumbu `grid.axis` di dekat titik (u, v) dan memuat w.
  function solidRun(grid, u, v, w) {
    const i = Math.min(grid.nx - 1, Math.max(0, Math.round((u - grid.minU - grid.jx) / grid.cell - 0.5)));
    const j = Math.min(grid.ny - 1, Math.max(0, Math.round((v - grid.minV - grid.jy) / grid.cell - 0.5)));
    const c = j * grid.nx + i;
    let depth = 0, enter = 0, lastZ = NaN, lastType = 0;
    for (let p = grid.start[c]; p < grid.start[c + 1]; p++) {
      const h = grid.order[p];
      const z = grid.hz[h], type = grid.ht[h];
      if (type === lastType && Math.abs(z - lastZ) < 1e-4) continue;
      lastZ = z; lastType = type;
      if (type < 0) { if (depth === 0) enter = z; depth++; } else if (depth > 0) {
        depth--;
        if (depth === 0 && w >= enter - 0.3 && w <= z + 0.3) return z - enter;
      }
    }
    return Infinity;
  }

  // Analisis kolom vertikal: celah di bawah overhang (tempat support), luas alas yang menempel di bed,
  // dan kelilingnya (untuk brim).
  function raycast(tris, size, cell, profile, prepared) {
    const steepCos = Math.cos(profile.supportAngle * Math.PI / 180);
    const grid = prepared || buildGrid(tris, size, 2, cell, steepCos);
    const { nx, ny, start, order, hz, ht } = grid;
    cell = grid.cell;
    const cells = nx * ny;
    const contact = new Uint8Array(cells);
    const gapOf = new Float32Array(cells);   // tinggi support di sel ini
    const zOf = new Float32Array(cells);     // ketinggian permukaan overhang yang ditopang
    const area = cell * cell;
    let contactArea = 0;
    for (let c = 0; c < cells; c++) {
      const a = start[c], b = start[c + 1];
      if (a === b) continue;
      let depth = 0, top = 0, lastZ = NaN, lastType = 0, first = true, widest = 0;
      for (let p = a; p < b; p++) {
        const h = order[p];
        const z = hz[h], type = ht[h];
        if (type === lastType && Math.abs(z - lastZ) < 1e-4) continue;
        lastZ = z; lastType = type;
        if (type < 0) {
          if (depth === 0) {
            const gap = z - top;
            if (first && z < 0.15) { contact[c] = 1; contactArea += area; }
            if (type === -2 && gap > profile.minSupportGap) {
              gapOf[c] += gap;
              if (gap > widest) { widest = gap; zOf[c] = z; }
            }
          }
          depth++;
        } else {
          depth = Math.max(0, depth - 1);
          if (depth === 0) top = z;
        }
        first = false;
      }
    }
    // Apakah kolom sel `c` berisi material pada ketinggian z (dipakai untuk mengecek tumpuan jembatan).
    const solidAt = (c, z) => {
      let depth = 0, lastZ = NaN, lastType = 0;
      for (let p = start[c]; p < start[c + 1]; p++) {
        const h = order[p];
        if (hz[h] > z) break;
        if (ht[h] === lastType && Math.abs(hz[h] - lastZ) < 1e-4) continue;
        lastZ = hz[h]; lastType = ht[h];
        depth = ht[h] < 0 ? depth + 1 : Math.max(0, depth - 1);
      }
      return depth > 0;
    };
    // Jembatan pendek yang datar dan bertumpu di kedua ujung tidak diberi support, seperti di slicer.
    const bridged = new Uint8Array(cells);
    const scan = (length, count, at) => {
      for (let line = 0; line < count; line++) {
        let k = 0;
        while (k < length) {
          const c0 = at(line, k);
          if (!gapOf[c0]) { k++; continue; }
          const z0 = zOf[c0];
          let end = k;
          while (end + 1 < length && gapOf[at(line, end + 1)] && Math.abs(zOf[at(line, end + 1)] - z0) < 0.3) end++;
          if ((end - k + 1) * cell <= profile.maxBridge && k > 0 && end + 1 < length
            && solidAt(at(line, k - 1), z0 + 0.1) && solidAt(at(line, end + 1), z0 + 0.1)) {
            for (let m = k; m <= end; m++) bridged[at(line, m)] = 1;
          }
          k = end + 1;
        }
      }
    };
    scan(nx, ny, (row, col) => row * nx + col);
    scan(ny, nx, (col, row) => row * nx + col);
    let columnVolume = 0, supportArea = 0, maxGap = 0, sideArea = 0, edge = 0;
    for (let c = 0; c < cells; c++) {
      if (bridged[c]) gapOf[c] = 0;
      if (!gapOf[c]) continue;
      columnVolume += gapOf[c] * area; supportArea += area;
      if (gapOf[c] > maxGap) maxGap = gapOf[c];
    }
    let perimeter = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      const around = [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, j > 0 ? c - nx : -1, j < ny - 1 ? c + nx : -1];
      if (contact[c]) for (const n of around) if (n < 0 || !contact[n]) perimeter += cell;
      if (gapOf[c]) for (const n of around) if (n < 0 || !gapOf[n]) { edge += cell; sideArea += gapOf[c] * cell; }
    }
    return { columnVolume, supportArea, contactArea, perimeter, maxGap, sideArea, edge, cell };
  }

  function cellSize(size, target, minimum) {
    return Math.max(minimum, Math.sqrt(Math.max(size[0] * size[1], 1) / target));
  }

  function fitsBed(size, bed = PRINTER.bed) {
    if (size[2] > bed[2]) return false;
    const [a, b] = [Math.max(size[0], size[1]), Math.min(size[0], size[1])];
    return (a <= bed[0] && b <= bed[1]) || (a + b) / Math.SQRT2 <= Math.min(bed[0], bed[1]);
  }

  function supportVolume(support, lh, profile) {
    const body = support.columnVolume + profile.supportMargin * support.sideArea;
    const roof = support.area + profile.supportMargin * support.edge;
    return body * profile.supportDensity + roof * profile.interfaceLayers * lh * profile.interfaceDensity;
  }

  function supportMaterial(ray, profile) {
    if (ray.supportArea < profile.minSupportArea) return 0;
    return supportVolume({ columnVolume: ray.columnVolume, sideArea: ray.sideArea, area: ray.supportArea, edge: ray.edge }, 0.2, profile);
  }

  function orientationScore(ray, size, profile) {
    const contactPenalty = ray.contactArea < 40 ? (40 - ray.contactArea) * 20 : 0;
    return supportMaterial(ray, profile) + contactPenalty + size[2] * 0.5 + (fitsBed(size) ? 0 : 1e9);
  }

  function needsBrim(contactArea, height) {
    if (contactArea <= 0) return false;
    return height / Math.sqrt(contactArea) > 4 || (contactArea < 80 && height > 10);
  }

  // Menganalisis model: pilih posisi cetak, hitung volume, dinding, support, dan alas.
  function analyze(src, options = {}) {
    const profile = Object.assign({}, PROFILE, options.profile);
    const scale = options.scale > 0 ? options.scale : 1;
    const progress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const flip = signedVolume(src) < 0;
    let rotation = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    let rotated = false;
    let candidates = 1;
    if (options.orientation !== 'file') {
      const dirs = candidateDirections(src, flip);
      candidates = dirs.length;
      let scratch = null;
      let best = null, original = null;
      dirs.forEach((d, index) => {
        progress((index + 1) / (dirs.length + 1), 'Mencari posisi cetak terbaik');
        const r = rotationToDown(d);
        const placed = place(src, r, scale, flip, scratch);
        scratch = placed.tris;
        const ray = raycast(placed.tris, placed.size, cellSize(placed.size, 30000, 0.5), profile);
        const score = orientationScore(ray, placed.size, profile);
        if (index === 0) original = { score, r };
        if (!best || score < best.score) best = { score, r, index };
      });
      // Posisi asli dari desainer dipertahankan bila selisihnya kecil.
      const keep = original.score <= best.score * 1.15 + 150;
      rotation = keep ? original.r : best.r;
      rotated = !keep && best.index !== 0;
    }
    progress(0.95, 'Menghitung berat dan support');
    const placed = place(src, rotation, scale, flip);
    const tris = placed.tris;
    const size = placed.size;
    const steepCos = Math.cos(profile.supportAngle * Math.PI / 180);
    const zGrid = buildGrid(tris, size, 2, cellSize(size, 250000, 0.2), steepCos);
    const ray = raycast(tris, size, zGrid.cell, profile, zGrid);
    // Tebal benda di tiap permukaan diukur dengan sinar sumbu X/Y/Z, agar dinding tipis dihitung padat.
    const grids = [
      buildGrid(tris, size, 0, cellSize([size[1], size[2]], 150000, 0.2), steepCos),
      buildGrid(tris, size, 1, cellSize([size[2], size[0]], 150000, 0.2), steepCos),
      zGrid,
    ];
    const wall = profile.wallLoops * profile.lineWidth;
    const shellRules = LAYERS.map((layer) => {
      const lh = Number(layer);
      return { layer, top: Math.max(profile.topLayers * lh, profile.topMin), bottom: Math.max(profile.bottomLayers * lh, profile.bottomMin), sum: 0 };
    });
    const flags = new Uint8Array(tris.length / 9);
    let area = 0, volume = 0;
    for (let i = 0, t = 0; i < tris.length; i += 9, t++) {
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
      const ux = tris[i + 3] - ax, uy = tris[i + 4] - ay, uz = tris[i + 5] - az;
      const vx = tris[i + 6] - ax, vy = tris[i + 7] - ay, vz = tris[i + 8] - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const len = Math.hypot(cx, cy, cz);
      if (!len) continue;
      const a = len / 2;
      area += a;
      volume += (ax * (tris[i + 4] * tris[i + 8] - tris[i + 5] * tris[i + 7]) - ay * (tris[i + 3] * tris[i + 8] - tris[i + 5] * tris[i + 6]) + az * (tris[i + 3] * tris[i + 7] - tris[i + 4] * tris[i + 6])) / 6;
      const n = [cx / len, cy / len, cz / len];
      const horizontal = Math.hypot(n[0], n[1]), vertical = Math.abs(n[2]);
      const axis = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= vertical ? 0 : Math.abs(n[1]) >= vertical ? 1 : 2;
      const p = [(tris[i] + tris[i + 3] + tris[i + 6]) / 3 - n[0] * 0.05, (tris[i + 1] + tris[i + 4] + tris[i + 7]) / 3 - n[1] * 0.05, (tris[i + 2] + tris[i + 5] + tris[i + 8]) / 3 - n[2] * 0.05];
      const g = grids[axis];
      const thick = solidRun(g, p[g.iu], p[g.iv], p[axis]) * Math.abs(n[axis]);
      const wallDepth = wall * Math.min(1, horizontal * profile.shellSlope);
      for (const rule of shellRules) {
        const depth = Math.max(wallDepth, (cz > 0 ? rule.top : rule.bottom) * vertical);
        rule.sum += a * (thick <= 2 * depth + profile.gapFill ? thick / 2 : depth);
      }
      if (-n[2] > steepCos && p[2] > profile.minSupportGap) flags[t] = 1;
    }
    volume = Math.abs(volume);
    const open = openEdges(tris);
    const maxDim = Math.max(...size);
    const warnings = [];
    if (!fitsBed(size)) warnings.push('too-big');
    if (maxDim < 5) warnings.push('tiny');
    if (open > 0) warnings.push('open');
    if (volume < 1) warnings.push('no-volume');
    const shell = {};
    for (const rule of shellRules) shell[rule.layer] = rule.sum;
    const supportNeeded = ray.supportArea >= profile.minSupportArea;
    const geometry = {
      triangles: tris.length / 9,
      size,
      volume,
      area,
      shell,
      support: { needed: supportNeeded, area: ray.supportArea, columnVolume: ray.columnVolume, sideArea: ray.sideArea, edge: ray.edge, maxGap: ray.maxGap },
      contact: { area: ray.contactArea, perimeter: ray.perimeter },
      brim: needsBrim(ray.contactArea, size[2]),
      orientation: { mode: options.orientation === 'file' ? 'file' : 'auto', rotated, candidates },
      scale,
      fitsBed: fitsBed(size),
      openEdges: open,
      warnings,
    };
    progress(1, 'Selesai');
    return { geometry, positions: tris, flags };
  }

  // ---------- Harga ----------

  function estimate(geometry, options = {}, overrides) {
    const profile = Object.assign({}, PROFILE, overrides);
    const layer = PRICE_PER_GRAM[options.layer] ? options.layer : '0.20';
    const material = MATERIALS[options.material] ? options.material : 'PLA';
    const qty = Math.max(1, Math.min(500, Math.floor(Number(options.qty)) || 1));
    const lh = Number(layer);
    const density = MATERIALS[material].density;
    const volume = geometry.volume;
    const shell = Math.min(geometry.shell[layer] || 0, volume);
    const modelVolume = shell + (volume - shell) * profile.infill * profile.infillFactor;
    const supportMm3 = geometry.support.needed ? supportVolume(geometry.support, lh, profile) : 0;
    const brimVolume = geometry.brim ? geometry.contact.perimeter * profile.brimWidth * lh : 0;
    const totalVolume = (modelVolume + supportMm3 + brimVolume) * profile.calibration;
    const toGrams = (mm3) => mm3 / 1000 * density * profile.calibration;
    const grams = totalVolume / 1000 * density;
    const gramsRounded = Math.max(1, Math.ceil(grams));
    const pricePerGram = PRICE_PER_GRAM[layer];
    const layers = Math.max(1, Math.ceil(geometry.size[2] / lh));
    const flow = profile.flowRate * Math.pow(lh / 0.2, 0.8);
    const seconds = totalVolume / flow + layers * profile.layerSeconds + profile.startSeconds;
    const unitPrice = gramsRounded * pricePerGram;
    return {
      layer, material, qty, pricePerGram, layers,
      grams, gramsRounded,
      modelGrams: toGrams(modelVolume), supportGrams: toGrams(supportMm3), brimGrams: toGrams(brimVolume),
      infillPercent: Math.round(profile.infill * 100), walls: profile.wallLoops,
      seconds, unitPrice, total: unitPrice * qty,
      low: Math.max(1, Math.ceil(grams * (1 - profile.tolerance))) * pricePerGram * qty,
      high: Math.ceil(grams * (1 + profile.tolerance)) * pricePerGram * qty,
    };
  }

  // ---------- Format teks ----------

  const rupiah = (amount) => `Rp${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
  const decimal = (value, digits = 0) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  // Skala terbesar (persen) agar ukuran saat ini muat di area cetak, dengan sisa 1% di tepi.
  function scaleToFit(size, scalePercent, bed = PRINTER.bed) {
    if (fitsBed(size, bed)) return scalePercent;
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fitsBed(size.map((v) => v * mid), bed)) lo = mid; else hi = mid;
    }
    return Math.max(1, Math.floor(scalePercent * lo * 0.99 * 10) / 10);
  }

  // Skala (persen) agar sisi terpanjang model menjadi targetMm. Sisi terpanjang tidak bergantung pada posisi cetak.
  function scaleForLongestSide(size, scalePercent, targetMm) {
    const longest = Math.max(...size);
    const target = Number(targetMm);
    if (!(longest > 0) || !(target > 0) || !(scalePercent > 0)) return null;
    return Math.min(10000, Math.max(1, Math.round((scalePercent * target / longest) * 100) / 100));
  }

  const percentText = (value) => decimal(value, Number.isInteger(value) ? 0 : Number.isInteger(Math.round(value * 100) / 10) ? 1 : 2);

  function duration(seconds) {
    const minutes = Math.max(1, Math.round(seconds / 60 / 5) * 5);
    const h = Math.floor(minutes / 60), m = minutes % 60;
    if (!h) return `${m} menit`;
    return m ? `${h} jam ${m} menit` : `${h} jam`;
  }
  function dimensions(size) {
    return size.map((v) => decimal(v, v < 10 ? 1 : 0)).join(' × ') + ' mm';
  }
  const layerLabel = (layer) => `${decimal(Number(layer), 2)} mm`;

  function message({ fileName, geometry, result, scalePercent }) {
    const lines = [
      'Halo Kak, saya ingin pesan cetak 3D dari file.',
      '',
      `File: ${String(fileName || '-').slice(0, 120)}`,
      `Ukuran: ${dimensions(geometry.size)}${scalePercent && scalePercent !== 100 ? ` (skala ${percentText(scalePercent)}%)` : ''}`,
      `Bahan: ${result.material}`,
      `Layer: ${layerLabel(result.layer)}`,
      `Jumlah: ${result.qty} pcs`,
      `Perkiraan web: ±${result.gramsRounded} g/pcs, support ${geometry.support.needed ? 'perlu' : 'tidak perlu'}, waktu cetak ±${duration(result.seconds)}/pcs`,
      `Perkiraan biaya: ${rupiah(result.total)} (kisaran ${rupiah(result.low)}–${rupiah(result.high)})`,
      '',
      'File-nya saya kirim setelah pesan ini. Mohon dicek harga pasti dan waktu pengerjaannya. Terima kasih.',
    ];
    return lines.join('\n');
  }

  return {
    PRICE_PER_GRAM, LAYERS, MATERIALS, PRINTER, PROFILE, MAX_FILE_BYTES,
    parseFile, parseSTL, parseOBJ, parse3MF, unzip, parseModelXml, combine,
    signedVolume, openEdges, candidateDirections, rotationToDown, place, raycast, fitsBed, scaleToFit, scaleForLongestSide, needsBrim,
    analyze, estimate, rupiah, decimal, percentText, duration, dimensions, layerLabel, message,
  };
});
