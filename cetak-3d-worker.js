// Worker untuk membaca dan menganalisis file 3D tanpa membuat halaman macet.
// Model terakhir disimpan di sini agar ganti skala/posisi tidak perlu membaca ulang file.
/* global importScripts, CetakinPrint */
importScripts('./cetak-3d-core.js?v=20261203');

let mesh = null;

self.onmessage = async (event) => {
  const message = event.data || {};
  const id = message.id;
  const progress = (value, label) => self.postMessage({ type: 'progress', id, value, label });
  try {
    if (message.type === 'load') {
      progress(0.02, 'Membaca file');
      mesh = await CetakinPrint.parseFile(message.buffer, message.name);
      self.postMessage({ type: 'loaded', id, format: mesh.format, triangles: mesh.triangles });
    }
    if (message.type === 'load' || message.type === 'analyze') {
      if (!mesh) throw new Error('Pilih file 3D dulu.');
      const result = CetakinPrint.analyze(mesh.tris, { scale: message.scale, orientation: message.orientation, onProgress: progress });
      self.postMessage({ type: 'result', id, geometry: result.geometry, positions: result.positions, flags: result.flags }, [result.positions.buffer, result.flags.buffer]);
    }
  } catch (error) {
    self.postMessage({ type: 'error', id, message: error && error.message ? error.message : 'File tidak bisa dibaca.' });
  }
};
