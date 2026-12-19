/* ============================================================
   Laundry Khan — Frontend publik (vanilla JS)
   Semua data dari GAS REST API. Tidak ada google.script.run.
   ============================================================ */
(function () {
  'use strict';
  var CFG = window.LK_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rp = function (n) { return 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* mode privat */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  var SID = (function () { var s = store.get('lk_sid'); if (!s) { s = Math.random().toString(36).slice(2, 12); store.set('lk_sid', s); } return s; })();

  var S = { boot: null, speed: 'Reguler', timeOffset: 0, installEvt: null, calcUsed: false };

  /* ---------------- API ---------------- */
  function apiOk() { return CFG.GAS_URL && CFG.GAS_URL.indexOf('ISI_DENGAN') === -1; }
  function apiGet(action, params) {
    var q = Object.keys(params || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); });
    q.unshift('action=' + action);
    return fetch(CFG.GAS_URL + '?' + q.join('&')).then(function (r) { return r.json(); });
  }
  function apiPost(action, data, keepalive) {
    // WAJIB text/plain agar tidak memicu preflight CORS di GAS
    return fetch(CFG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, data: data }), keepalive: !!keepalive })
      .then(function (r) { return r.json(); });
  }

  /* ---------------- Util UI ---------------- */
  function toast(msg, actionLabel, onAction, ms) {
    var t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>';
    if (actionLabel) { var b = document.createElement('button'); b.type = 'button'; b.textContent = actionLabel; b.onclick = function () { t.hidden = true; onAction && onAction(); }; t.appendChild(b); }
    t.hidden = false; clearTimeout(toast.t);
    if (ms !== 0) toast.t = setTimeout(function () { t.hidden = true; }, ms || 4500);
  }
  var lastFocus;
  function openModal(html) {
    lastFocus = document.activeElement;
    $('#modal-body').innerHTML = html; hydrate($('#modal-body'));
    $('#modal').hidden = false; document.body.style.overflow = 'hidden';
    var f = $('#modal-body').querySelector('input,select,textarea,button,a'); (f || $('.modal-x')).focus();
  }
  function closeModal() { $('#modal').hidden = true; document.body.style.overflow = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function hydrate(root) { if (window.hydrateIcons) window.hydrateIcons(root); }
  function stars(n, total) { var h = ''; for (var i = 1; i <= (total || 5); i++) h += '<span class="' + (i <= n ? '' : 'off') + '">' + ico('star') + '</span>'; return '<span class="stars" aria-label="' + n + ' dari 5 bintang">' + h + '</span>'; }
  function pillClass(s) {
    if (s === 'Menunggu Pickup') return 'pending'; if (s === 'Siap Diambil') return 'ready'; if (s === 'Selesai') return 'done'; if (s === 'Dibatalkan') return 'cancel'; return 'process';
  }
  function fmtTgl(iso) {
    if (!iso) return '-'; var d = new Date(iso); if (isNaN(d)) return String(iso).slice(0, 16).replace('T', ' ');
    return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function P() { return (S.boot && S.boot.pengaturan) || {}; }
  function waNum() { return String(P().Nomor_WA || CFG.WA_FALLBACK || '').replace(/\D/g, ''); }
  function waLink(text) { return 'https://wa.me/' + waNum() + '?text=' + encodeURIComponent(text); }
  function widgetOn(code) { var w = (S.boot.widget || []).filter(function (x) { return x.Kode_Widget === code; })[0]; return !w || w.Aktif; }
  function widgetCfg(code) { var w = (S.boot.widget || []).filter(function (x) { return x.Kode_Widget === code; })[0]; return (w && w.Konfigurasi) || {}; }
  function konten(bagian) { return (S.boot.konten || []).filter(function (k) { return k.Bagian === bagian; }); }
  function katalog() { return S.boot.harga || []; }
  function hargaDari(kode, sp) { var h = katalog().filter(function (x) { return x.Kode_Layanan === kode; })[0]; if (!h) return 0; return Number(sp === 'Ekspres' ? h.Harga_Ekspres : sp === 'Premium' ? h.Harga_Premium : h.Harga) || Number(h.Harga) || 0; }
  function nowServer() { return Date.now() + S.timeOffset; }

  /* ---------------- Pencatatan interaksi (agregat, hemat kuota) ---------------- */
  var pending = {}, lastFlush = 0, flushT;
  function track(el) { pending[el] = (pending[el] || 0) + 1; scheduleFlush(); }
  function scheduleFlush() { if (flushT) return; var wait = Math.max(0, 60000 - (Date.now() - lastFlush)); flushT = setTimeout(flush, Math.max(wait, 5000)); }
  function flush() {
    flushT = null; if (!Object.keys(pending).length || !apiOk() || !navigator.onLine) return;
    var c = pending; pending = {}; lastFlush = Date.now();
    apiPost('interaksi', { counts: c }, true).catch(function () { Object.keys(c).forEach(function (k) { pending[k] = (pending[k] || 0) + c[k]; }); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { if (flushT) { clearTimeout(flushT); flushT = null; } flush(); } });
  document.addEventListener('click', function (e) { var t = e.target.closest('[data-track]'); if (t) track(t.getAttribute('data-track')); });

  /* ---------------- Bootstrap data ---------------- */
  function loadBoot() {
    var cached = store.get('lk_boot'), first = true;
    if (cached) { try { S.boot = JSON.parse(cached); renderAll(); first = false; } catch (e) { store.del('lk_boot'); } }
    if (!apiOk()) { if (first) fallbackBoot(); toast('Atur GAS_URL di js/config.js agar data tampil.', null, null, 8000); return; }
    apiGet('bootstrap').then(function (r) {
      if (!r.success) throw new Error(r.message);
      var strip = function (o) { var c = Object.assign({}, o); delete c.waktuServer; return JSON.stringify(c); };
      var changed = !S.boot || strip(r.data) !== strip(S.boot);
      S.boot = r.data; S.timeOffset = new Date(r.data.waktuServer).getTime() - Date.now();
      store.set('lk_boot', JSON.stringify(r.data));
      checkVersion(r.data.versi);
      if (first || changed) renderAll();
    }).catch(function () { if (first) fallbackBoot(); });
  }
  function fallbackBoot() {
    S.boot = { pengaturan: { Nama_Usaha: 'Laundry Khan', Jam_Buka: '07:00', Jam_Tutup: '21:00' }, konten: [], harga: [], faq: [], galeri: [], testimoni: [], widget: [], statistik: {} };
    renderAll(); toast('Data belum bisa dimuat. Periksa koneksi Anda.');
  }
  function checkVersion(v) {
    var old = store.get('lk_ver'); store.set('lk_ver', v);
    if (old && old !== v) {
      if ('caches' in window) caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); });
      toast('Versi baru tersedia', 'Muat Ulang', function () { location.reload(); }, 0);
    }
  }

  /* ---------------- Render semua bagian ---------------- */
  function renderAll() {
    var b = S.boot; if (!b) return;
    renderBranding(); renderHero(); renderServices(); renderCalc(); renderPrice(); renderSteps(); renderPromo();
    renderBadges(); renderQuiz(); renderBA(); renderAbout(); renderTesti(); renderFaq(); renderPickupForm(); renderFooter(); renderWA();
    ['kalkulator', 'kuis', 'testimoni'].forEach(function (id) { $('#' + id).hidden = false; });
    $$('[data-widget]').forEach(function (el) { if (!widgetOn(el.getAttribute('data-widget'))) el.hidden = true; });
    hydrate(document); observeReveal(); setupSpy(); updateOpen();
  }

  function renderBranding() {
    var p = P(); var n = p.Nama_Usaha || 'Laundry Khan';
    $('#brand-name').textContent = n; $('#f-nama').textContent = n; document.title = n + ' — ' + (p.Slogan || 'Laundry Kiloan & Satuan') + ', Pickup & Antar Gratis';
    $('#brand-tag').textContent = String(p.Slogan || 'Laundry Kiloan & Satuan').toUpperCase();
    var tb = konten('Topbar'); if (tb.length) $('#topbar-items').innerHTML = tb.map(function (k) { return '<span>' + ico(k.Ikon || 'check') + esc(k.Judul) + '</span>'; }).join('');
    $('#topbar-wa').href = waLink('Halo ' + n + ', saya ingin bertanya.'); $('#topbar-wa').target = '_blank'; $('#topbar-wa').rel = 'noopener';
    $('#topbar-wa').querySelector('.tnum').textContent = 'WhatsApp: ' + (p.Telepon || waNum());
    $('#install-msg').textContent = p.PWA_Pesan_Ajakan || 'Pasang aplikasi di HP Anda';
    var th = document.querySelector('meta[name="theme-color"]'); if (th && p.PWA_Warna_Tema) th.content = p.PWA_Warna_Tema;
    if (window.updateInstallUI) window.updateInstallUI();
  }

  /* Hero */
  var rotTimer;
  function renderHero() {
    var h = konten('Hero')[0];
    if (h) {
      var parts = String(h.Judul || '').split('|'); $('#hero-a').textContent = parts[0] || ''; $('#hero-b').textContent = parts[1] || '';
      if (h.Isi_Teks) $('#hero-sub').textContent = h.Isi_Teks;
    }
    var f = konten('Hero_Fitur');
    $('#hero-feats').innerHTML = f.map(function (k) { return '<li><span class="circ">' + ico(k.Ikon || 'check') + '</span><span>' + esc(k.Judul) + '</span></li>'; }).join('');
    var rot = $('#rot-word'), kata = (widgetCfg('hero_teks').kata || ['Bersih,']);
    clearTimeout(rotTimer);
    if (!widgetOn('hero_teks') || RM || kata.length < 2) { rot.textContent = kata[0]; rot.classList.add('static'); return; }
    rot.classList.remove('static');
    var i = 0, j = kata[0].length, del = true, paused = false; rot.textContent = kata[0];
    rot.onmouseenter = rot.ontouchstart = function () { paused = true; }; rot.onmouseleave = rot.ontouchend = function () { paused = false; };
    function tick() {
      if (paused) { rotTimer = setTimeout(tick, 300); return; }
      var w = kata[i];
      if (del) { j--; if (j <= 0) { del = false; i = (i + 1) % kata.length; j = 0; } }
      else { j++; if (j >= kata[i].length) { del = true; rot.textContent = kata[i]; rotTimer = setTimeout(tick, 2200); return; } }
      rot.textContent = kata[i].slice(0, Math.max(j, 0)) || '\u00a0';
      rotTimer = setTimeout(tick, del ? 45 : 85);
    }
    rotTimer = setTimeout(tick, 2200);
  }

  /* Jam buka */
  function updateOpen() {
    var p = P(), el = $('#open-badge'); if (!p.Jam_Buka) return;
    var d = new Date(nowServer()); var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d);
    var g = function (t) { return (parts.filter(function (x) { return x.type === t; })[0] || {}).value; };
    var mins = Number(g('hour')) * 60 + Number(g('minute'));
    var wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[g('weekday')];
    var toM = function (s) { var a = String(s).split(':'); return Number(a[0]) * 60 + Number(a[1] || 0); };
    var hari = String(p.Hari_Buka || '0,1,2,3,4,5,6').split(',').map(Number);
    var buka = hari.indexOf(wd) > -1 && mins >= toM(p.Jam_Buka) && mins < toM(p.Jam_Tutup);
    el.classList.toggle('closed', !buka);
    $('#open-text').textContent = (buka ? 'Buka Sekarang' : 'Tutup') + ' • ' + p.Jam_Buka + ' – ' + p.Jam_Tutup + ' WIB';
  }
  setInterval(updateOpen, 60000);

  /* Layanan */
  function renderServices() {
    var list = konten('Layanan');
    $('#layanan').hidden = !list.length;
    $('#svc-grid').innerHTML = list.map(function (k, i) {
      var mulai = k.Kode_Ref ? hargaDari(k.Kode_Ref, 'Reguler') : 0;
      var img = k.URL_Gambar ? '<img src="' + esc(k.URL_Gambar) + '" alt="' + esc(k.Judul) + '" loading="lazy">' : '<span class="svc-ico">' + ico(k.Ikon || 'shirt') + '</span>';
      return '<button type="button" class="card svc" aria-haspopup="dialog"><div class="svc-img">' + img + '</div><div class="svc-b"><h3 class="title">' + esc(k.Judul) + '</h3><p class="muted sm">' + esc(k.Isi_Teks) + '</p>' +
        (mulai ? '<span class="svc-from">Mulai ' + rp(mulai) + '</span>' : '') + '</div>' +
        '<div class="svc-peek">' + (k.Durasi ? 'Durasi: ' + esc(k.Durasi) : 'Klik untuk detail') + (k.Cocok_Untuk ? ' · Cocok: ' + esc(k.Cocok_Untuk) : '') + '</div></button>';
    }).join('');
    $$('#svc-grid .svc').forEach(function (b) { b.onclick = function () { openService(list[$$('#svc-grid .svc').indexOf(b)]); }; });
  }
  function openService(k) {
    track('Kartu_Layanan');
    var h = k.Kode_Ref ? hargaDari(k.Kode_Ref, 'Reguler') : 0;
    openModal('<h3 id="modal-title">' + esc(k.Judul) + '</h3><p class="muted">' + esc(k.Isi_Teks) + '</p><ul class="lines" style="margin-top:12px">' +
      (k.Durasi ? '<li><strong>Durasi:</strong> ' + esc(k.Durasi) + '</li>' : '') + (k.Cocok_Untuk ? '<li><strong>Cocok untuk:</strong> ' + esc(k.Cocok_Untuk) + '</li>' : '') +
      (h ? '<li><strong>Harga mulai dari:</strong> ' + rp(h) + '</li>' : '') + '</ul>' +
      '<div class="modal-acts">' + (widgetOn('kalkulator') ? '<button class="btn btn-outline" id="m-calc" type="button"><span data-i="calculator"></span><span>Hitung Estimasi</span></button>' : '') + '<button class="btn btn-primary" id="m-order" type="button"><span>Pesan Layanan Ini</span></button></div>');
    if ($('#m-calc')) $('#m-calc').onclick = function () { closeModal(); if (k.Kode_Ref) { var sel = $('#calc-svc-0'); if (sel) { sel.value = k.Kode_Ref; sel.dispatchEvent(new Event('change')); } } go('#kalkulator'); };
    $('#m-order').onclick = function () { closeModal(); var sel = $('#pf-layanan'); if (sel) sel.value = k.Judul; go('#pesan'); };
  }
  function go(hash) { var el = $(hash); if (el && !el.hidden) { el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); history.replaceState(null, '', hash); } }

  /* Kalkulator */
  var calcLines = [{ kode: '', qty: 1 }];
  function renderCalc() {
    var k = katalog(); var box = $('#calc');
    if (!k.length) { box.innerHTML = '<p class="empty">Daftar harga belum tersedia.</p>'; return; }
    if (!calcLines[0].kode) calcLines[0].kode = k[0].Kode_Layanan;
    box.innerHTML = '<div><label>Kecepatan</label><div class="seg" role="radiogroup" aria-label="Kecepatan" style="margin-top:4px">' +
      ['Reguler', 'Ekspres', 'Premium'].map(function (s) { return '<label><input type="radio" name="calc-sp" value="' + s + '"' + (S.speed === s ? ' checked' : '') + '><span>' + s + '</span></label>'; }).join('') + '</div></div>' +
      '<div id="calc-lines" class="lines"></div>' +
      '<div><button class="btn btn-ghost btn-sm" id="calc-add" type="button"><span data-i="plus"></span><span>Tambah layanan</span></button></div>' +
      '<div class="calc-total" aria-live="polite"><div><span class="muted sm">Estimasi total</span><br><strong id="calc-total" class="tnum">Rp 0</strong></div>' +
      '<div class="calc-act"><a class="btn btn-wa" id="calc-wa" href="#" target="_blank" rel="noopener" data-track="Tombol_WA"><span data-i="message-circle"></span><span>Pesan lewat WhatsApp</span></a><button class="btn btn-primary" id="calc-pick" type="button"><span>Pesan Pickup</span></button></div></div>' +
      '<p class="muted sm">' + esc(widgetCfg('kalkulator').catatan || 'Harga final menyesuaikan hasil timbang dan kondisi pakaian.') + '</p>';
    $$('input[name="calc-sp"]', box).forEach(function (r) { r.onchange = function () { S.speed = r.value; markUsed(); calcUpdate(); syncTabs(); }; });
    $('#calc-add').onclick = function () { if (calcLines.length < 6) { calcLines.push({ kode: k[0].Kode_Layanan, qty: 1 }); drawLines(); calcUpdate(); } };
    $('#calc-pick').onclick = function () { var l = calcLines[0]; var h = katalog().filter(function (x) { return x.Kode_Layanan === l.kode; })[0]; var sel = $('#pf-layanan'); if (sel && h) { var o = $$('option', sel).filter(function (o) { return o.dataset.kode === h.Kode_Layanan; })[0]; if (o) sel.value = o.value; } $('#pf-kec').value = S.speed; go('#pesan'); };
    drawLines(); calcUpdate(); hydrate(box);
  }
  function drawLines() {
    var k = katalog();
    $('#calc-lines').innerHTML = calcLines.map(function (l, i) {
      var h = k.filter(function (x) { return x.Kode_Layanan === l.kode; })[0] || k[0]; var kg = h && String(h.Satuan).toLowerCase() === 'kg';
      return '<div class="calc-row"><div class="field"><label for="calc-svc-' + i + '">Layanan</label><select id="calc-svc-' + i + '" data-idx="' + i + '">' +
        k.map(function (x) { return '<option value="' + esc(x.Kode_Layanan) + '"' + (x.Kode_Layanan === l.kode ? ' selected' : '') + '>' + esc(x.Nama) + ' (' + esc(x.Satuan) + ')</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="calc-q-' + i + '">' + (kg ? 'Berat (kg)' : 'Jumlah') + '</label><input id="calc-q-' + i + '" data-idx="' + i + '" type="number" inputmode="decimal" min="0" step="' + (kg ? '0.5' : '1') + '" value="' + l.qty + '"></div>' +
        (calcLines.length > 1 ? '<button class="btn btn-ghost btn-sm" type="button" data-del="' + i + '" aria-label="Hapus baris">' + ico('x') + '</button>' : '<span></span>') + '</div>';
    }).join('');
    $$('#calc-lines select').forEach(function (s) { s.onchange = function () { calcLines[+s.dataset.idx].kode = s.value; markUsed(); drawLines(); calcUpdate(); }; });
    $$('#calc-lines input').forEach(function (s) { s.oninput = function () { calcLines[+s.dataset.idx].qty = parseFloat(s.value) || 0; markUsed(); calcUpdate(); }; });
    $$('#calc-lines [data-del]').forEach(function (b) { b.onclick = function () { calcLines.splice(+b.dataset.del, 1); drawLines(); calcUpdate(); }; });
  }
  var calcTrackT;
  function markUsed() { S.calcUsed = true; clearTimeout(calcTrackT); calcTrackT = setTimeout(function () { track('Kalkulator'); maybeInstallBanner(); }, 1200); }
  var shown = 0;
  function calcUpdate() {
    if (!$('#calc-total')) return;
    var tot = 0, lines = [];
    calcLines.forEach(function (l) { var h = katalog().filter(function (x) { return x.Kode_Layanan === l.kode; })[0]; if (!h || !(l.qty > 0)) return; var sub = Math.round(hargaDari(l.kode, S.speed) * l.qty); tot += sub; lines.push('- ' + h.Nama + ' ' + l.qty + ' ' + h.Satuan + ' = ' + rp(sub)); });
    var el = $('#calc-total'); animateNum(el, shown, tot, rp); shown = tot;
    var wa = $('#calc-wa'); var msg = 'Halo ' + (P().Nama_Usaha || 'Laundry Khan') + ', saya ingin pesan laundry (' + S.speed + '):\n' + (lines.join('\n') || '-') + '\nEstimasi total: ' + rp(tot) + '\nAlamat jemput: ';
    wa.href = waLink(msg); wa.classList.toggle('disabled', !tot);
    var pk = $('#calc-pick'); pk.classList.remove('pop'); if (tot) { void pk.offsetWidth; pk.classList.add('pop'); }
  }
  function animateNum(el, from, to, fmt) {
    if (RM || from === to) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 400;
    (function f(t) { var p = Math.min(1, (t - t0) / dur); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
  }

  /* Tabel harga */
  function renderPrice() {
    var k = katalog(); var tb = $('#price-table');
    $('#harga').hidden = !k.length;
    tb.querySelector('thead').innerHTML = '<tr><th scope="col">Item</th><th scope="col" class="c-Reguler">Reguler</th><th scope="col" class="c-Ekspres">Ekspres</th><th scope="col" class="c-Premium">Premium</th></tr>';
    var kiloan = k.filter(function (x) { return x.Kategori === 'Kiloan'; }); var termurah = kiloan.length ? kiloan.reduce(function (a, b) { return Number(a.Harga) <= Number(b.Harga) ? a : b; }).Kode_Layanan : '';
    var q = ($('#price-q').value || '').toLowerCase();
    var rows = k.filter(function (x) { return String(x.Nama).toLowerCase().indexOf(q) > -1; });
    tb.querySelector('tbody').innerHTML = rows.length ? rows.map(function (x) {
      return '<tr><td>' + esc(x.Nama) + ' <span class="unit">/ ' + esc(x.Satuan) + '</span>' + (x.Kode_Layanan === termurah ? '<span class="tag">Hemat</span>' : '') + '</td>' +
        '<td class="c-Reguler">' + rp(x.Harga) + '</td><td class="c-Ekspres">' + rp(x.Harga_Ekspres || x.Harga) + '</td><td class="c-Premium">' + rp(x.Harga_Premium || x.Harga) + '</td></tr>';
    }).join('') : '<tr><td colspan="4" class="tbl-empty">Item tidak ditemukan.</td></tr>';
    syncTabs();
  }
  function syncTabs() { $('#price-table').dataset.sp = S.speed; $$('#price-tabs .tab').forEach(function (t) { var on = t.dataset.sp === S.speed; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); }); var r = $$('input[name="calc-sp"]'); r.forEach(function (x) { x.checked = x.value === S.speed; }); }
  $('#price-tabs').addEventListener('click', function (e) { var t = e.target.closest('.tab'); if (!t) return; S.speed = t.dataset.sp; track('Tab_Harga'); syncTabs(); calcUpdate(); });
  $('#price-q').addEventListener('input', function () { renderPrice(); });

  /* Cara kerja */
  function renderSteps() {
    var s = konten('Cara_Kerja'); $('#cara-kerja').hidden = !s.length;
    $('#steps').innerHTML = s.map(function (k, i) {
      return '<li class="step' + (i === 0 ? ' on' : '') + '"><button type="button" aria-expanded="' + (i === 0) + '"><span class="step-n">LANGKAH ' + (i + 1) + '</span><span class="circ">' + ico(k.Ikon || 'check') + '</span><strong class="title">' + esc(k.Judul) + '</strong><span class="muted sm">' + esc(k.Isi_Teks) + '</span><span class="step-eta">' + ico('clock') + ' ' + esc(k.Durasi || '') + '</span></button></li>';
    }).join('');
    $$('#steps .step button').forEach(function (b) { b.onclick = function () { $$('#steps .step').forEach(function (x) { x.classList.remove('on'); x.firstChild.setAttribute('aria-expanded', 'false'); }); b.parentNode.classList.add('on'); b.setAttribute('aria-expanded', 'true'); track('Cara_Kerja'); }; });
  }
  function stepProgress() {
    var el = $('#steps'); if (!el || el.offsetParent === null) return; var r = el.getBoundingClientRect(), vh = innerHeight;
    var p = Math.min(1, Math.max(0, (vh * 0.75 - r.top) / (r.height || 1))); el.style.setProperty('--prog', p.toFixed(3));
  }

  /* Promo */
  var cdTimer;
  function renderPromo() {
    var p = P(), sec = $('#promo'); clearInterval(cdTimer);
    var tgl = function (v, akhir) { v = String(v || '').trim(); if (!v) return null; var d = new Date(v.length <= 10 ? v + (akhir ? 'T23:59:59+08:00' : 'T00:00:00+08:00') : v); return isNaN(d) ? null : d; };
    var kode = p.Promo_Kode, selesai = tgl(p.Promo_Selesai, true), mulai = tgl(p.Promo_Mulai, false);
    var aktif = kode && (!mulai || nowServer() >= mulai) && (!selesai || nowServer() <= selesai);
    sec.hidden = !aktif; if (!aktif) return;
    $('#promo-judul').textContent = p.Promo_Judul || 'Promo spesial'; $('#promo-teks').textContent = p.Promo_Teks || ''; $('#promo-kode').textContent = kode;
    var cd = $('#promo-cd');
    function tick() {
      if (!selesai) { cd.textContent = ''; return; } var ms = selesai - nowServer();
      if (ms <= 0) { sec.hidden = true; clearInterval(cdTimer); return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
      cd.textContent = 'Berakhir dalam ' + (d ? d + ' hari ' : '') + [h, m, s].map(function (x) { return ('0' + x).slice(-2); }).join(':');
    }
    tick(); if (selesai) cdTimer = setInterval(tick, 1000);
    $('#promo-copy').onclick = function () {
      var b = this; track('Salin_Kode_Promo'); var done = function () { b.classList.add('ok'); b.innerHTML = ico('check') + '<span>Tersalin!</span>'; setTimeout(function () { b.classList.remove('ok'); b.innerHTML = ico('copy') + '<span>Salin Kode</span>'; }, 2000); var pf = $('#pf-promo'); if (pf) pf.value = kode; };
      if (navigator.clipboard) navigator.clipboard.writeText(kode).then(done, done); else done();
    };
  }

  /* Badge keunggulan */
  function renderBadges() {
    var k = konten('Keunggulan'); $('#keunggulan').hidden = !k.length;
    $('#badges').innerHTML = k.map(function (x, i) { return '<li><button type="button" class="badge-b" aria-pressed="false" data-i2="' + i + '"><span class="circ">' + ico(x.Ikon || 'check') + '</span>' + esc(x.Judul) + '</button></li>'; }).join('');
    $$('#badges .badge-b').forEach(function (b) { b.onclick = function () { var x = k[+b.dataset.i2]; $$('#badges .badge-b').forEach(function (o) { o.setAttribute('aria-pressed', o === b); }); var i = $('#badge-info'); i.hidden = false; i.innerHTML = '<strong>' + esc(x.Judul) + '</strong><br>' + esc(x.Isi_Teks); track('Badge_' + String(x.Judul).replace(/\W+/g, '_')); }; });
  }

  /* Kuis */
  var QZ = [
    { q: 'Apa yang ingin dicuci?', o: [['Pakaian harian', 'CUCI-LIPAT'], ['Pakaian kerja / formal', 'CUCI-SETRIKA'], ['Sepatu', 'SEPATU'], ['Bedcover / selimut', 'BEDCOVER']] },
    { q: 'Seberapa cepat Anda butuh?', o: [['Santai, 2 hari cukup', 'Reguler'], ['Besok sudah jadi', 'Ekspres'], ['Hari ini juga', 'Premium']] },
    { q: 'Perlu antar-jemput?', o: [['Ya, jemput ke rumah', 'ya'], ['Tidak, saya antar sendiri', 'tidak']] }
  ];
  var qa = [];
  function renderQuiz() {
    var box = $('#quiz'); if (!katalog().length) { box.innerHTML = '<p class="empty">Rekomendasi tersedia setelah daftar harga dimuat.</p>'; return; }
    var n = qa.length;
    if (n >= QZ.length) {
      var kode = qa[0], h = katalog().filter(function (x) { return x.Kode_Layanan === kode; })[0] || katalog()[0];
      var sp = qa[1], price = hargaDari(h.Kode_Layanan, sp);
      box.innerHTML = '<div class="quiz-res"><span class="pill ready">Rekomendasi untuk Anda</span><div class="big">' + esc(h.Nama) + ' · ' + sp + '</div><p>Harga mulai <strong>' + rp(price) + '</strong> per ' + esc(h.Satuan) + '. ' +
        (qa[2] === 'ya' ? 'Kurir kami akan menjemput dan mengantar tanpa biaya.' : 'Anda bisa mengantar langsung ke outlet kami.') + '</p>' +
        '<div class="calc-act"><button class="btn btn-primary" id="qz-order" type="button">Pesan Pickup</button><button class="btn btn-outline" id="qz-again" type="button">Ulangi</button></div></div>';
      $('#qz-again').onclick = function () { qa = []; renderQuiz(); };
      $('#qz-order').onclick = function () { var sel = $('#pf-layanan'); var o = $$('option', sel).filter(function (o) { return o.dataset.kode === h.Kode_Layanan; })[0]; if (o) sel.value = o.value; $('#pf-kec').value = sp; go('#pesan'); };
      track('Kuis_Selesai'); return;
    }
    var Q = QZ[n];
    box.innerHTML = '<div class="quiz-prog"><i style="width:' + (n / QZ.length * 100) + '%"></i></div><p class="muted sm">Pertanyaan ' + (n + 1) + ' dari ' + QZ.length + '</p><h3 class="title">' + Q.q + '</h3><div class="opts">' + Q.o.map(function (o, i) { return '<button type="button" class="opt" data-v="' + i + '">' + o[0] + '</button>'; }).join('') + '</div>' + (n ? '<button class="btn btn-ghost btn-sm" id="qz-back" type="button">← Kembali</button>' : '');
    $$('#quiz .opt').forEach(function (b) { b.onclick = function () { qa.push(Q.o[+b.dataset.v][1]); renderQuiz(); }; });
    var back = $('#qz-back'); if (back) back.onclick = function () { qa.pop(); renderQuiz(); };
  }

  /* Sebelum-sesudah */
  function renderBA() {
    var g = S.boot.galeri || []; var sec = $('#hasil');
    if (!g.length || !widgetOn('sebelum_sesudah')) { sec.hidden = true; return; }
    sec.hidden = false;
    $('#ba').innerHTML = '<div class="ba-list">' + g.map(function (x, i) {
      return '<figure style="margin:0"><div class="ba" data-ba="' + i + '"><img src="' + esc(x.URL_Sebelum) + '" alt="Sebelum: ' + esc(x.Judul) + '" loading="lazy"><img class="after" src="' + esc(x.URL_Sesudah) + '" alt="Sesudah: ' + esc(x.Judul) + '" loading="lazy">' +
        '<span class="ba-lab l">Sebelum</span><span class="ba-lab r">Sesudah</span><div class="ba-handle"></div><input type="range" min="0" max="100" value="50" aria-label="Geser untuk membandingkan sebelum dan sesudah: ' + esc(x.Judul) + '"></div>' +
        '<figcaption class="center muted sm" style="margin-top:8px"><strong>' + esc(x.Judul) + '</strong>' + (x.Keterangan ? ' — ' + esc(x.Keterangan) : '') + '</figcaption></figure>';
    }).join('') + '</div>';
    $$('#ba .ba').forEach(function (el) { var r = $('input', el), used = false; r.oninput = function () { el.style.setProperty('--pos', r.value + '%'); if (!used) { used = true; track('Slider_Sebelum_Sesudah'); } }; });
  }

  /* Tentang + statistik */
  function renderAbout() {
    var t = konten('Tentang')[0]; $('#tentang').hidden = false;
    if (t) { $('#tentang-judul').textContent = t.Judul; $('#tentang-isi').textContent = t.Isi_Teks; } else $('#tentang-isi').textContent = '';
    var st = S.boot.statistik || {}, ul = $('#stats'), items = [];
    if (st.cucian > 0) items.push({ n: st.cucian, l: 'Cucian selesai', f: 'int', d: 'Jumlah nota berstatus Selesai di sistem kami.' });
    if (st.pelanggan > 0) items.push({ n: st.pelanggan, l: 'Pelanggan terlayani', f: 'int', d: 'Pelanggan unik yang cucian-nya sudah selesai.' });
    if (st.rating > 0) items.push({ n: st.rating, l: 'Rating rata-rata', f: 'dec', d: 'Dari ' + (st.jumlahUlasan || 'beberapa') + ' ulasan yang sudah disetujui.' });
    if (st.tahun > 0) items.push({ n: st.tahun, l: 'Tahun beroperasi', f: 'int', d: 'Sejak ' + (new Date().getFullYear() - st.tahun) + '.' });
    var on = widgetOn('statistik') && items.length; ul.hidden = !on; $('#stats-note').textContent = on && st.mode === 'Manual' ? (st.keterangan || '') : '';
    if (!on) return;
    ul.innerHTML = items.map(function (x, i) { return '<li><button type="button" class="card stat" data-s="' + i + '"><strong data-n="' + x.n + '" data-f="' + x.f + '">0</strong><span>' + x.l + '</span></button></li>'; }).join('');
    $$('#stats .stat').forEach(function (b) { b.onclick = function () { var x = items[+b.dataset.s]; track('Statistik'); openModal('<h3 id="modal-title">' + esc(x.l) + '</h3><p class="muted">' + esc(x.d) + '</p>'); }; });
    var once = false; var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting && !once) { once = true; $$('#stats strong').forEach(function (e) { var to = parseFloat(e.dataset.n), dec = e.dataset.f === 'dec'; var fmt = function (v) { return dec ? v.toFixed(1).replace('.', ',') : Math.round(v).toLocaleString('id-ID') + (to >= 100 ? '+' : ''); }; if (RM) e.textContent = fmt(to); else { var t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / 1500); e.textContent = fmt(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); } }); io.disconnect(); } }, { threshold: .4 });
    io.observe(ul);
  }

  /* Testimoni */
  var testiFilter = 0, carTimer;
  function renderTesti() {
    var all = S.boot.testimoni || [];
    var fb = $('#testi-filter');
    fb.innerHTML = all.length ? ['Semua', 5, 4, 3].map(function (v) { return '<button class="chip' + ((v === 'Semua' ? 0 : v) === testiFilter ? ' on' : '') + '" type="button" data-f="' + (v === 'Semua' ? 0 : v) + '">' + (v === 'Semua' ? 'Semua' : v + ' ★') + '</button>'; }).join('') : '';
    $$('#testi-filter .chip').forEach(function (c) { c.onclick = function () { testiFilter = +c.dataset.f; renderTesti(); }; });
    var list = all.filter(function (t) { return !testiFilter || t.Rating === testiFilter; });
    $('#car-track').innerHTML = list.length ? list.map(function (t, i) {
      return '<button type="button" class="card testi" data-t="' + i + '">' + stars(t.Rating) + '<p>' + esc(t.Isi_Ulasan) + '</p><span class="who"><span class="ava">' + esc(String(t.Nama_Pelanggan).charAt(0).toUpperCase()) + '</span>' + esc(t.Nama_Pelanggan) + '</span></button>';
    }).join('') : '<p class="empty">' + (all.length ? 'Tidak ada ulasan dengan rating ini.' : 'Belum ada ulasan. Jadilah yang pertama!') + '</p>';
    $$('#car-track .testi').forEach(function (b) { b.onclick = function () { var t = list[+b.dataset.t]; track('Testimoni'); openModal('<h3 id="modal-title">' + esc(t.Nama_Pelanggan) + '</h3>' + stars(t.Rating) + '<p style="margin-top:12px">' + esc(t.Isi_Ulasan) + '</p>'); }; });
    var tr = $('#car-track'), step = function (d) { tr.scrollBy({ left: d * (tr.firstElementChild ? tr.firstElementChild.offsetWidth + 16 : 300), behavior: RM ? 'auto' : 'smooth' }); };
    $('#car-prev').onclick = function () { step(-1); }; $('#car-next').onclick = function () { step(1); };
    clearInterval(carTimer);
    if (list.length > 1 && !RM) { var hov = false; tr.onmouseenter = tr.onfocusin = function () { hov = true; }; tr.onmouseleave = tr.onfocusout = function () { hov = false; };
      carTimer = setInterval(function () { if (hov || document.hidden) return; if (tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 8) tr.scrollTo({ left: 0, behavior: 'smooth' }); else step(1); }, 6000); }
  }
  $('#btn-ulas').onclick = function () {
    track('Tulis_Ulasan'); var rate = 0;
    openModal('<h3 id="modal-title">Tulis Ulasan</h3><form id="ulas-form" class="form" style="padding:0;margin-top:8px" novalidate><div class="field"><label>Rating</label><div class="starpick" id="starpick">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-n="' + n + '" aria-label="' + n + ' bintang">' + ico('star') + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="ul-nama">Nama</label><input id="ul-nama" maxlength="60" required></div><div class="field"><label for="ul-isi">Ulasan</label><textarea id="ul-isi" rows="3" maxlength="500" required></textarea></div><div class="hp-trap" aria-hidden="true"><input id="ul-web" tabindex="-1" autocomplete="off"></div><p class="err" id="ul-err"></p><button class="btn btn-primary block" type="submit">Kirim Ulasan</button></form>');
    $$('#starpick button').forEach(function (b) { b.onclick = function () { rate = +b.dataset.n; $$('#starpick button').forEach(function (x) { x.classList.toggle('on', +x.dataset.n <= rate); }); }; });
    $('#ulas-form').onsubmit = function (e) {
      e.preventDefault(); var err = $('#ul-err'); err.textContent = '';
      if (!navigator.onLine) { err.textContent = 'Anda sedang offline.'; return; }
      apiPost('testimoni', { nama: $('#ul-nama').value, isi: $('#ul-isi').value, rating: rate, website: $('#ul-web').value, sid: SID }).then(function (r) {
        if (!r.success) { err.textContent = r.message; return; } closeModal(); toast(r.message);
      }).catch(function () { err.textContent = 'Gagal mengirim. Coba lagi.'; });
    };
  };

  /* FAQ */
  function renderFaq() {
    var f = S.boot.faq || []; $('#faq').hidden = !f.length || !widgetOn('faq');
    var draw = function (q) {
      q = (q || '').toLowerCase(); var hit = f.filter(function (x) { return !q || (x.Pertanyaan + ' ' + x.Jawaban).toLowerCase().indexOf(q) > -1; });
      var mark = function (s) { s = esc(s); if (!q) return s; var i = s.toLowerCase().indexOf(esc(q)); return i < 0 ? s : s.slice(0, i) + '<mark>' + s.slice(i, i + esc(q).length) + '</mark>' + s.slice(i + esc(q).length); };
      $('#faq-list').innerHTML = hit.length ? hit.map(function (x) { return '<details data-id="' + esc(x.ID_FAQ) + '"' + (q && hit.length === 1 ? ' open' : '') + '><summary>' + mark(x.Pertanyaan) + '</summary><div class="ans">' + mark(x.Jawaban) + '</div></details>'; }).join('') : '<p class="empty">Tidak ada yang cocok.</p>';
      $$('#faq-list details').forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) track('FAQ_' + d.dataset.id); }); });
    };
    draw(); $('#faq-q').oninput = function () { draw(this.value); };
    $('#faq-wa').href = waLink('Halo ' + (P().Nama_Usaha || 'Laundry Khan') + ', saya ada pertanyaan.');
  }

  /* Form pickup */
  function renderPickupForm() {
    var sel = $('#pf-layanan'), cur = sel.value;
    var opts = katalog().map(function (h) { return '<option data-kode="' + esc(h.Kode_Layanan) + '">' + esc(h.Nama) + '</option>'; });
    sel.innerHTML = opts.length ? opts.join('') : '<option>Cuci Lipat</option><option>Cuci Kering</option><option>Setrika</option>'; if (cur) sel.value = cur;
    var tgl = $('#pf-tgl'); var today = new Date(); var iso = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    tgl.min = iso; if (!tgl.value) tgl.value = iso;
  }
  function normHP(s) { var d = String(s).replace(/[^\d+]/g, ''); if (d.indexOf('+') > 0) return null; d = d.replace('+', ''); if (d[0] === '0') d = '62' + d.slice(1); else if (d[0] === '8') d = '62' + d; return /^628\d{8,11}$/.test(d) ? d : null; }
  function setErr(f, k, msg) { var e = $('.err[data-for="' + k + '"]', f); if (e) e.textContent = msg || ''; var i = f.elements[k]; if (i) i.classList.toggle('bad', !!msg); }
  $('#pickup-form').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, d = {}; ['nama', 'hp', 'alamat', 'layanan', 'kecepatan', 'tanggal', 'promo', 'catatan', 'website'].forEach(function (k) { d[k] = f.elements[k].value.trim(); });
    var ok = true;
    if (d.nama.length < 2) { setErr(f, 'nama', 'Nama wajib diisi.'); ok = false; } else setErr(f, 'nama');
    if (!normHP(d.hp)) { setErr(f, 'hp', 'Masukkan nomor HP Indonesia yang valid (08xx).'); ok = false; } else setErr(f, 'hp');
    if (d.alamat.length < 6) { setErr(f, 'alamat', 'Isi alamat penjemputan dengan lengkap.'); ok = false; } else setErr(f, 'alamat');
    if (!d.tanggal) { setErr(f, 'tanggal', 'Pilih tanggal jemput.'); ok = false; } else setErr(f, 'tanggal');
    if (!ok) { var b = $('.bad', f); b && b.focus(); return; }
    track('Form_Pickup');
    var btn = $('#pf-submit'); btn.disabled = true;
    if (!navigator.onLine || !apiOk()) { queuePickup(d); btn.disabled = false; f.reset(); renderPickupForm(); toast('Anda sedang offline. Pesanan disimpan dan dikirim otomatis saat sinyal kembali.', null, null, 7000); return; }
    apiPost('pickup', d).then(function (r) {
      btn.disabled = false;
      if (!r.success) { toast(r.message); return; }
      showDone(r.data.nota, d); f.reset(); renderPickupForm();
    }).catch(function () { queuePickup(d); btn.disabled = false; toast('Koneksi bermasalah. Pesanan disimpan dan akan dikirim otomatis.', null, null, 7000); });
  });
  function showDone(nota, d) {
    $('#pickup-form').hidden = true; var box = $('#pickup-done'); box.hidden = false;
    box.innerHTML = '<span class="circ">' + ico('check') + '</span><h3 class="headline" style="font-size:24px">Pesanan diterima!</h3><p class="muted">Nomor nota Anda</p><div class="nota-big tnum">' + esc(nota) + '</div><p class="muted sm">Simpan nomor ini untuk mengecek status cucian kapan saja.</p>' +
      '<div class="calc-act" style="justify-content:center"><a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink('Halo, saya sudah pesan pickup dengan nomor nota ' + nota + ' atas nama ' + d.nama + '.') + '"><span>Konfirmasi via WhatsApp</span></a><button class="btn btn-outline" id="done-track" type="button">Cek Status</button><button class="btn btn-ghost" id="done-again" type="button">Pesan Lagi</button></div>';
    $('#done-track').onclick = function () { $('#track-q').value = nota; go('#cek-status'); $('#track-form').requestSubmit(); };
    $('#done-again').onclick = function () { box.hidden = true; $('#pickup-form').hidden = false; };
    box.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' });
  }
  /* Antrean offline */
  function queue() { try { return JSON.parse(store.get('lk_queue') || '[]'); } catch (e) { return []; } }
  function queuePickup(d) { var q = queue(); d.key = Date.now() + '-' + Math.random().toString(36).slice(2, 6); q.push(d); store.set('lk_queue', JSON.stringify(q)); }
  var flushing = false;
  function flushQueue() {
    var q = queue(); if (!q.length || flushing || !navigator.onLine || !apiOk()) return; flushing = true;
    (function next() {
      var q2 = queue(); if (!q2.length) { flushing = false; return; } var d = q2[0];
      apiPost('pickup', d).then(function (r) {
        if (!r.success && r.code !== 'RATE_LIMIT') { /* data tidak valid: buang agar tidak macet */ }
        if (r.success || r.code !== 'RATE_LIMIT') { store.set('lk_queue', JSON.stringify(queue().slice(1))); if (r.success) toast('Pesanan pickup tersimpan telah terkirim. Nomor nota: ' + r.data.nota, null, null, 8000); next(); } else flushing = false;
      }).catch(function () { flushing = false; });
    })();
  }

  /* Cek status */
  var TSTEPS = ['Menunggu Pickup', 'Dijemput', 'Diterima', 'Dicuci', 'Disetrika', 'Siap Diambil', 'Diantar', 'Selesai'];
  $('#track-form').addEventListener('submit', function (e) {
    e.preventDefault(); var q = $('#track-q').value.trim(), err = $('#track-err'), out = $('#track-out'); err.hidden = true; out.innerHTML = '';
    if (!navigator.onLine) { err.textContent = 'Anda sedang offline. Cek status memerlukan koneksi internet.'; err.hidden = false; return; }
    if (!apiOk()) { err.textContent = 'Layanan belum dikonfigurasi.'; err.hidden = false; return; }
    if (q.length < 5) { err.textContent = 'Masukkan nomor HP atau nomor nota yang valid.'; err.hidden = false; return; }
    var btn = $('button', e.target); btn.disabled = true; track('Cek_Status');
    apiGet('cekStatus', { q: q, sid: SID }).then(function (r) {
      btn.disabled = false;
      if (!r.success) { err.textContent = r.message; err.hidden = false; return; }
      if (!r.data.length) { out.innerHTML = '<p class="empty">' + esc(r.message || 'Tidak ditemukan.') + '</p>'; return; }
      out.innerHTML = r.data.map(function (t) {
        var idx = TSTEPS.indexOf(t.status), cancel = t.status === 'Dibatalkan';
        return '<div class="trk"><div class="trk-h"><div><strong class="tnum">' + esc(t.nota) + '</strong><br><span class="muted sm">' + esc(t.layanan) + ' · masuk ' + fmtTgl(t.masuk) + '</span></div><span class="pill ' + pillClass(t.status) + '">' + esc(t.status) + '</span></div>' +
          (cancel ? '' : '<div class="trk-steps">' + TSTEPS.map(function (s, i) { return '<div class="trk-step' + (i <= idx ? ' ok' : '') + (i === idx ? ' now' : '') + '">' + s + '</div>'; }).join('') + '</div>') +
          '<p class="sm" style="margin-top:12px">' + (t.estimasi ? 'Estimasi selesai: <strong>' + fmtTgl(t.estimasi) + '</strong>' : 'Estimasi selesai akan ditentukan setelah cucian ditimbang.') + '</p></div>';
      }).join('');
    }).catch(function () { btn.disabled = false; err.textContent = 'Gagal terhubung ke server. Coba lagi.'; err.hidden = false; });
  });

  /* Footer & WA */
  function renderFooter() {
    var p = P(); $('#f-info').textContent = p.Info_Footer || '';
    $('#f-layanan').innerHTML = konten('Layanan').map(function (k) { return '<li><a href="#layanan">' + esc(k.Judul) + '</a></li>'; }).join('');
    var c = []; if (p.Alamat) c.push('<li>' + ico('map-pin') + '<span>' + esc(p.Alamat) + '</span></li>');
    if (p.Telepon) c.push('<li>' + ico('phone-call') + '<a href="tel:' + esc(String(p.Telepon).replace(/[^\d+]/g, '')) + '">' + esc(p.Telepon) + '</a></li>');
    if (p.Email) c.push('<li>' + ico('mail') + '<a href="mailto:' + esc(p.Email) + '">' + esc(p.Email) + '</a></li>');
    $('#f-kontak').innerHTML = c.join(''); $('#f-jam').textContent = p.Jam_Buka ? 'Jam operasional: ' + p.Jam_Buka + ' – ' + p.Jam_Tutup + ' WIB' : '';
    var so = []; [['Link_Instagram', 'instagram', 'Instagram'], ['Link_Facebook', 'facebook', 'Facebook']].forEach(function (x) { if (p[x[0]]) so.push('<a href="' + esc(p[x[0]]) + '" target="_blank" rel="noopener" aria-label="' + x[2] + '">' + ico(x[1]) + '</a>'); });
    if (p.Link_TikTok) so.push('<a href="' + esc(p.Link_TikTok) + '" target="_blank" rel="noopener" aria-label="TikTok">TT</a>');
    $('#f-social').innerHTML = so.join(''); $('#f-copy').textContent = '© ' + new Date().getFullYear() + ' ' + (p.Nama_Usaha || 'Laundry Khan') + '. Semua hak dilindungi.';
  }
  var sapaOnce = false, curSec = 'beranda';
  function renderWA() {
    var btn = $('#wa-btn'), n = P().Nama_Usaha || 'Laundry Khan';
    var upd = function () { var m = { layanan: 'saya ingin tanya layanan', harga: 'saya ingin tanya harga', kalkulator: 'saya ingin tanya estimasi biaya', 'cara-kerja': 'saya ingin tanya cara kerja', pesan: 'saya ingin pesan pickup', faq: 'saya ada pertanyaan' }; btn.href = waLink('Halo ' + n + ', ' + (m[curSec] || 'saya ingin bertanya') + '.'); };
    upd(); btn._upd = upd;
    if (!sapaOnce && widgetOn('wa_melayang') && !sessionStorage.getItem('lk_sapa')) { setTimeout(function () { sapaOnce = true; try { sessionStorage.setItem('lk_sapa', '1'); } catch (e) { } var b = $('#wa-bubble'); b.textContent = widgetCfg('wa_melayang').sapaan || 'Halo! Ada yang bisa kami bantu?'; b.hidden = false; setTimeout(function () { b.hidden = true; }, 7000); }, 6000); }
  }

  /* ---------------- Navigasi, scroll, reveal ---------------- */
  var ids = ['beranda', 'layanan', 'harga', 'cara-kerja', 'tentang', 'kontak'];
  function moveLine() { var on = $('#menu a.on'), ln = $('#menu-line'); if (on && on.offsetParent) { ln.style.left = on.offsetLeft + 'px'; ln.style.width = on.offsetWidth + 'px'; } else ln.style.width = '0'; }
  function setupSpy() {
    var sections = ids.map(function (i) { return document.getElementById(i); }).filter(Boolean);
    var allSec = $$('main section[id], footer[id]');
    var onScroll = function () {
      $('#nav').classList.toggle('small', scrollY > 60); $('#to-top').hidden = scrollY < 600; stepProgress();
      var y = scrollY + 140, cur = 'beranda'; sections.forEach(function (s) { if (!s.hidden && s.offsetTop <= y) cur = s.id; });
      if (innerHeight + scrollY >= document.body.scrollHeight - 4) cur = 'kontak';
      $$('#menu a').forEach(function (a) { a.classList.toggle('on', a.dataset.sec === cur); });
      var cs = cur; allSec.forEach(function (s) { if (!s.hidden && s.offsetTop <= y) cs = s.id; }); if (cs !== curSec) { curSec = cs; var b = $('#wa-btn'); b._upd && b._upd(); }
      $$('#bottom-nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href').slice(1) === cs); });
      moveLine();
    };
    if (!setupSpy.bound) { addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', moveLine); setupSpy.bound = true; }
    onScroll();
  }
  var io2;
  function observeReveal() {
    if (!('IntersectionObserver' in window)) { $$('.reveal').forEach(function (e) { e.classList.add('in'); }); return; }
    io2 = io2 || new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io2.unobserve(x.target); } }); }, { threshold: .08 });
    $$('.reveal:not(.in)').forEach(function (e) { io2.observe(e); });
  }
  $('#burger').onclick = function () { var d = $('#drawer'), open = d.hidden; d.hidden = !open; this.setAttribute('aria-expanded', open); };
  $('#drawer').addEventListener('click', function (e) { if (e.target.closest('a')) { this.hidden = true; $('#burger').setAttribute('aria-expanded', 'false'); } });
  $('#to-top').onclick = function () { scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); };
  $('#modal').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ---------------- PWA ---------------- */
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function dismissed() { var t = Number(store.get('lk_pwa_dismiss') || 0); return t && Date.now() - t < 14 * 864e5; }
  function canOffer() { return !standalone && !dismissed() && P().PWA_Aktif !== 'FALSE' && (S.installEvt || isIOS); }
  window.updateInstallUI = updateInstallUI;
  function updateInstallUI() { var show = canOffer(); $('#btn-install-nav').hidden = !show; $('#btn-install-drawer').hidden = !show; }
  function maybeInstallBanner() { if (!canOffer()) return; var b = $('#install-banner'); b.classList.toggle('has-bn', matchMedia('(display-mode: standalone)').matches); b.hidden = false; }
  function doInstall() {
    if (S.installEvt) { S.installEvt.prompt(); S.installEvt.userChoice.then(function (c) { if (c.outcome === 'accepted') store.set('lk_pwa_dismiss', String(Date.now())); S.installEvt = null; updateInstallUI(); $('#install-banner').hidden = true; }); return; }
    if (isIOS) openModal('<h3 id="modal-title">Pasang di iPhone</h3><p class="muted">Buka halaman ini di Safari, lalu:</p><ol class="ios-steps"><li><span>Ketuk tombol <strong>Bagikan</strong> ' + ico('share') + ' di bilah bawah Safari</span></li><li><span>Pilih <strong>Tambah ke Layar Utama</strong> ' + ico('square-plus') + '</span></li><li><span>Ketuk <strong>Tambah</strong> di pojok kanan atas</span></li></ol><p class="muted sm" style="margin-top:12px">Ikon Laundry Khan akan muncul di layar utama Anda.</p>');
    $('#install-banner').hidden = true;
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installEvt = e; updateInstallUI(); if (store.get('lk_visits') > 1) setTimeout(maybeInstallBanner, 4000); });
  window.addEventListener('appinstalled', function () { track('Pasang_PWA'); store.set('lk_pwa_dismiss', String(Date.now())); $('#install-banner').hidden = true; updateInstallUI(); flush(); });
  ['#btn-install-nav', '#btn-install-drawer', '#install-go'].forEach(function (s) { $(s).onclick = doInstall; });
  $('#install-later').onclick = function () { store.set('lk_pwa_dismiss', String(Date.now())); $('#install-banner').hidden = true; updateInstallUI(); };
  store.set('lk_visits', String((Number(store.get('lk_visits')) || 0) + 1));
  if (standalone && !sessionStorage.getItem('lk_app_open')) { try { sessionStorage.setItem('lk_app_open', '1'); } catch (e) { } track('Buka_Mode_App'); }
  if (isIOS && !standalone) { setTimeout(function () { if (Number(store.get('lk_visits')) > 1) maybeInstallBanner(); }, 8000); }

  function netUI() { $('#offline-bar').hidden = navigator.onLine; if (navigator.onLine) flushQueue(); }
  window.addEventListener('online', netUI); window.addEventListener('offline', netUI);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        function prompt(w) { toast('Versi baru tersedia', 'Muat Ulang', function () { w.postMessage({ type: 'SKIP_WAITING' }); }, 0); }
        if (reg.waiting && navigator.serviceWorker.controller) prompt(reg.waiting);
        reg.addEventListener('updatefound', function () { var w = reg.installing; w && w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) prompt(w); }); });
      }).catch(function () { });
      var reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloaded) return; reloaded = true; location.reload(); });
    });
  }

  /* ---------------- Mulai ---------------- */
  hydrate(document); netUI();
  if (!$('#price-table').querySelector('thead').innerHTML) { /* kerangka awal sebelum data */ }
  loadBoot(); flushQueue();
  // Tautan dari nota/WhatsApp: index.html?cek=LK-... otomatis mengecek status
  (function () { var c = new URLSearchParams(location.search).get('cek'); if (c) { $('#track-q').value = c; setTimeout(function () { $('#track-form').requestSubmit(); go('#cek-status'); }, 600); } })();
  setInterval(function () { if (S.boot) { renderPromo(); } }, 300000);
})();
