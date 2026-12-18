(() => {
  'use strict';
  const core = window.CetakinPrint;
  if (!core) return;
  // Harga per gram ada di cetak-3d-core.js (PRICE_PER_GRAM). Ubah bersama tabel di cetak-3d.html.
  const PRICE_PER_GRAM = core.PRICE_PER_GRAM;
  const money = core.rupiah;
  const $ = (selector) => document.querySelector(selector);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Angka hasil bergerak singkat ke nilai baru agar perubahan terasa, tanpa mengganggu.
  function counter(node) {
    let shown = 0; let frame = 0;
    return (target) => {
      cancelAnimationFrame(frame);
      if (reduce || !shown) { shown = target; node.textContent = money(target); return; }
      const from = shown; const start = performance.now(); const duration = 350;
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        shown = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
        node.textContent = money(shown);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
  }

  const calc = $('#print-calc');
  if (calc) {
    const result = $('#calc-result');
    const animate = counter(result.querySelector('strong'));
    const render = () => {
      const gram = Number($('#calc-gram').value);
      const qty = Number($('#calc-qty').value);
      const layer = $('#calc-layer').value;
      const price = PRICE_PER_GRAM[layer];
      const strong = result.querySelector('strong');
      const detail = result.querySelector('small');
      const validGram = Number.isFinite(gram) && gram > 0 && gram <= 5000;
      const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 500;
      $('#calc-gram').setAttribute('aria-invalid', String(!validGram));
      $('#calc-qty').setAttribute('aria-invalid', String(!validQty));
      if (!validGram || !validQty || !price) {
        strong.textContent = '-';
        detail.textContent = 'Isi berat 1–5.000 gram dan jumlah 1–500 pcs.';
        return;
      }
      animate(Math.ceil(gram) * price * qty);
      detail.textContent = `${Math.ceil(gram)} g × ${money(price)} × ${qty} pcs`;
    };
    calc.addEventListener('input', render);
    calc.addEventListener('submit', (event) => event.preventDefault());
    render();
  }

  // ---------- Cek harga dari file 3D ----------
  const stage = $('#check-stage');
  const form = $('#check-form');
  if (stage && form) {
    const input = $('#model-file');
    const output = $('#check-result');
    const animate = counter(output.querySelector('strong'));
    const send = $('#check-send');
    const warnings = $('#check-warnings');
    const spec = (name) => document.querySelector(`[data-spec="${name}"]`);
    const state = { file: null, geometry: null, request: 0, mesh: null };
    let viewer = null;
    try { viewer = window.CetakinViewer ? window.CetakinViewer.create($('#model-view'), { bed: core.PRINTER.bed }) : null; } catch (error) { viewer = null; }
    if (!viewer) stage.classList.add('no-webgl');

    let worker = null;
    const pending = new Map();
    try {
      worker = new Worker('./cetak-3d-worker.js?v=20261218');
      worker.onmessage = (event) => {
        const message = event.data;
        const job = pending.get(message.id);
        if (!job) return;
        if (message.type === 'progress') { if (message.id === state.request) progress(message.value, message.label); return; }
        if (message.type === 'loaded') return;
        pending.delete(message.id);
        if (message.type === 'result') job.resolve(message);
        else job.reject(new Error(message.message));
      };
      worker.onerror = () => {
        // Worker gagal dimuat: hitung di halaman ini saja.
        worker = null;
        for (const [id, job] of pending) { pending.delete(id); job.fallback(); }
      };
    } catch (error) { worker = null; }

    const value = (name) => form.elements[name] && form.elements[name].value;
    const scalePercent = () => {
      const n = Number(value('scale'));
      return Number.isFinite(n) && n >= 1 && n <= 10000 ? n : 100;
    };
    const options = () => ({ scale: scalePercent() / 100, orientation: value('orientation') === 'file' ? 'file' : 'auto' });

    function progress(amount, label) {
      $('#check-progress-bar').style.width = `${Math.round(Math.min(1, Math.max(0.03, amount)) * 100)}%`;
      if (label) $('#check-progress-label').textContent = `${label}…`;
    }
    const pause = () => new Promise((resolve) => setTimeout(resolve, 30));

    async function runHere(message) {
      if (message.type === 'load' || !state.mesh) {
        progress(0.1, 'Membaca file');
        await pause();
        state.mesh = await core.parseFile(await state.file.arrayBuffer(), state.file.name);
      }
      progress(0.4, 'Menghitung berat dan support');
      await pause();
      const result = core.analyze(state.mesh.tris, { scale: message.scale, orientation: message.orientation });
      return { geometry: result.geometry, positions: result.positions, flags: result.flags };
    }

    function run(message, transfer) {
      const id = ++state.request;
      return new Promise((resolve, reject) => {
        const fallback = () => runHere(message).then(resolve, reject);
        if (!worker) { fallback(); return; }
        pending.set(id, { resolve, reject, fallback: () => { if (message.type === 'analyze') message.type = 'load'; fallback(); } });
        worker.postMessage(Object.assign({ id }, message), transfer || []);
      }).then((result) => ({ id, result }));
    }

    function setState(name) { stage.dataset.state = name; }
    function showError(text) {
      $('#check-error-text').textContent = text;
      setState('error');
      state.geometry = null;
      if (viewer) viewer.clear();
      renderEstimate();
    }

    async function analyze(message, transfer) {
      setState(state.geometry ? 'busy' : 'loading');
      progress(0.03, message.type === 'load' ? 'Membaca file' : 'Menghitung ulang');
      try {
        const { id, result } = await run(Object.assign(message, options()), transfer);
        if (id !== state.request) return;
        state.geometry = result.geometry;
        if (viewer) viewer.setModel(result.positions, result.flags, result.geometry.size);
        setState('ready');
        renderEstimate();
      } catch (error) {
        showError(error && error.message ? error.message : 'File tidak bisa dibaca.');
      }
    }

    async function openFile(file) {
      if (!file) return;
      const ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [])[1];
      if (!/^(stl|3mf|obj)$/i.test(ext || '')) { showError('Format ini belum bisa dihitung. Pakai file STL, 3MF, atau OBJ, atau kirim saja lewat WhatsApp.'); return; }
      if (file.size > core.MAX_FILE_BYTES) { showError('File lebih dari 200 MB. Kirim lewat WhatsApp saja, nanti kami cek.'); return; }
      state.file = file;
      state.mesh = null;
      state.geometry = null;
      form.elements.scale.value = 100;
      form.elements.longest.value = '';
      form.elements.orientation.value = 'auto';
      $('#file-name').textContent = file.name;
      $('#file-name').title = file.name;
      const buffer = await file.arrayBuffer();
      analyze({ type: 'load', buffer, name: file.name }, [buffer]);
    }

    const WARNINGS = {
      'too-big': 'Ukurannya melebihi area cetak 26 × 26 × 26 cm. Model perlu diperkecil atau dipotong jadi beberapa bagian. Tanyakan ke admin.',
      open: 'File tampak bolong atau tidak rapat, jadi beratnya bisa meleset. Admin akan memeriksa file ini.',
      'no-volume': 'Volume model hampir nol. Pastikan file berisi benda padat, bukan permukaan tipis.',
    };
    function setScale(percent) {
      form.elements.scale.value = percent;
      form.elements.scale.setAttribute('aria-invalid', 'false');
      form.querySelector('.check-more').open = true;
      analyze({ type: 'analyze' });
    }

    function renderWarnings(geometry) {
      warnings.textContent = '';
      const items = geometry ? geometry.warnings : [];
      for (const code of items) {
        const li = document.createElement('li');
        if (code === 'tiny') {
          li.textContent = 'Model sangat kecil (di bawah 5 mm). Kalau file dibuat dalam cm atau inci, ubah skalanya:';
          const wrap = document.createElement('div');
          for (const [label, percent] of [['Satuan cm (×10)', 1000], ['Satuan inci (×25,4)', 2540]]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', () => setScale(percent));
            wrap.append(button);
          }
          li.append(wrap);
        } else if (code === 'too-big') {
          li.textContent = WARNINGS[code];
          const fit = core.scaleToFit(geometry.size, scalePercent());
          const wrap = document.createElement('div');
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = `Perkecil agar muat (skala ${core.percentText(fit)}%)`;
          button.addEventListener('click', () => setScale(fit));
          wrap.append(button);
          li.append(wrap);
        } else if (WARNINGS[code]) li.textContent = WARNINGS[code];
        else continue;
        warnings.append(li);
      }
      warnings.hidden = !warnings.children.length;
    }

    function renderEstimate() {
      const strong = output.querySelector('strong');
      const detail = output.querySelector('small');
      const geometry = state.geometry;
      renderWarnings(geometry);
      if (!geometry) {
        strong.textContent = '-';
        detail.textContent = 'Taruh file dulu untuk melihat harganya.';
        for (const name of ['weight', 'time', 'size']) spec(name).textContent = '-';
        send.setAttribute('aria-disabled', 'true');
        send.href = window.CetakinContact ? window.CetakinContact.url(window.CetakinContact.messages.custom) : send.href;
        return;
      }
      const qtyInput = form.elements.qty;
      const qty = Math.floor(Number(qtyInput.value));
      const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 500;
      qtyInput.setAttribute('aria-invalid', String(!validQty));
      const result = core.estimate(geometry, { layer: value('layer'), material: value('material'), qty: validQty ? qty : 1 });
      animate(result.total);
      detail.textContent = `±${result.gramsRounded} g × ${money(result.pricePerGram)} × ${result.qty} pcs · kisaran ${money(result.low)}–${money(result.high)}`;
      spec('weight').textContent = result.supportGrams >= 0.5
        ? `±${result.gramsRounded} g/pcs (support ${core.decimal(result.supportGrams, result.supportGrams < 10 ? 1 : 0)} g)`
        : `±${result.gramsRounded} g/pcs`;
      spec('time').textContent = `±${core.duration(result.seconds)}/pcs`;
      spec('size').textContent = core.dimensions(geometry.size);
      const longest = form.elements.longest;
      if (document.activeElement !== longest) longest.value = String(Math.round(Math.max(...geometry.size) * 10) / 10);
      spec('support').textContent = geometry.support.needed ? 'Aktif otomatis' : 'Tidak perlu';
      $('#stage-legend').classList.toggle('has-support', geometry.support.needed);
      $('#stage-legend-text').textContent = geometry.support.needed
        ? 'Oranye = bagian yang ditopang support. Putar ke bawah untuk melihatnya.'
        : 'Geser untuk memutar, scroll untuk zoom';
      spec('orientation').textContent = geometry.orientation.mode === 'file' ? 'Sesuai file' : geometry.orientation.rotated ? 'Diputar agar support minimal' : 'Sesuai file (sudah pas)';
      spec('infill').textContent = `${result.walls} garis · ${result.infillPercent}%${geometry.brim ? ' · brim' : ''}`;
      send.removeAttribute('aria-disabled');
      if (window.CetakinContact) {
        send.href = window.CetakinContact.url(core.message({ fileName: state.file && state.file.name, geometry, result, scalePercent: scalePercent() }));
      }
    }

    input.addEventListener('change', () => { openFile(input.files[0]); input.value = ''; });
    ['dragenter', 'dragover'].forEach((type) => stage.addEventListener(type, (event) => {
      if (!event.dataTransfer || ![...event.dataTransfer.types].includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      stage.classList.add('is-dragging');
    }));
    stage.addEventListener('dragleave', (event) => { if (!stage.contains(event.relatedTarget)) stage.classList.remove('is-dragging'); });
    stage.addEventListener('drop', (event) => {
      event.preventDefault();
      stage.classList.remove('is-dragging');
      if (event.dataTransfer && event.dataTransfer.files.length) openFile(event.dataTransfer.files[0]);
    });

    let timer = 0;
    form.addEventListener('input', (event) => {
      const name = event.target.name;
      if (name === 'scale') {
        clearTimeout(timer);
        const n = Number(event.target.value);
        event.target.setAttribute('aria-invalid', String(!(n >= 1 && n <= 10000)));
        if (state.file && n >= 1 && n <= 10000) timer = setTimeout(() => analyze({ type: 'analyze' }), 450);
      } else if (name === 'longest') {
        // Dihitung saat isian selesai diubah (event change), bukan setiap ketikan.
      } else if (name === 'orientation') {
        if (state.file) analyze({ type: 'analyze' });
      } else renderEstimate();
    });
    form.elements.longest.addEventListener('change', () => {
      const field = form.elements.longest;
      const next = state.geometry && core.scaleForLongestSide(state.geometry.size, scalePercent(), field.value);
      field.setAttribute('aria-invalid', String(!next));
      if (next) setScale(next);
    });
    form.addEventListener('submit', (event) => event.preventDefault());
    renderEstimate();
  }

  const brief = $('#print-brief');
  const sendBrief = $('#brief-send');
  if (brief && sendBrief && window.CetakinContact) {
    const field = (name) => (brief.elements[name]?.value || '').trim();
    const update = () => {
      const qty = Math.max(1, Math.min(500, Math.floor(Number(field('qty'))) || 1));
      const lines = [
        'Halo Kak, saya ingin pesan jasa cetak 3D di Cetakin.',
        '',
        `Yang mau dicetak: ${field('item') || '-'}`,
        `File 3D: ${brief.querySelector('input[name="file"]:checked')?.value || '-'}`,
        `Bahan: ${field('material')}`,
        `Layer: ${field('layer')}`,
        `Ukuran perkiraan: ${field('size') || '-'}`,
        `Jumlah: ${qty} pcs`,
        `Warna: ${field('color') || '-'}`,
        `Target selesai: ${field('deadline') || '-'}`,
      ];
      if (field('note')) lines.push(`Catatan: ${field('note')}`);
      lines.push('', 'File/foto/sketsa saya lampirkan setelah pesan ini. Mohon info harga pasti dan estimasi waktunya. Terima kasih.');
      sendBrief.href = window.CetakinContact.url(lines.join('\n'));
    };
    brief.addEventListener('input', update);
    brief.addEventListener('change', update);
    brief.addEventListener('submit', (event) => event.preventDefault());
    update();
  }
})();
