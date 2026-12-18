// Pratinjau 3D ringan berbasis WebGL untuk kalkulator cetak 3D (tanpa library).
// Sumbu Z ke atas, bed di z = 0, model sudah ditaruh di tengah bed oleh cetak-3d-core.js.
(function (root) {
  'use strict';

  const VERT = 'attribute vec3 aPos;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uMvp;varying vec3 vNormal;varying vec4 vColor;'
    + 'void main(){vNormal=aNormal;vColor=aColor;gl_Position=uMvp*vec4(aPos,1.0);}';
  const FRAG = 'precision mediump float;varying vec3 vNormal;varying vec4 vColor;uniform vec3 uKey;uniform vec3 uFill;uniform float uLit;'
    + 'void main(){vec3 n=normalize(gl_FrontFacing?vNormal:-vNormal);float k=max(dot(n,uKey),0.0);float f=max(dot(n,uFill),0.0);float s=0.5+0.5*n.z;'
    + 'vec3 c=vColor.rgb*(0.36+0.5*k+0.14*f+0.1*s);vec3 g=vColor.rgb*(0.82+0.18*max(k,f));'
    + 'gl_FragColor=vec4(mix(vColor.rgb,mix(c,g,vColor.a),uLit),1.0);}';
  const MODEL = [0.88, 0.91, 0.93];
  const OVERHANG = [1, 0.48, 0];
  const PLATE = [0.965, 0.984, 0.996];
  const GRID = [0.8, 0.89, 0.94];
  const EDGE = [0.5, 0.71, 0.82];

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(eye, target, up) {
    const z = unit(sub(eye, target)), x = unit(cross(up, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  }
  function multiply(a, b) {
    const out = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return out;
  }

  function create(canvas, options = {}) {
    const bed = options.bed || [260, 260];
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const loc = {
      pos: gl.getAttribLocation(program, 'aPos'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor'),
      mvp: gl.getUniformLocation(program, 'uMvp'), key: gl.getUniformLocation(program, 'uKey'), fill: gl.getUniformLocation(program, 'uFill'), lit: gl.getUniformLocation(program, 'uLit'),
    };
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // options.plate = false menyembunyikan bed; options.view mengatur sudut awal; options.spin = false mematikan putaran otomatis;
    // options.wheelZoom = 'modifier' membuat zoom lewat scroll butuh Ctrl/Cmd.
    const showPlate = options.plate !== false;
    const home = { azimuth: -0.9, elevation: 0.5, zoom: 1.08, ...(options.view || {}) };
    const view = { azimuth: home.azimuth, elevation: home.elevation, distance: 200, target: [0, 0, 10], radius: 50 };
    let model = null, plate = null, lines = null, frame = 0, spin = !reduce && options.spin !== false, last = 0, mvp = null;

    function buffer(data) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    }
    function release(part) {
      if (!part) return;
      for (const b of [part.pos, part.normal, part.color]) if (b) gl.deleteBuffer(b);
    }

    function buildScene(size) {
      release(plate); release(lines);
      const maxDim = Math.max(size[0], size[1], 1);
      const step = [1, 2, 5, 10, 20, 50].find((s) => s >= maxDim / 6) || 50;
      const hx = bed[0] / 2, hy = bed[1] / 2;
      plate = { pos: buffer(new Float32Array([-hx, -hy, -0.02, hx, -hy, -0.02, hx, hy, -0.02, -hx, -hy, -0.02, hx, hy, -0.02, -hx, hy, -0.02])), count: 6 };
      const v = [], c = [];
      const line = (x0, y0, x1, y1, color) => { v.push(x0, y0, 0, x1, y1, 0); c.push(...color, 0, ...color, 0); };
      for (let x = -Math.floor(hx / step) * step; x <= hx; x += step) line(x, -hy, x, hy, GRID);
      for (let y = -Math.floor(hy / step) * step; y <= hy; y += step) line(-hx, y, hx, y, GRID);
      line(-hx, -hy, hx, -hy, EDGE); line(hx, -hy, hx, hy, EDGE); line(hx, hy, -hx, hy, EDGE); line(-hx, hy, -hx, -hy, EDGE);
      lines = { pos: buffer(new Float32Array(v)), color: buffer(new Float32Array(c)), count: v.length / 3 };
    }

    // extra.colors: warna RGB per segitiga (Uint8Array); extra.keepView: sudut kamera tidak direset.
    function setModel(positions, flags, size, extra = {}) {
      const keep = Boolean(extra.keepView && model);
      release(model);
      const n = positions.length / 9;
      const normals = new Int8Array(n * 9);
      const colors = new Uint8Array(n * 12);
      for (let t = 0, i = 0; t < n; t++, i += 9) {
        const ux = positions[i + 3] - positions[i], uy = positions[i + 4] - positions[i + 1], uz = positions[i + 5] - positions[i + 2];
        const vx = positions[i + 6] - positions[i], vy = positions[i + 7] - positions[i + 1], vz = positions[i + 8] - positions[i + 2];
        const nn = unit([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
        const glow = flags && flags[t] ? 255 : 0;
        const col = extra.colors ? [extra.colors[t * 3] / 255, extra.colors[t * 3 + 1] / 255, extra.colors[t * 3 + 2] / 255] : glow ? OVERHANG : MODEL;
        for (let k = 0; k < 3; k++) {
          normals[i + k * 3] = Math.round(nn[0] * 127); normals[i + k * 3 + 1] = Math.round(nn[1] * 127); normals[i + k * 3 + 2] = Math.round(nn[2] * 127);
          const o = t * 12 + k * 4;
          colors[o] = col[0] * 255; colors[o + 1] = col[1] * 255; colors[o + 2] = col[2] * 255; colors[o + 3] = glow;
        }
      }
      model = { pos: buffer(positions), normal: buffer(normals), color: buffer(colors), count: n * 3 };
      if (showPlate) buildScene(size);
      const radius = Math.max(0.5 * Math.hypot(size[0], size[1], size[2]), 2);
      view.target = [0, 0, size[2] / 2];
      if (keep) { view.distance *= radius / view.radius; view.radius = radius; request(); return; }
      view.radius = radius;
      reset();
    }

    function reset() {
      view.azimuth = home.azimuth; view.elevation = home.elevation;
      view.distance = view.radius / Math.sin(Math.PI / 9) * home.zoom;
      request();
    }

    function resize() {
      const ratio = Math.min(root.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    function draw(time) {
      frame = 0;
      if (spin && model) {
        view.azimuth += Math.min(0.05, (time - (last || time)) / 1000) * 0.35;
        last = time;
      }
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!model) return;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(program);
      const ce = Math.cos(view.elevation), se = Math.sin(view.elevation);
      const dir = [ce * Math.cos(view.azimuth), ce * Math.sin(view.azimuth), se];
      const eye = [view.target[0] + dir[0] * view.distance, view.target[1] + dir[1] * view.distance, view.target[2] + dir[2] * view.distance];
      const proj = perspective(Math.PI / 4.5, canvas.width / canvas.height, view.distance / 200, view.distance * 4 + view.radius * 4 + 400);
      mvp = multiply(proj, lookAt(eye, view.target, [0, 0, 1]));
      gl.uniformMatrix4fv(loc.mvp, false, new Float32Array(mvp));
      const right = unit(cross(dir, [0, 0, 1]));
      gl.uniform3fv(loc.key, unit([dir[0] + 0.7 * right[0], dir[1] + 0.7 * right[1], dir[2] + 0.35]));
      gl.uniform3fv(loc.fill, unit([-dir[0] - 0.4 * right[0], -dir[1] - 0.4 * right[1], 0.3]));

      gl.uniform1f(loc.lit, 0);
      gl.disableVertexAttribArray(loc.normal);
      gl.vertexAttrib3f(loc.normal, 0, 0, 1);
      gl.disableVertexAttribArray(loc.color);
      gl.vertexAttrib4f(loc.color, PLATE[0], PLATE[1], PLATE[2], 0);
      gl.enableVertexAttribArray(loc.pos);
      // Dilihat dari bawah bed, plat disembunyikan agar sisi bawah model (area support) terlihat.
      if (showPlate && eye[2] >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, plate.pos);
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, plate.count);
        gl.bindBuffer(gl.ARRAY_BUFFER, lines.pos);
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, lines.color);
        gl.enableVertexAttribArray(loc.color);
        gl.vertexAttribPointer(loc.color, 4, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, lines.count);
      }
      gl.enableVertexAttribArray(loc.color);

      gl.uniform1f(loc.lit, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, model.pos);
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, model.normal);
      gl.enableVertexAttribArray(loc.normal);
      gl.vertexAttribPointer(loc.normal, 3, gl.BYTE, true, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, model.color);
      gl.vertexAttribPointer(loc.color, 4, gl.UNSIGNED_BYTE, true, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, model.count);
      if (spin) request();
    }
    function request() { if (!frame) frame = requestAnimationFrame(draw); }
    function stopSpin() { spin = false; }

    const pointers = new Map();
    let pinch = 0;
    canvas.addEventListener('pointerdown', (event) => {
      stopSpin();
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      const prev = pointers.get(event.pointerId);
      if (!prev) return;
      const now = [event.clientX, event.clientY];
      pointers.set(event.pointerId, now);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) view.distance = Math.min(view.radius * 20, Math.max(view.radius * 0.6, view.distance * pinch / d));
        pinch = d;
      } else {
        view.azimuth -= (now[0] - prev[0]) * 0.008;
        view.elevation = Math.min(1.5, Math.max(-1.2, view.elevation + (now[1] - prev[1]) * 0.008));
      }
      request();
    });
    const end = (event) => { pointers.delete(event.pointerId); if (pointers.size < 2) pinch = 0; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (event) => {
      if (!model) return;
      // options.wheelZoom = 'modifier': scroll biasa tetap menggulir halaman, zoom hanya dengan Ctrl/Cmd.
      if (options.wheelZoom === 'modifier' && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      stopSpin();
      view.distance = Math.min(view.radius * 20, Math.max(view.radius * 0.6, view.distance * Math.exp(event.deltaY * 0.0012)));
      request();
    }, { passive: false });
    canvas.addEventListener('dblclick', () => { stopSpin(); reset(); });
    canvas.addEventListener('keydown', (event) => {
      const moves = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
      if (moves[event.key]) {
        view.azimuth += moves[event.key][0];
        view.elevation = Math.min(1.5, Math.max(-1.2, view.elevation + moves[event.key][1]));
      } else if (event.key === '+' || event.key === '=') view.distance = Math.max(view.radius * 0.6, view.distance * 0.85);
      else if (event.key === '-') view.distance = Math.min(view.radius * 20, view.distance / 0.85);
      else return;
      event.preventDefault();
      stopSpin();
      request();
    });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => request()) : null;
    if (observer) observer.observe(canvas);
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());

    // Posisi layar (px CSS relatif kanvas) dari titik model, untuk memilih objek dengan klik.
    function project(point) {
      if (!mvp) return null;
      const x = point[0], y = point[1], z = point[2];
      const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12], cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
      const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
      if (cw <= 0) return null;
      return [(cx / cw * 0.5 + 0.5) * canvas.clientWidth, (0.5 - cy / cw * 0.5) * canvas.clientHeight];
    }

    return {
      setModel,
      project,
      reset() { stopSpin(); reset(); },
      clear() { release(model); model = null; request(); },
      destroy() { if (observer) observer.disconnect(); release(model); release(plate); release(lines); },
    };
  }

  root.CetakinViewer = { create };
})(window);
