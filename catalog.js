(() => {
  'use strict';
  const core = window.CetakinCatalog;
  const config = window.CETAKIN_CONFIG.catalog;
  const apiUrl = (config.apiUrl || '').trim();
  const page = document.body.dataset.page;
  const type = document.body.dataset.catalogType;
  const $ = (selector) => document.querySelector(selector);
  const state = { products: [], demo: !apiUrl, valid: false, loading: false, loadedAt: 0, attemptedAt: 0 };
  const PAGE_SIZE = 12;
  let limit = PAGE_SIZE;
  let currentProduct = null;
  const status = $('#data-status');
  // Baris status hanya terlihat bila ada masalah atau mode contoh; saat normal cukup untuk pembaca layar.
  const showStatus = (visible) => status.parentElement?.classList?.toggle('is-ok', !visible);
  const retry = $('#retry-data');
  $('#demo-notice').hidden = !state.demo;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function imageFor(product, lazy = true) {
    const image = el('img');
    image.src = product.image; image.alt = product.name;
    image.width = 640; image.height = 480;
    image.loading = lazy ? 'lazy' : 'eager'; image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.src = './assets/catalog/placeholder.svg'; }, { once: true });
    return image;
  }
  function card(product) {
    const unit = core.normalizeUnit(product.unit);
    const decimalAllowed = core.isDecimalUnit(unit);
    const maxOrderable = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
    const orderable = decimalAllowed ? maxOrderable >= 0.01 : maxOrderable >= 1;
    const article = el('article', 'catalog-card');
    const link = el('a', 'catalog-card-link');
    link.href = `./produk.html?id=${encodeURIComponent(product.id)}`;
    const visual = el('div', 'catalog-card-visual');
    visual.append(imageFor(product));
    if (state.demo) visual.append(el('span', 'image-label', 'ILUSTRASI CONTOH'));
    const body = el('div', 'catalog-card-body');
    const group = el('p', 'card-group', product.group);
    if (window.CetakinGuideCore?.forProduct(product)) group.append(el('span', 'card-guide-badge', 'Ada panduan'));
    const name = el('h2', 'card-name', core.displayName(product.name));
    name.title = product.name;
    body.append(group, name);
    const row = el('div', 'card-price-row');
    const priceText = unit !== 'pcs' ? `${core.money(product.price)} / ${unit}` : core.money(product.price);
    const stockText = orderable ? `${core.formatQty(product.stock)}${unit !== 'pcs' ? ` ${unit}` : ''} tersedia` : 'Habis';
    row.append(el('strong', '', priceText), el('span', `stock-dot ${orderable ? '' : 'sold-out'}`, stockText));
    body.append(row);
    link.append(visual, body); article.append(link);
    const add = el('button', 'card-add', orderable ? '+ Keranjang' : 'Stok habis');
    add.type = 'button';
    add.disabled = !orderable;
    add.setAttribute('aria-label', orderable ? `Tambahkan ${product.name} ke keranjang` : `${product.name} stok habis`);
    add.addEventListener('click', () => addToCart(product.id, decimalAllowed ? Math.min(1, maxOrderable) : 1));
    article.append(add);
    return article;
  }

  async function fetchProducts(source) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), config.timeoutMs || 12000);
    try {
      const response = await fetch(source, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      if (text.length > 5000000) throw new Error('Katalog melebihi batas ukuran.');
      return core.productsFromCSV(text);
    } finally {
      clearTimeout(timeout);
    }
  }

  // The API (database managed from the admin portal) is the only real source.
  // If it fails, show the error and keep previous data instead of switching to stale or demo data.
  async function readCatalog() {
    if (!apiUrl) return { products: await fetchProducts(config.demoUrl), mode: 'demo' };
    return { products: await fetchProducts(apiUrl), mode: 'api' };
  }

  async function loadCatalog() {
    if (state.loading) return;
    state.loading = true; state.attemptedAt = Date.now();
    retry.hidden = true;
    status.textContent = state.loadedAt ? 'Memperbarui katalog…' : 'Memuat katalog…';
    if (page === 'product') updatePurchase();
    try {
      const { products, mode } = await readCatalog();
      state.products = products;
      state.demo = mode === 'demo';
      $('#demo-notice').hidden = !state.demo;
      showStatus(state.demo);
      state.valid = true; state.loadedAt = Date.now();
      status.textContent = state.demo ? 'Mode contoh · harga dan stok belum mewakili produk yang dijual.' : `Data dimuat pukul ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(state.loadedAt))} · Sinkronisasi otomatis`;
      if (page === 'catalog') { populateGroups(); renderCatalog(); renderKits(); }
      else renderDetail();
      renderCart();
    } catch (error) {
      state.valid = false;
      showStatus(true);
      status.textContent = state.loadedAt ? 'Pembaruan katalog gagal. Data sebelumnya masih ditampilkan; pemesanan dinonaktifkan sampai data berhasil dimuat kembali.' : 'Katalog belum dapat dimuat. Silakan coba lagi atau hubungi kami melalui WhatsApp.';
      if (page === 'catalog' && !state.loadedAt) $('#result-count').textContent = 'Katalog belum tersedia';
      if (page === 'product' && !state.loadedAt) renderGuideFallback(true);
      retry.hidden = false;
      console.warn('Cetakin catalog:', error.message);
    } finally {
      state.loading = false;
      $('#product-grid')?.setAttribute('aria-busy', 'false');
      if (page === 'product') updatePurchase();
    }
  }

  // Catalog state is kept in the URL so links and browser Back retain filters.
  const params = new URLSearchParams(location.search);
  const productId = params.get('id');
  const guideId = params.get('panduan');
  if (page === 'catalog') {
    $('#search').value = (params.get('q') || '').slice(0, 200);
    $('#ready-stock').checked = params.get('stock') === 'ready';
    $('#sort').value = core.SORTS.includes(params.get('sort')) ? params.get('sort') : 'featured';
    for (const name of ['min', 'max']) {
      const value = params.get(name);
      if (value && /^\d+$/.test(value)) $(`#${name}-price`).value = value;
    }
    $('#group-filter').dataset.initial = params.get('group') || '';
  }
  function populateGroups() {
    const select = $('#group-filter');
    const previous = select.value || select.dataset.initial;
    const groups = [...new Set(state.products.filter((product) => product.type === type).map((product) => product.group))].sort((a, b) => a.localeCompare(b, 'id'));
    select.replaceChildren(new Option(type === 'robotika' ? 'Semua kategori' : 'Semua asal desain', ''));
    groups.forEach((group) => select.add(new Option(group, group)));
    select.value = groups.includes(previous) ? previous : '';
    delete select.dataset.initial;
  }
  function readFilters() {
    const numeric = (id) => { const value = $(id).value.trim(); return value && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null; };
    return { type, q: $('#search').value, group: $('#group-filter').value, ready: $('#ready-stock').checked, sort: $('#sort').value, min: numeric('#min-price'), max: numeric('#max-price') };
  }
  function saveFilters(filters) {
    const query = new URLSearchParams();
    if (filters.q) query.set('q', filters.q);
    if (filters.group) query.set('group', filters.group);
    if (filters.ready) query.set('stock', 'ready');
    if (filters.sort !== 'featured') query.set('sort', filters.sort);
    for (const key of ['min', 'max']) if (filters[key] !== null) query.set(key, filters[key]);
    const queryString = query.toString();
    history.replaceState(null, '', `${location.pathname}${queryString ? `?${queryString}` : ''}`);
  }
  function renderCatalog() {
    const filters = readFilters();
    const invalidRange = filters.min !== null && filters.max !== null && filters.min > filters.max;
    $('#price-error').hidden = !invalidRange;
    $('#max-price').setAttribute('aria-invalid', String(invalidRange));
    const matches = invalidRange ? [] : core.filterProducts(state.products, filters);
    const grid = $('#product-grid'); grid.replaceChildren();
    matches.slice(0, limit).forEach((product) => grid.append(card(product)));
    $('#result-count').textContent = `${matches.length} produk${filters.q ? ` untuk “${filters.q}”` : ''}`;
    $('#empty-state').hidden = matches.length > 0;
    $('#load-more').hidden = matches.length <= limit;
    const active = [filters.group, filters.ready, filters.min !== null, filters.max !== null].filter(Boolean).length;
    $('#filter-toggle').textContent = active ? `Filter (${active})` : 'Filter';
    saveFilters(filters);
  }
  function resetFilters() {
    $('#search').value = ''; $('#group-filter').value = ''; $('#ready-stock').checked = false;
    $('#min-price').value = ''; $('#max-price').value = ''; $('#sort').value = 'featured';
    limit = PAGE_SIZE; if (state.valid || state.loadedAt) renderCatalog();
  }
  if (page === 'catalog') {
    $('#catalog-filters').addEventListener('submit', (event) => event.preventDefault());
    $('#catalog-filters').addEventListener('reset', (event) => { event.preventDefault(); resetFilters(); });
    $('#reset-empty').addEventListener('click', resetFilters);
    // Di HP hanya pencarian yang tampil; kategori, harga, dan stok dibuka lewat tombol Filter.
    $('#filter-toggle').addEventListener('click', (event) => {
      const open = $('.filter-panel').classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    $('#catalog-filters').addEventListener('input', () => { limit = PAGE_SIZE; if (state.loadedAt) renderCatalog(); });
    $('#sort').addEventListener('change', () => { limit = PAGE_SIZE; if (state.loadedAt) renderCatalog(); });
    $('#load-more').addEventListener('click', () => { limit += PAGE_SIZE; renderCatalog(); });
  }

  function renderGuideFallback(show) {
    const link = $('#product-guide-fallback');
    if (!link) return;
    const guideCore = window.CetakinGuideCore;
    const guide = guideId === null ? guideCore?.forProduct({ id: productId, type: 'robotika' }) : guideCore?.byId(guideId);
    link.hidden = !show || !guide;
    if (guide) {
      link.href = window.CetakinGuideCore.href(guide);
      $('#product-guide-fallback-title').textContent = `Panduan ${guide.title}`;
    } else link.removeAttribute('href');
  }

  function renderDetail() {
    const product = guideId === null ? state.products.find((item) => item.id === productId) : window.CetakinGuideCore?.resolveProduct?.(state.products, guideId, productId);
    currentProduct = product || null;
    $('#product-detail').hidden = !product;
    $('#missing-product').hidden = Boolean(product);
    $('#related-section').hidden = !product;
    renderGuideFallback(!product);
    if (!product) { document.title = 'Produk belum ditemukan - Cetakin'; return; }
    const href = `./${product.type}.html`;
    $('#catalog-back').href = href;
    $('#catalog-back').textContent = product.type === 'robotika' ? 'Komponen Robotika' : 'Gantungan Kunci';
    $('#breadcrumb-product').textContent = core.displayName(product.name);
    $('#detail-group').textContent = product.group;
    $('#detail-name').textContent = core.displayName(product.name);
    $('#detail-sku').textContent = `KODE PRODUK / ${product.id.toUpperCase()}`;
    const unit = core.normalizeUnit(product.unit);
    const decimalAllowed = core.isDecimalUnit(unit);
    const maxOrderable = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
    const orderable = decimalAllowed ? maxOrderable >= 0.01 : maxOrderable >= 1;
    $('#detail-price').textContent = unit !== 'pcs' ? `${core.money(product.price)} / ${unit}` : core.money(product.price);
    $('#detail-description').textContent = product.description;
    const guide = window.CetakinGuideCore?.forProduct(product);
    const guideLink = $('#product-guide');
    if (guideLink) {
      guideLink.hidden = !guide;
      if (guide) {
        guideLink.href = window.CetakinGuideCore.href(guide);
        $('#product-guide-title').textContent = `Panduan ${guide.title}`;
      } else guideLink.removeAttribute('href');
    }
    const image = $('#detail-image');
    image.onerror = () => { image.onerror = null; image.src = './assets/catalog/placeholder.svg'; };
    image.src = product.image; image.alt = product.name; image.referrerPolicy = 'no-referrer';
    $('#detail-image-label').hidden = !state.demo;
    $('#detail-stock').textContent = orderable ? `${core.formatQty(product.stock)}${unit !== 'pcs' ? ` ${unit}` : ''} tersedia` : 'Stok habis';
    $('#detail-stock').classList.toggle('is-empty', !orderable);
    const qtyLabel = $('#quantity-label');
    if (qtyLabel) qtyLabel.textContent = unit !== 'pcs' ? `Jumlah (${unit})` : 'Jumlah';
    const qtyInput = $('#quantity');
    if (qtyInput && decimalAllowed && orderable && maxOrderable < 1 && (!qtyInput.value || Number(qtyInput.value) > maxOrderable)) {
      qtyInput.value = String(maxOrderable);
    }
    document.title = `${product.name} - Cetakin`;
    document.querySelector('meta[name="description"]').content = product.description.slice(0, 160);
    const specs = $('#detail-specs'); specs.replaceChildren();
    const entries = [[product.type === 'robotika' ? 'Kategori' : 'Asal desain', product.group], ['Satuan jual', unit !== 'pcs' ? unit : ''], ['Material', product.material], ['Ukuran', product.dimensions], ['Berat produk', product.weight_grams ? `${product.weight_grams} g` : ''], ['Kode produk', product.id]];
    entries.filter(([, value]) => value).forEach(([label, value]) => { specs.append(el('dt', '', label), el('dd', '', value)); });
    const related = state.products.filter((item) => item.type === product.type && item.id !== product.id).sort((a, b) => Number(b.group === product.group) - Number(a.group === product.group)).slice(0, 3);
    $('#related-section').hidden = !related.length;
    $('#related-link').href = href;
    $('#related-grid').replaceChildren(...related.map(card));
    updatePurchase();
  }
  function updatePurchase() {
    const link = $('#product-order');
    if (!link || !currentProduct) return;
    const product = currentProduct;
    const unit = core.normalizeUnit(product.unit);
    const decimalAllowed = core.isDecimalUnit(unit);
    const step = core.qtyStep(unit);
    const input = $('#quantity');
    const max = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
    const orderable = decimalAllowed ? max >= 0.01 : max >= 1;
    input.min = decimalAllowed ? '0.01' : '1';
    input.step = decimalAllowed ? 'any' : '1';
    input.inputMode = decimalAllowed ? 'decimal' : 'numeric';
    input.max = String(Math.max(decimalAllowed ? 0.01 : 1, max));
    const raw = core.parseDecimal(input.value);
    const quantity = core.roundQty(raw);
    const validQuantity = input.value.trim() !== '' && Number.isFinite(raw) && (decimalAllowed
      ? (quantity >= 0.01 && quantity <= max && Math.abs(raw - quantity) < 1e-9)
      : (Number.isInteger(raw) && raw >= 1 && raw <= max));
    const canBuy = state.valid && !state.loading && validQuantity && orderable;
    input.disabled = !state.valid || !orderable;
    const minStepVal = decimalAllowed ? Math.min(step, max) : 1;
    $('#minus-quantity').disabled = input.disabled || !Number.isFinite(raw) || raw <= minStepVal;
    $('#plus-quantity').disabled = input.disabled || !Number.isFinite(raw) || raw >= max;
    $('#quantity-error').hidden = validQuantity || !orderable;
    $('#quantity-error').textContent = decimalAllowed
      ? `Masukkan jumlah 0,01–${core.formatQty(max)} ${unit} (maks. 2 angka desimal) sesuai stok tersedia.`
      : `Masukkan jumlah 1–${max} ${unit} sesuai stok yang tersedia.`;
    input.setAttribute('aria-invalid', String(!validQuantity && orderable));
    $('#detail-subtotal').textContent = validQuantity ? core.money(Math.round(product.price * quantity)) : '-';
    link.setAttribute('aria-disabled', String(!canBuy)); link.tabIndex = 0;
    if (canBuy) {
      const productURL = guideId === null ? new URL(`./produk.html?id=${encodeURIComponent(product.id)}`, location.href).href : location.href;
      link.href = window.CetakinContact.url(core.orderMessage(product, quantity, productURL, state.demo));
      link.target = '_blank'; link.rel = 'noopener noreferrer';
    } else link.removeAttribute('href');
    link.textContent = state.loading ? 'Memperbarui data…' : !state.valid ? 'Data belum tersedia' : !orderable ? 'Stok habis' : state.demo ? 'Coba pesan WhatsApp ↗' : 'Beli via WhatsApp ↗';
    const addButton = $('#add-to-cart');
    if (addButton) {
      addButton.disabled = !canBuy;
      addButton.textContent = orderable ? 'Tambah ke keranjang' : 'Stok habis';
    }
    $('#purchase-note').textContent = state.demo ? 'Pesan percobaan diberi penanda simulasi. Harga dan stok ini hanya contoh.' : 'Stok belum dicadangkan sampai pesanan dikonfirmasi.';
  }
  if (page === 'product') {
    $('#quantity').addEventListener('input', updatePurchase);
    for (const [id, delta] of [['#minus-quantity', -1], ['#plus-quantity', 1]]) {
      $(id).addEventListener('click', () => {
        if (!currentProduct) return;
        const unit = core.normalizeUnit(currentProduct.unit);
        const decimalAllowed = core.isDecimalUnit(unit);
        const step = core.qtyStep(unit);
        const max = decimalAllowed ? Math.min(currentProduct.stock, 999) : Math.min(Math.floor(currentProduct.stock), 999);
        const minBtn = decimalAllowed ? Math.min(step, max) : 1;
        const parsed = core.parseDecimal($('#quantity').value);
        const current = Number.isFinite(parsed) && parsed > 0 ? parsed : minBtn;
        const next = core.roundQty(Math.max(minBtn, Math.min(max, current + delta * step)));
        $('#quantity').value = String(next);
        updatePurchase();
      });
    }
    $('#product-order').addEventListener('click', (event) => { if (event.currentTarget.getAttribute('aria-disabled') === 'true') event.preventDefault(); });
    $('#add-to-cart')?.addEventListener('click', () => {
      if (!currentProduct) return;
      const unit = core.normalizeUnit(currentProduct.unit);
      const decimalAllowed = core.isDecimalUnit(unit);
      const raw = core.parseDecimal($('#quantity').value);
      const quantity = core.roundQty(raw);
      const valid = decimalAllowed
        ? (Number.isFinite(raw) && quantity >= 0.01 && Math.abs(raw - quantity) < 1e-9)
        : (Number.isInteger(raw) && raw >= 1);
      if (valid) addToCart(currentProduct.id, quantity);
    });
    $('#share-product').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        $('#share-status').textContent = 'Tautan produk disalin.';
        $('#share-product').textContent = 'Tautan disalin ✓';
        setTimeout(() => { $('#share-product').textContent = 'Salin tautan produk'; }, 2500);
      } catch (_) {
        $('#share-status').classList.remove('sr-only');
        $('#share-status').textContent = `Salin alamat ini: ${location.href}`;
      }
    });
  }

  // ---------- Keranjang (disimpan di browser pengunjung) ----------
  const CART_KEY = 'cetakin-cart-v1';
  const CART_KITS_KEY = 'cetakin-cart-kits-v1';
  const storage = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* mode privat: keranjang hanya bertahan di halaman ini */ } },
  };
  let cartItems = core.sanitizeCart(storage.get(CART_KEY, []));
  let cartKits = Array.isArray(storage.get(CART_KITS_KEY, [])) ? storage.get(CART_KITS_KEY, []).filter((name) => typeof name === 'string').slice(0, 10) : [];

  const cartUI = (() => {
    const fab = el('button', 'cart-fab');
    fab.type = 'button'; fab.hidden = true; fab.setAttribute('aria-haspopup', 'dialog');
    fab.innerHTML = '<span class="cart-fab-label">Keranjang</span><b class="cart-fab-count">0</b><span class="cart-fab-total"></span>';
    const dialog = document.createElement('dialog');
    dialog.className = 'cart-dialog'; dialog.setAttribute('aria-labelledby', 'cart-title');
    dialog.innerHTML = `<div class="cart-head"><div><span class="section-index">PESANAN KOMPONEN</span><h2 id="cart-title">Keranjang</h2></div><button type="button" class="cart-close" aria-label="Tutup keranjang">Tutup ×</button></div>
      <p class="cart-status" role="status" aria-live="polite"></p>
      <ul class="cart-list"></ul>
      <div class="cart-empty"><p>Keranjang masih kosong.</p><span>Tekan “+ Keranjang” pada produk atau pilih paket kit.</span></div>
      <div class="cart-foot"><div class="cart-total"><span>Total produk</span><strong>-</strong></div>
        <a class="button button-primary cart-order" target="_blank" rel="noopener noreferrer">Pesan semua via WhatsApp ↗</a>
        <p class="purchase-note">Belum termasuk ongkir. Stok belum dicadangkan sampai pesanan dikonfirmasi admin.</p>
        <button type="button" class="text-button cart-clear">Kosongkan keranjang</button></div>`;
    const toast = el('div', 'cart-toast'); toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
    document.body.append(fab, dialog, toast);
    fab.addEventListener('click', () => { renderCart(); dialog.showModal(); });
    dialog.querySelector('.cart-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.querySelector('.cart-clear').addEventListener('click', () => { cartItems = []; cartKits = []; saveCart(); });
    dialog.querySelector('.cart-order').addEventListener('click', (event) => { if (event.currentTarget.getAttribute('aria-disabled') === 'true') event.preventDefault(); });
    return { fab, dialog, toast, list: dialog.querySelector('.cart-list') };
  })();

  let toastTimer;
  function showToast(message) {
    cartUI.toast.textContent = message; cartUI.toast.classList.add('is-visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => cartUI.toast.classList.remove('is-visible'), 2400);
  }
  function saveCart() {
    cartItems = core.sanitizeCart(cartItems);
    if (!cartItems.length) cartKits = [];
    storage.set(CART_KEY, cartItems); storage.set(CART_KITS_KEY, cartKits);
    renderCart();
  }
  function addToCart(id, qty, quiet = false) {
    const product = state.products.find((item) => item.id === id);
    if (!product) return false;
    const unit = core.normalizeUnit(product.unit);
    const decimalAllowed = core.isDecimalUnit(unit);
    const max = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
    if (decimalAllowed ? max < 0.01 : max < 1) return false;
    const current = cartItems.find((item) => item.id === id);
    const addQty = decimalAllowed ? core.roundQty(qty) : Math.floor(Number(qty) || 1);
    const next = core.roundQty(Math.min(max, (current?.qty || 0) + addQty));
    if (current) current.qty = next; else cartItems.push({ id, qty: next });
    saveCart();
    cartUI.fab.classList.remove('is-bumping'); void cartUI.fab.offsetWidth; cartUI.fab.classList.add('is-bumping');
    if (!quiet) showToast(`${product.name.length > 48 ? `${product.name.slice(0, 45)}…` : product.name} masuk keranjang (${core.formatQty(next)} ${unit}).`);
    return true;
  }
  function setCartQty(id, qty) {
    const rounded = core.roundQty(qty);
    cartItems = rounded < 0.01 ? cartItems.filter((item) => item.id !== id) : cartItems.map((item) => item.id === id ? { id, qty: rounded } : item);
    saveCart();
  }
  function renderCart() {
    const ready = state.valid || state.loadedAt;
    const summary = core.cartLines(cartItems, ready ? state.products : []);
    const allWhole = cartItems.every((item) => Number.isInteger(item.qty));
    const count = core.roundQty(cartItems.reduce((sum, item) => sum + item.qty, 0));
    const fabCountText = allWhole ? String(count) : String(cartItems.length);
    cartUI.fab.hidden = !cartItems.length;
    cartUI.fab.querySelector('.cart-fab-count').textContent = fabCountText;
    cartUI.fab.querySelector('.cart-fab-total').textContent = ready && summary.total ? core.money(summary.total) : '';
    cartUI.fab.setAttribute('aria-label', allWhole ? `Buka keranjang, ${count} barang` : `Buka keranjang, ${cartItems.length} jenis barang`);
    const { dialog, list } = cartUI;
    list.replaceChildren();
    dialog.querySelector('.cart-empty').hidden = cartItems.length > 0;
    dialog.querySelector('.cart-foot').hidden = !cartItems.length;
    const statusText = !ready ? 'Memuat harga dan stok terbaru…'
      : summary.missing.length ? `${summary.missing.length} produk sudah tidak tersedia di katalog dan tidak ikut dipesan.`
      : summary.adjusted ? 'Sebagian jumlah disesuaikan dengan stok yang tersedia.' : '';
    dialog.querySelector('.cart-status').textContent = statusText;
    for (const line of summary.lines) {
      const unit = core.normalizeUnit(line.product.unit);
      const decimalAllowed = core.isDecimalUnit(unit);
      const step = core.qtyStep(unit);
      const max = decimalAllowed ? Math.min(line.product.stock, 999) : Math.min(Math.floor(line.product.stock), 999);
      const item = el('li', 'cart-line');
      const info = el('div', 'cart-line-info');
      const name = el('a', 'cart-line-name', core.displayName(line.product.name)); name.href = `./produk.html?id=${encodeURIComponent(line.product.id)}`;
      info.append(name, el('span', 'cart-line-price', `${core.money(line.product.price)} / ${unit}`));
      if (max < (decimalAllowed ? 0.01 : 1)) info.append(el('span', 'cart-line-warn', 'Stok habis'));
      else if (line.requested > line.qty) info.append(el('span', 'cart-line-warn', `Stok tersisa ${core.formatQty(line.product.stock)} ${unit}`));
      const controls = el('div', 'cart-line-controls');
      const minus = el('button', '', '−'); minus.type = 'button'; minus.setAttribute('aria-label', `Kurangi ${line.product.name}`);
      const qty = el('span', 'cart-line-qty', `${core.formatQty(line.qty)}${unit !== 'pcs' ? ` ${unit}` : ''}`);
      const plus = el('button', '', '+'); plus.type = 'button'; plus.setAttribute('aria-label', `Tambah ${line.product.name}`);
      plus.disabled = line.qty >= max;
      const remove = el('button', 'cart-line-remove', 'Hapus'); remove.type = 'button';
      minus.addEventListener('click', () => {
        const nextQty = core.roundQty(line.qty - step);
        setCartQty(line.product.id, nextQty < (decimalAllowed ? 0.01 : 1) ? 0 : nextQty);
      });
      plus.addEventListener('click', () => setCartQty(line.product.id, Math.min(max, core.roundQty(line.qty + step))));
      remove.addEventListener('click', () => setCartQty(line.product.id, 0));
      controls.append(minus, qty, plus, remove);
      item.append(info, controls, el('strong', 'cart-line-subtotal', core.money(line.subtotal)));
      list.append(item);
    }
    dialog.querySelector('.cart-total strong').textContent = ready ? core.money(summary.total) : '-';
    const order = dialog.querySelector('.cart-order');
    const canOrder = state.valid && !state.loading && summary.lines.some((line) => line.qty > 0);
    order.setAttribute('aria-disabled', String(!canOrder));
    if (canOrder) order.href = window.CetakinContact.url(core.cartMessage(summary, state.demo, cartKits));
    else order.removeAttribute('href');
    order.textContent = state.demo ? 'Coba pesan via WhatsApp ↗' : 'Pesan semua via WhatsApp ↗';
  }

  // ---------- Paket kit (robotika.html) ----------
  function renderKits() {
    const grid = $('#kit-grid');
    const kits = window.CetakinKits;
    if (!grid || !Array.isArray(kits)) return;
    grid.replaceChildren();
    const guides = window.CetakinGuideCore;
    for (const kit of kits) {
      const summary = core.kitSummary(kit, state.products);
      const card = el('article', 'kit-card'); card.id = kit.id;
      const top = el('div', 'kit-top');
      top.append(el('span', 'kit-level', kit.level || 'Paket'), el('span', 'kit-count', `${kit.items.length} komponen`));
      const list = el('ul', 'kit-items');
      for (const item of summary.items) {
        const li = el('li', item.available ? '' : 'is-missing');
        li.append(el('span', 'kit-qty', `${item.qty}×`), el('span', '', item.label || item.product?.name || item.id));
        if (!item.available) li.append(el('small', '', item.product ? 'stok kurang' : 'tidak tersedia'));
        list.append(li);
      }
      card.append(top, el('h3', '', kit.name), el('p', 'kit-summary', kit.summary), list);
      const guideLinks = (kit.guides || []).map((id) => guides?.byId(id)).filter(Boolean);
      if (guideLinks.length) {
        const wrap = el('p', 'kit-guides'); wrap.append(el('span', '', 'Panduan: '));
        guideLinks.forEach((guide, index) => {
          const a = el('a', '', guide.title); a.href = guides.href(guide);
          wrap.append(a); if (index < guideLinks.length - 1) wrap.append(document.createTextNode(', '));
        });
        card.append(wrap);
      }
      const power = el('p', 'kit-power');
      const powerLink = el('a', '', 'Hitung kebutuhan daya →'); powerLink.href = `./kalkulator-daya.html?kit=${encodeURIComponent(kit.id)}`;
      power.append(powerLink); card.append(power);
      const foot = el('div', 'kit-foot');
      const price = el('div', 'kit-price'); price.append(el('small', '', 'Total paket'), el('strong', '', core.money(summary.total)));
      const button = el('button', 'button button-dark', summary.complete ? 'Masukkan ke keranjang' : 'Masukkan yang tersedia');
      button.type = 'button';
      button.disabled = !summary.items.some((item) => item.available);
      button.addEventListener('click', () => {
        let added = 0;
        for (const item of summary.items) if (item.available && addToCart(item.id, item.qty, true)) added++;
        if (added) {
          if (!cartKits.includes(kit.name)) cartKits.push(kit.name);
          saveCart();
          showToast(`${kit.name}: ${added} komponen masuk keranjang.`);
        }
      });
      foot.append(price, button);
      card.append(foot);
      if (!summary.complete) card.append(el('p', 'kit-warn', 'Sebagian komponen sedang kosong. Tanyakan alternatifnya lewat WhatsApp.'));
      grid.append(card);
    }
    $('#kit-section').hidden = !kits.length;
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== CART_KEY && event.key !== CART_KITS_KEY) return;
    cartItems = core.sanitizeCart(storage.get(CART_KEY, []));
    cartKits = storage.get(CART_KITS_KEY, []);
    renderCart();
  });
  renderCart();

  retry.addEventListener('click', loadCatalog);
  if (!state.demo) {
    const interval = Math.max(30000, Number(config.refreshMs) || 60000);
    setInterval(() => { if (!document.hidden && Date.now() - state.attemptedAt >= interval) loadCatalog(); }, interval);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - state.attemptedAt >= interval) loadCatalog(); });
  }
  loadCatalog();
})();
