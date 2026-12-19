/* ============================================================
   Laundry Khan — Panel staf (Kasir, Antrean, Dashboard, Admin)
   Login: Google Identity Services. Token ID dikirim di setiap permintaan
   dan diverifikasi + dicek perannya oleh server (GAS) pada setiap aksi.
   ============================================================ */
(function () {
  'use strict';
  var CFG = window.LK_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rp = function (n) { return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ss = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }, del: function (k) { try { sessionStorage.removeItem(k); } catch (e) { } } };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };

  var A = { me: null, tok: null, cat: null, pg: {}, tab: null };
  var STATUS = ['Menunggu Pickup', 'Dijemput', 'Diterima', 'Dicuci', 'Disetrika', 'Siap Diambil', 'Diantar', 'Selesai', 'Dibatalkan'];
  var ROLE_ST = { Owner: STATUS, Kasir: STATUS, Produksi: ['Diterima', 'Dicuci', 'Disetrika', 'Siap Diambil'], Kurir: ['Dijemput', 'Diantar', 'Selesai'] };
  var NEXT = { 'Menunggu Pickup': ['Dijemput'], 'Dijemput': ['Diterima'], 'Diterima': ['Dicuci'], 'Dicuci': ['Disetrika'], 'Disetrika': ['Siap Diambil'], 'Siap Diambil': ['Diantar', 'Selesai'], 'Diantar': ['Selesai'] };
  var TABS = { kasir: ['Kasir', 'calculator', ['Owner', 'Kasir']], antrean: ['Antrean', 'clipboard-list', ['Owner', 'Kasir', 'Produksi', 'Kurir']], dashboard: ['Dashboard', 'layout-dashboard', ['Owner']], admin: ['Admin', 'settings', ['Owner']] };

  /* ---------- util ---------- */
  function toast(msg, ms) { var t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>'; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, ms || 4000); }
  function pillClass(s) { return s === 'Menunggu Pickup' ? 'pending' : s === 'Siap Diambil' ? 'ready' : s === 'Selesai' ? 'done' : s === 'Dibatalkan' ? 'cancel' : 'process'; }
  function fmtTgl(iso) { if (!iso) return '-'; var d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function hydrate(r) { window.hydrateIcons && window.hydrateIcons(r); }
  function openModal(html) { $('#modal-body').innerHTML = html; hydrate($('#modal-body')); $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; }
  $('#modal').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  function normHP(s) { var d = String(s).replace(/[^\d+]/g, ''); d = d.replace('+', ''); if (d[0] === '0') d = '62' + d.slice(1); else if (d[0] === '8') d = '62' + d; return /^628\d{8,11}$/.test(d) ? d : null; }
  function busy(btn, on) { if (btn) { btn.disabled = on; } }

  /* ---------- API ---------- */
  function api(action, data) {
    if (!A.tok) return Promise.reject(new Error('Belum login'));
    return fetch(CFG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, data: data || {}, idToken: A.tok }) })
      .then(function (r) { return r.json(); }).then(function (r) {
        if (!r.success) { if (r.code === 'AUTH') { logout('Sesi berakhir. Silakan login ulang.'); } var e = new Error(r.message || 'Gagal'); e.code = r.code; throw e; }
        return r;
      });
  }
  function fail(e) { toast(e.message || 'Terjadi kesalahan', 6000); }

  /* ---------- Login ---------- */
  function jwtExp(t) { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch (e) { return 0; } }
  function initGoogle() {
    if (!window.google || !google.accounts) { setTimeout(initGoogle, 300); return; }
    google.accounts.id.initialize({ client_id: CFG.GOOGLE_CLIENT_ID, callback: function (r) { onCred(r.credential); }, auto_select: true, cancel_on_tap_outside: false });
    google.accounts.id.renderButton($('#g-btn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'id' });
  }
  function onCred(tok) {
    A.tok = tok; ss.set('lk_tok', tok); $('#login-err').textContent = '';
    api('me').then(function (r) { A.me = r.data; start(); }).catch(function (e) { A.tok = null; ss.del('lk_tok'); $('#login-err').textContent = e.message; });
  }
  function logout(msg) {
    A.tok = null; A.me = null; ss.del('lk_tok'); $('#app').hidden = true; $('#login').hidden = false; $('#login-err').textContent = msg || '';
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
  }
  $('#logout').onclick = function () { logout(); };

  /* ---------- Shell ---------- */
  function start() {
    $('#login').hidden = true; $('#app').hidden = false; $('#who').textContent = A.me.Nama + ' · ' + A.me.Peran;
    var tabs = Object.keys(TABS).filter(function (k) { return TABS[k][2].indexOf(A.me.Peran) > -1; });
    $('#tabs').innerHTML = tabs.map(function (k) { return '<button type="button" data-t="' + k + '"><span data-i="' + TABS[k][1] + '"></span><span>' + TABS[k][0] + '</span></button>'; }).join('');
    hydrate($('#tabs'));
    $$('#tabs button').forEach(function (b) { b.onclick = function () { show(b.dataset.t); }; });
    var q = new URLSearchParams(location.search).get('tab');
    show(tabs.indexOf(q) > -1 ? q : (A.me.Peran === 'Kasir' || A.me.Peran === 'Owner' ? 'kasir' : 'antrean'));
    // Refresh token sebelum kedaluwarsa (token ID berlaku ±1 jam)
    clearInterval(start.t); start.t = setInterval(function () { if (A.tok && jwtExp(A.tok) - Date.now() < 5 * 60000 && window.google) google.accounts.id.prompt(); }, 60000);
  }
  function show(t) {
    A.tab = t; $$('.view').forEach(function (v) { v.hidden = v.id !== 'v-' + t; });
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    ({ kasir: viewKasir, antrean: viewAntrean, dashboard: viewDashboard, admin: viewAdmin })[t]();
    history.replaceState(null, '', '?tab=' + t); window.scrollTo(0, 0);
  }
  $('#theme').onclick = function () { var d = document.documentElement.dataset.theme === 'dark'; document.documentElement.dataset.theme = d ? 'light' : 'dark'; ls.set('lk_theme', d ? 'light' : 'dark'); };
  (function () { var t = ls.get('lk_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); document.documentElement.dataset.theme = t; })();
  window.addEventListener('online', function () { $('#offline-bar').hidden = true; }); window.addEventListener('offline', function () { $('#offline-bar').hidden = false; });

  /* ============================================================
     KASIR
     ============================================================ */
  var K = null;
  function newK() { return { cust: null, nota: null, speed: 'Reguler', lines: [{ kode: '', qty: 1, kondisi: '' }] }; }
  function viewKasir(prefill) {
    var v = $('#v-kasir'); if (!K || prefill === 'reset') K = newK();
    if (prefill && prefill !== 'reset') K = prefill;
    var load = A.cat ? Promise.resolve() : api('katalogKasir').then(function (r) { A.cat = r.data; });
    v.innerHTML = '<h1>Kasir</h1><p class="muted">Memuat katalog…</p>';
    load.then(function () { drawKasir(); }).catch(fail);
  }
  function price(kode, sp) { var h = A.cat.harga.filter(function (x) { return x.Kode_Layanan === kode; })[0]; if (!h) return 0; return Number(sp === 'Ekspres' ? h.Harga_Ekspres : sp === 'Premium' ? h.Harga_Premium : h.Harga) || Number(h.Harga) || 0; }
  function drawKasir() {
    var v = $('#v-kasir'), c = K.cust; if (!K.lines[0].kode) K.lines[0].kode = A.cat.harga[0] && A.cat.harga[0].Kode_Layanan;
    v.innerHTML = '<h1>Kasir' + (K.nota ? ' — Lengkapi ' + esc(K.nota) : '') + '</h1>' +
      '<div class="grid2" style="align-items:start"><div>' +
      '<div class="card panel"><h2>Pelanggan</h2>' + (c && c.ID_Pelanggan ?
        '<div class="row"><div><strong>' + esc(c.Nama) + '</strong><br><span class="muted sm">' + esc(c.No_HP) + (c.Saldo_Deposit ? ' · Deposit ' + rp(c.Saldo_Deposit) : '') + '</span></div>' + (K.nota ? '' : '<button class="btn btn-ghost btn-sm" id="k-clear" type="button">Ganti</button>') + '</div>' :
        '<div class="field"><label for="k-q">Cari pelanggan (nama / HP)</label><input id="k-q" autocomplete="off" placeholder="Ketik minimal 3 karakter"></div><div class="cust-hit" id="k-hit"></div>' +
        '<div class="row" style="margin-top:12px"><div class="field"><label for="k-nama">Atau pelanggan baru: nama</label><input id="k-nama" value="' + esc(c && c.Nama || '') + '"></div><div class="field"><label for="k-hp">No. HP</label><input id="k-hp" inputmode="tel" placeholder="08xx" value="' + esc(c && c.No_HP || '') + '"></div></div>') + '</div>' +
      '<div class="card panel"><h2>Layanan</h2><div class="seg" role="radiogroup" aria-label="Kecepatan">' + ['Reguler', 'Ekspres', 'Premium'].map(function (s) { return '<label><input type="radio" name="k-sp" value="' + s + '"' + (K.speed === s ? ' checked' : '') + '><span>' + s + '</span></label>'; }).join('') + '</div>' +
      '<div class="items" id="k-items" style="margin-top:12px"></div><button class="btn btn-ghost btn-sm" id="k-add" type="button" style="margin-top:8px"><span data-i="plus"></span><span>Tambah item</span></button></div></div>' +
      '<div><div class="card panel"><h2>Pembayaran</h2><div class="row"><div class="field"><label for="k-diskon">Diskon (Rp)</label><input id="k-diskon" type="number" min="0" step="500" value="0"></div>' +
      (c && c.Saldo_Deposit > 0 ? '<div class="field"><label for="k-dep">Pakai deposit (Rp)</label><input id="k-dep" type="number" min="0" max="' + c.Saldo_Deposit + '" value="0"></div>' : '') + '</div>' +
      '<div class="row" style="margin-top:12px"><div class="field"><label for="k-metode">Metode</label><select id="k-metode"><option>Tunai</option><option>Transfer</option><option>QRIS</option></select></div><div class="field"><label for="k-rak">No. rak</label><input id="k-rak" maxlength="20"></div></div>' +
      '<div class="field" style="margin-top:12px"><label for="k-cat">Catatan</label><input id="k-cat" maxlength="200"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-weight:500"><input type="checkbox" id="k-lunas" checked> Sudah dibayar lunas</label></div>' +
      '<div class="sum" id="k-sum"></div><p class="err" id="k-err" role="alert"></p><button class="btn btn-primary btn-lg block" id="k-save" type="button" style="margin-top:12px"><span data-i="printer"></span><span>Simpan & Cetak Nota</span></button></div></div>';
    hydrate(v); drawItems(); kSum();
    var clr = $('#k-clear'); if (clr) clr.onclick = function () { K.cust = null; drawKasir(); };
    $$('input[name="k-sp"]').forEach(function (r) { r.onchange = function () { K.speed = r.value; kSum(); }; });
    $('#k-add').onclick = function () { K.lines.push({ kode: A.cat.harga[0].Kode_Layanan, qty: 1, kondisi: '' }); drawItems(); kSum(); };
    ['k-diskon', 'k-dep'].forEach(function (id) { var e = $('#' + id); if (e) e.oninput = kSum; });
    var q = $('#k-q'); if (q) { var t; q.oninput = function () { clearTimeout(t); t = setTimeout(function () { if (q.value.trim().length < 3) { $('#k-hit').innerHTML = ''; return; } api('pelangganCari', { q: q.value }).then(function (r) { $('#k-hit').innerHTML = r.data.length ? r.data.map(function (p, i) { return '<button type="button" class="chip" data-p="' + i + '">' + esc(p.Nama) + ' · ' + esc(p.No_HP) + '</button>'; }).join('') : '<span class="muted sm">Tidak ditemukan — isi data pelanggan baru di bawah.</span>'; $$('#k-hit .chip').forEach(function (b) { b.onclick = function () { K.cust = r.data[+b.dataset.p]; drawKasir(); }; }); }).catch(fail); }, 300); }; }
    $('#k-save').onclick = saveNota;
  }
  function drawItems() {
    $('#k-items').innerHTML = K.lines.map(function (l, i) {
      var h = A.cat.harga.filter(function (x) { return x.Kode_Layanan === l.kode; })[0], kg = h && String(h.Satuan).toLowerCase() === 'kg';
      return '<div class="item-row"><div class="field"><label>Layanan</label><select data-k="kode" data-n="' + i + '">' + A.cat.harga.map(function (x) { return '<option value="' + esc(x.Kode_Layanan) + '"' + (x.Kode_Layanan === l.kode ? ' selected' : '') + '>' + esc(x.Nama) + ' (' + esc(x.Satuan) + ')</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>' + (kg ? 'Kg' : 'Jml') + '</label><input type="number" inputmode="decimal" min="0" step="' + (kg ? '0.1' : '1') + '" data-k="qty" data-n="' + i + '" value="' + l.qty + '"></div>' +
        '<div class="field kond"><label>Kondisi awal</label><input data-k="kondisi" data-n="' + i + '" value="' + esc(l.kondisi) + '" placeholder="mis. ada noda di kerah"></div>' +
        (K.lines.length > 1 ? '<button class="btn btn-ghost btn-sm" type="button" data-del="' + i + '" aria-label="Hapus">' + ico('x') + '</button>' : '<span></span>') + '</div>';
    }).join('');
    $$('#k-items [data-k]').forEach(function (e) { e.oninput = e.onchange = function () { var l = K.lines[+e.dataset.n]; l[e.dataset.k] = e.dataset.k === 'qty' ? (parseFloat(e.value) || 0) : e.value; if (e.dataset.k === 'kode') drawItems(); kSum(); }; });
    $$('#k-items [data-del]').forEach(function (b) { b.onclick = function () { K.lines.splice(+b.dataset.del, 1); drawItems(); kSum(); }; });
  }
  function kTotals() {
    var tot = 0; K.lines.forEach(function (l) { tot += Math.round(price(l.kode, K.speed) * (l.qty || 0)); });
    var dis = Math.min(tot, Math.max(0, Math.round(Number($('#k-diskon') && $('#k-diskon').value) || 0)));
    var dep = Math.max(0, Math.round(Number($('#k-dep') && $('#k-dep').value) || 0));
    return { tot: tot, dis: dis, dep: dep, bayar: tot - dis };
  }
  function kSum() { var t = kTotals(); $('#k-sum').innerHTML = '<div><span>Subtotal</span><span class="tnum">' + rp(t.tot) + '</span></div><div><span>Diskon</span><span class="tnum">- ' + rp(t.dis) + '</span></div>' + (t.dep ? '<div><span>Deposit</span><span class="tnum">- ' + rp(Math.min(t.dep, t.bayar)) + '</span></div>' : '') + '<div><strong>Total bayar</strong><span class="big tnum">' + rp(t.bayar - Math.min(t.dep, t.bayar)) + '</span></div>'; }
  function saveNota() {
    var err = $('#k-err'); err.textContent = ''; var c = K.cust, d = { kecepatan: K.speed, nota: K.nota || undefined };
    if (c && c.ID_Pelanggan) d.idPelanggan = c.ID_Pelanggan; else { d.nama = ($('#k-nama').value || '').trim(); d.hp = ($('#k-hp').value || '').trim(); if (d.nama.length < 2) { err.textContent = 'Nama pelanggan wajib diisi.'; return; } if (!normHP(d.hp)) { err.textContent = 'Masukkan nomor HP Indonesia yang valid (08xx).'; return; } }
    d.items = K.lines.filter(function (l) { return l.kode; }).map(function (l) { return { kode: l.kode, jumlah: l.qty, kondisi: l.kondisi }; });
    if (d.items.some(function (i) { return !(i.jumlah > 0); })) { err.textContent = 'Berat/jumlah harus lebih dari nol.'; return; }
    d.diskon = kTotals().dis; d.pakaiDeposit = kTotals().dep; d.metodeBayar = $('#k-metode').value; d.noRak = $('#k-rak').value; d.catatan = $('#k-cat').value; d.lunas = $('#k-lunas').checked;
    var b = $('#k-save'); busy(b, true);
    api('transaksiBuat', d).then(function (r) { toast(r.message); return api('transaksiDetail', { nota: r.data.nota }); })
      .then(function (r) { cetakNota(r.data); K = newK(); drawKasir(); }).catch(function (e) { err.textContent = e.message; }).then(function () { busy(b, false); });
  }

  /* Nota */
  function cetakNota(d) {
    var t = d.transaksi, url = location.href.replace(/staff\.html.*$/, '') + 'index.html?cek=' + encodeURIComponent(t.No_Nota) + '#cek-status', qr = '';
    try { var q = qrcode(0, 'M'); q.addData(url); q.make(); qr = q.createSvgTag({ scalable: true }); } catch (e) { /* pustaka QR gagal dimuat */ }
    var tot = Number(t.Total_Harga) || 0, dis = Number(t.Diskon) || 0;
    printHtml('<h2>Laundry Khan</h2><p class="c">Laundry Kiloan & Satuan</p><hr><table><tr><td>Nota</td><td>' + esc(t.No_Nota) + '</td></tr><tr><td>Tanggal</td><td>' + fmtTgl(t.Tanggal_Masuk) + '</td></tr><tr><td>Pelanggan</td><td>' + esc(t.Nama) + '</td></tr><tr><td>Layanan</td><td>' + esc(t.Jenis_Layanan) + '</td></tr><tr><td>Estimasi</td><td>' + fmtTgl(t.Estimasi_Selesai) + '</td></tr>' + (t.No_Rak ? '<tr><td>Rak</td><td>' + esc(t.No_Rak) + '</td></tr>' : '') + '</table><hr><table>' +
      d.items.map(function (i) { return '<tr><td>' + esc(i.Jenis_Item) + '<br>&nbsp;' + i.Jumlah + ' x ' + Number(i.Harga_Satuan).toLocaleString('id-ID') + (i.Kondisi_Awal ? '<br>&nbsp;<i>' + esc(i.Kondisi_Awal) + '</i>' : '') + '</td><td>' + Number(i.Subtotal).toLocaleString('id-ID') + '</td></tr>'; }).join('') +
      '</table><hr><table><tr><td>Subtotal</td><td>' + rp(tot) + '</td></tr>' + (dis ? '<tr><td>Diskon</td><td>- ' + rp(dis) + '</td></tr>' : '') + '<tr><td><b>TOTAL</b></td><td><b>' + rp(tot - dis) + '</b></td></tr><tr><td>Status</td><td>' + esc(t.Status_Bayar) + (t.Metode_Bayar ? ' (' + esc(t.Metode_Bayar) + ')' : '') + '</td></tr></table><hr>' +
      '<p class="c">Cek status cucian:</p><p class="c">' + qr + '</p><p class="c">Terima kasih!</p><p class="c" style="font-size:10px">Barang yang tidak diambil &gt; 30 hari bukan tanggung jawab kami.</p>');
  }
  function printHtml(html, wide) { var n = $('#nota-print'); n.innerHTML = html; document.body.classList.toggle('print-wide', !!wide); setTimeout(function () { window.print(); }, 80); }

  /* ============================================================
     ANTREAN
     ============================================================ */
  var Q = { filter: 'aktif', q: '' };
  function viewAntrean() {
    var v = $('#v-antrean'); var filters = ['aktif'].concat(A.me.Peran === 'Produksi' ? ['Diterima', 'Dicuci', 'Disetrika', 'Siap Diambil'] : A.me.Peran === 'Kurir' ? ['Menunggu Pickup', 'Dijemput', 'Siap Diambil', 'Diantar'] : STATUS.filter(function (s) { return s !== 'Dibatalkan'; }));
    v.innerHTML = '<h1>Antrean</h1><div class="row" style="margin-bottom:12px"><div class="field"><label for="q-q" class="sr">Cari</label><div class="input-icon"><span data-i="search"></span><input id="q-q" type="search" placeholder="No. nota, no. rak, nama, atau HP" value="' + esc(Q.q) + '"></div></div><button class="btn btn-outline btn-sm" id="q-ref" type="button"><span data-i="refresh-cw"></span><span>Muat ulang</span></button></div>' +
      '<div class="filters" style="justify-content:flex-start" id="q-f">' + filters.map(function (f) { return '<button class="chip' + (Q.filter === f ? ' on' : '') + '" data-f="' + esc(f) + '" type="button">' + (f === 'aktif' ? 'Semua aktif' : f) + '</button>'; }).join('') + '</div><div id="q-list" class="q-list"><p class="muted">Memuat…</p></div>';
    hydrate(v);
    $$('#q-f .chip').forEach(function (c) { c.onclick = function () { Q.filter = c.dataset.f; viewAntrean(); }; });
    var t; $('#q-q').oninput = function () { Q.q = this.value; clearTimeout(t); t = setTimeout(loadQ, 350); }; $('#q-ref').onclick = loadQ; loadQ();
  }
  function loadQ() {
    api('transaksiList', { status: Q.filter, q: Q.q }).then(function (r) {
      var box = $('#q-list'); if (!box) return;
      if (!r.data.length) { box.innerHTML = '<p class="empty card">Tidak ada cucian pada filter ini.</p>'; return; }
      var allowed = ROLE_ST[A.me.Peran], canPay = ['Owner', 'Kasir'].indexOf(A.me.Peran) > -1;
      box.innerHTML = r.data.map(function (t, i) {
        var next = (NEXT[t.Status_Terkini] || []).filter(function (s) { return allowed.indexOf(s) > -1; });
        var needWeigh = t.Sumber === 'Web' && !(Number(t.Total_Harga) > 0) && ['Menunggu Pickup', 'Dijemput', 'Diterima'].indexOf(t.Status_Terkini) > -1 && canPay;
        var wa = normHP(t.No_HP);
        return '<div class="card q-card"><div class="q-head"><div><strong class="tnum">' + esc(t.No_Nota) + '</strong> ' + (t.Jenis_Layanan !== 'Reguler' ? '<span class="tag-speed">' + esc(t.Jenis_Layanan) + '</span>' : '') + '<br><span>' + esc(t.Nama) + '</span></div><span class="pill ' + pillClass(t.Status_Terkini) + '">' + esc(t.Status_Terkini) + '</span></div>' +
          '<div class="q-meta"><span>Est. ' + fmtTgl(t.Estimasi_Selesai) + '</span>' + (t.No_Rak ? '<span>Rak ' + esc(t.No_Rak) + '</span>' : '') + '<span>' + (Number(t.Total_Harga) > 0 ? rp(Number(t.Total_Harga) - Number(t.Diskon)) + ' · ' + esc(t.Status_Bayar) : 'Belum ditimbang') + '</span>' + (t.Alamat_Pickup && ['Menunggu Pickup', 'Dijemput', 'Siap Diambil', 'Diantar'].indexOf(t.Status_Terkini) > -1 ? '<span>' + esc(t.Alamat_Pickup || t.Alamat) + '</span>' : '') + '</div>' +
          (t.Catatan ? '<div class="sm muted">' + esc(t.Catatan) + '</div>' : '') +
          '<div class="q-act">' + (needWeigh ? '<button class="btn btn-primary btn-sm" data-act="weigh" data-i2="' + i + '" type="button">Timbang & Buat Nota</button>' : '') +
          next.map(function (s, j) { return '<button class="btn ' + (j === 0 && !needWeigh ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-act="st" data-s="' + esc(s) + '" data-i2="' + i + '" type="button">→ ' + s + '</button>'; }).join('') +
          '<select data-act="sel" data-i2="' + i + '" aria-label="Ubah status"><option value="">Ubah status…</option>' + allowed.filter(function (s) { return s !== t.Status_Terkini; }).map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select>' +
          (canPay && t.Status_Bayar !== 'Lunas' && Number(t.Total_Harga) > 0 ? '<button class="btn btn-gold btn-sm" data-act="pay" data-i2="' + i + '" type="button">Bayar</button>' : '') +
          (Number(t.Total_Harga) > 0 ? '<button class="btn btn-ghost btn-sm" data-act="nota" data-i2="' + i + '" type="button">Nota</button>' : '') +
          (wa ? '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Halo ' + t.Nama + ', cucian Anda (' + t.No_Nota + ') berstatus: ' + t.Status_Terkini + '.') + '">WhatsApp</a>' : '') +
          '</div></div>';
      }).join('');
      var rows = r.data;
      $$('#q-list [data-act]').forEach(function (e) {
        var ev = e.tagName === 'SELECT' ? 'onchange' : 'onclick';
        e[ev] = function () {
          var t = rows[+e.dataset.i2], a = e.dataset.act;
          if (a === 'st') return setStatus(t, e.dataset.s);
          if (a === 'sel') { if (e.value) setStatus(t, e.value); return; }
          if (a === 'weigh') return viewKasir({ cust: { ID_Pelanggan: t.ID_Pelanggan, Nama: t.Nama, No_HP: t.No_HP }, nota: t.No_Nota, speed: t.Jenis_Layanan, lines: [{ kode: '', qty: 1, kondisi: '' }] }) || show('kasir');
          if (a === 'pay') return payModal(t);
          if (a === 'nota') return api('transaksiDetail', { nota: t.No_Nota }).then(function (r) { cetakNota(r.data); }).catch(fail);
        };
      });
    }).catch(function (e) { var b = $('#q-list'); if (b) b.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }
  function setStatus(t, s) {
    var cat = '';
    if (s === 'Dibatalkan') { cat = prompt('Alasan pembatalan nota ' + t.No_Nota + ' (wajib):'); if (!cat) { loadQ(); return; } }
    api('statusUbah', { nota: t.No_Nota, status: s, catatan: cat }).then(function (r) { toast(r.message); loadQ(); }).catch(function (e) { fail(e); loadQ(); });
  }
  function payModal(t) {
    openModal('<h3 id="modal-title">Pembayaran ' + esc(t.No_Nota) + '</h3><p class="muted">Tagihan: <strong>' + rp(Number(t.Total_Harga) - Number(t.Diskon)) + '</strong></p><div class="field" style="margin-top:12px"><label for="pm">Metode</label><select id="pm"><option>Tunai</option><option>Transfer</option><option>QRIS</option></select></div><div class="modal-acts"><button class="btn btn-primary" id="pm-ok" type="button">Tandai Lunas</button></div>');
    $('#pm-ok').onclick = function () { api('transaksiBayar', { nota: t.No_Nota, metodeBayar: $('#pm').value }).then(function (r) { closeModal(); toast(r.message); loadQ(); }).catch(fail); };
  }

  /* ============================================================
     DASHBOARD (Owner)
     ============================================================ */
  var charts = [];
  function viewDashboard() {
    var v = $('#v-dashboard'); v.innerHTML = '<h1>Dashboard</h1><p class="muted">Memuat…</p>';
    api('dashboard').then(function (r) {
      var d = r.data, k = d.kpi; charts.forEach(function (c) { c.destroy(); }); charts = [];
      var maks = Math.max.apply(null, d.komposisi.map(function (x) { return x.nilai; }).concat([1]));
      v.innerHTML = '<h1>Dashboard</h1><div class="grid4" style="margin-bottom:16px">' +
        [['Omzet hari ini', rp(k.omzetHari), 'gold'], ['Omzet bulan ini', rp(k.omzetBulan), ''], ['Transaksi aktif', k.transaksiAktif, ''], ['Siap diambil', k.siapDiambil, ''], ['Menunggu pickup', k.menungguPickup, ''], ['Pelanggan baru (bulan ini)', k.pelangganBaru, ''], ['Pengeluaran bulan ini', rp(k.pengeluaranBulan), ''], ['Laba kasar bulan ini', rp(k.omzetBulan - k.pengeluaranBulan), '']].map(function (x) { return '<div class="card kpi ' + x[2] + '"><span>' + x[0] + '</span><strong>' + x[1] + '</strong></div>'; }).join('') + '</div>' +
        '<div class="grid2"><div class="card panel"><h2>Omzet 14 hari terakhir</h2><div class="chart-box"><canvas id="c-omzet" aria-label="Grafik omzet harian"></canvas></div></div><div class="card panel"><h2>Jumlah transaksi per hari</h2><div class="chart-box"><canvas id="c-trx" aria-label="Grafik jumlah transaksi"></canvas></div></div></div>' +
        '<div class="grid2"><div class="card panel"><h2>Komposisi layanan (bulan ini)</h2>' + (d.komposisi.length ? d.komposisi.map(function (x) { return '<div class="bar-h"><span>' + esc(x.nama) + '</span><i style="width:' + Math.max(4, x.nilai / maks * 100) + '%"></i><span class="tnum right">' + rp(x.nilai) + '</span></div>'; }).join('') : '<p class="muted">Belum ada data.</p>') + '</div>' +
        '<div class="card panel"><h2>Performa kasir (bulan ini)</h2>' + (d.staf.length ? '<table class="dtbl"><tr><th>Nama</th><th class="right">Nota</th><th class="right">Omzet</th></tr>' + d.staf.map(function (s) { return '<tr><td>' + esc(s.nama) + '</td><td class="right">' + s.nota + '</td><td class="right">' + rp(s.omzet) + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">Belum ada data.</p>') + '</div></div>' +
        '<div class="card panel"><h2>Pelanggan tidak kembali &gt; 30 hari</h2>' + (d.pelangganHilang.length ? '<table class="dtbl"><tr><th>Nama</th><th>HP</th><th>Terakhir</th><th></th></tr>' + d.pelangganHilang.map(function (p) { var w = normHP(p.hp); return '<tr><td>' + esc(p.nama) + '</td><td>' + esc(p.hp) + '</td><td>' + esc(p.terakhir) + '</td><td>' + (w ? '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + w + '?text=' + encodeURIComponent('Halo ' + p.nama + ', sudah lama tidak mencuci di Laundry Khan. Kami kangen! 😊') + '">Sapa</a>' : '') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">Tidak ada.</p>') + '</div>' +
        '<div class="card panel" id="lap"><h2>Laporan transaksi</h2><div class="row"><div class="field"><label for="l-dari">Dari</label><input id="l-dari" type="date"></div><div class="field"><label for="l-sampai">Sampai</label><input id="l-sampai" type="date"></div><div class="field"><label for="l-st">Status</label><select id="l-st"><option value="">Semua</option>' + STATUS.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select></div><button class="btn btn-primary" id="l-go" type="button">Tampilkan</button></div><div id="l-out" style="margin-top:12px"></div></div>';
      var today = new Date(), iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
      $('#l-dari').value = iso(new Date(today.getFullYear(), today.getMonth(), 1)); $('#l-sampai').value = iso(today); $('#l-go').onclick = laporan;
      if (window.Chart) {
        var lab = d.tren.map(function (x) { return x.tanggal.slice(5); }), mx = Math.max.apply(null, d.tren.map(function (x) { return x.omzet; }));
        charts.push(new Chart($('#c-omzet'), { type: 'bar', data: { labels: lab, datasets: [{ data: d.tren.map(function (x) { return x.omzet; }), backgroundColor: d.tren.map(function (x) { return x.omzet === mx && mx > 0 ? '#FFC107' : '#0A4DB3'; }), borderRadius: 4 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: function (v) { return 'Rp ' + v.toLocaleString('id-ID'); } } } } } }));
        charts.push(new Chart($('#c-trx'), { type: 'line', data: { labels: lab, datasets: [{ data: d.tren.map(function (x) { return x.jumlah; }), borderColor: '#0A4DB3', backgroundColor: 'rgba(10,77,179,.15)', fill: true, tension: .3 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
      } else { $$('.chart-box').forEach(function (b) { b.innerHTML = '<p class="muted">Grafik tidak dapat dimuat (offline?).</p>'; }); }
    }).catch(function (e) { v.innerHTML = '<h1>Dashboard</h1><p class="err">' + esc(e.message) + '</p>'; });
  }
  var lastLap = [];
  function laporan() {
    var out = $('#l-out'); out.innerHTML = '<p class="muted">Memuat…</p>';
    api('laporan', { dari: $('#l-dari').value, sampai: $('#l-sampai').value, status: $('#l-st').value }).then(function (r) {
      lastLap = r.data; var tot = r.data.reduce(function (a, t) { return a + (t.Status_Terkini === 'Dibatalkan' ? 0 : Math.max(0, Number(t.Total_Harga) - Number(t.Diskon))); }, 0);
      out.innerHTML = '<p><strong>' + r.data.length + '</strong> transaksi · omzet <strong>' + rp(tot) + '</strong> <button class="btn btn-outline btn-sm" id="l-csv" type="button"><span data-i="download"></span><span>Unduh Excel (CSV)</span></button> <button class="btn btn-outline btn-sm" id="l-pdf" type="button"><span data-i="printer"></span><span>Cetak / PDF</span></button></p><div class="scroll" style="margin-top:8px"><table class="dtbl"><tr><th>Nota</th><th>Tanggal</th><th>Pelanggan</th><th>Layanan</th><th class="right">Total</th><th>Bayar</th><th>Status</th><th>Kasir</th></tr>' +
        r.data.map(function (t) { return '<tr><td>' + esc(t.No_Nota) + '</td><td>' + fmtTgl(t.Tanggal_Masuk) + '</td><td>' + esc(t.Nama) + '</td><td>' + esc(t.Jenis_Layanan) + '</td><td class="right">' + rp(Number(t.Total_Harga) - Number(t.Diskon)) + '</td><td>' + esc(t.Status_Bayar) + '</td><td><span class="pill ' + pillClass(t.Status_Terkini) + '">' + esc(t.Status_Terkini) + '</span></td><td>' + esc(t.Kasir) + '</td></tr>'; }).join('') + '</table></div>';
      hydrate(out); $('#l-csv').onclick = csv; $('#l-pdf').onclick = function () { printHtml('<h2>Laporan Transaksi</h2><p class="c">' + $('#l-dari').value + ' s/d ' + $('#l-sampai').value + ' · omzet ' + rp(tot) + '</p><table class="dtbl"><tr><th>Nota</th><th>Tanggal</th><th>Pelanggan</th><th>Layanan</th><th>Total</th><th>Bayar</th><th>Status</th></tr>' + r.data.map(function (t) { return '<tr><td>' + esc(t.No_Nota) + '</td><td>' + fmtTgl(t.Tanggal_Masuk) + '</td><td>' + esc(t.Nama) + '</td><td>' + esc(t.Jenis_Layanan) + '</td><td>' + rp(Number(t.Total_Harga) - Number(t.Diskon)) + '</td><td>' + esc(t.Status_Bayar) + '</td><td>' + esc(t.Status_Terkini) + '</td></tr>'; }).join('') + '</table>', true); };
    }).catch(function (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }
  function csv() {
    var cols = ['No_Nota', 'Tanggal_Masuk', 'Nama', 'No_HP', 'Jenis_Layanan', 'Berat_Kg', 'Total_Harga', 'Diskon', 'Status_Bayar', 'Metode_Bayar', 'Status_Terkini', 'Kasir'];
    var cell = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; // cegah formula injection di Excel
    var txt = '\ufeff' + cols.join(';') + '\r\n' + lastLap.map(function (t) { return cols.map(function (c) { return cell(t[c]); }).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'laporan-laundry-khan-' + $('#l-dari').value + '_' + $('#l-sampai').value + '.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  /* ============================================================
     ADMIN (Owner): editor sheet, pengeluaran, interaksi, rilis versi
     ============================================================ */
  var ADM = { sheet: 'Harga_Layanan' };
  var SHEET_LABEL = { Harga_Layanan: 'Harga & Katalog', Konten_Website: 'Konten Website', Testimoni: 'Moderasi Testimoni', Pengaturan_Web: 'Pengaturan Website & PWA', Widget_Interaktif: 'Widget Interaktif', FAQ: 'FAQ', Galeri_Sebelum_Sesudah: 'Galeri Sebelum-Sesudah', Staf: 'Staf' };
  var BOOL = ['Aktif', 'Tampil_Di_Web', 'Disetujui', 'Status_Aktif'], LONG = ['Isi_Teks', 'Jawaban', 'Konfigurasi', 'Isi_Ulasan', 'Keterangan', 'Nilai'];
  function viewAdmin() {
    var v = $('#v-admin');
    v.innerHTML = '<h1>Admin</h1><div class="row" style="margin-bottom:16px"><div class="field"><label for="a-sheet">Kelola</label><select id="a-sheet">' + Object.keys(SHEET_LABEL).map(function (k) { return '<option value="' + k + '"' + (ADM.sheet === k ? ' selected' : '') + '>' + SHEET_LABEL[k] + '</option>'; }).join('') + '</select></div><button class="btn btn-outline" id="a-rilis" type="button"><span data-i="refresh-cw"></span><span>Rilis Versi Baru</span></button></div>' +
      '<div class="card panel"><div id="a-tbl"><p class="muted">Memuat…</p></div></div>' +
      '<div class="grid2"><div class="card panel"><h2>Catat pengeluaran</h2><div class="row"><div class="field"><label for="p-kat">Kategori</label><select id="p-kat"><option>Detergen</option><option>Pewangi</option><option>Listrik</option><option>Air</option><option>Gaji</option><option>Lainnya</option></select></div><div class="field"><label for="p-nom">Nominal (Rp)</label><input id="p-nom" type="number" min="0" step="500"></div></div><div class="field" style="margin-top:8px"><label for="p-cat">Catatan</label><input id="p-cat"></div><button class="btn btn-primary" id="p-save" type="button" style="margin-top:12px">Simpan</button></div>' +
      '<div class="card panel"><h2>Interaksi landing page (30 hari)</h2><div id="a-int"><p class="muted">Memuat…</p></div></div></div>';
    hydrate(v); $('#a-sheet').onchange = function () { ADM.sheet = this.value; loadSheet(); };
    $('#a-rilis').onclick = function () { api('rilisVersi').then(function (r) { toast(r.message); }).catch(fail); };
    $('#p-save').onclick = function () { api('pengeluaranTambah', { kategori: $('#p-kat').value, nominal: $('#p-nom').value, catatan: $('#p-cat').value }).then(function (r) { toast(r.message); $('#p-nom').value = ''; $('#p-cat').value = ''; }).catch(fail); };
    api('laporanInteraksi').then(function (r) { var mx = Math.max.apply(null, r.data.map(function (x) { return x.jumlah; }).concat([1])); $('#a-int').innerHTML = (r.data.length ? r.data.slice(0, 15).map(function (x) { return '<div class="bar-h"><span>' + esc(x.elemen) + '</span><i style="width:' + Math.max(3, x.jumlah / mx * 100) + '%"></i><span class="tnum right">' + x.jumlah + '</span></div>'; }).join('') : '<p class="muted">Belum ada data.</p>') + '<p class="muted sm" style="margin-top:8px">Pemasangan PWA: <strong>' + r.installPWA + '</strong> · Dibuka mode aplikasi: <strong>' + r.modeApp + '</strong></p>'; }).catch(function (e) { $('#a-int').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
    loadSheet();
  }
  function loadSheet() {
    var box = $('#a-tbl'); box.innerHTML = '<p class="muted">Memuat…</p>';
    api('adminList', { sheet: ADM.sheet }).then(function (r) {
      var d = r.data, cols = d.kolom.filter(function (c) { return c !== 'Terakhir_Diubah'; }); var rows = r.data.baris.concat([{ _new: true }]);
      var hint = ADM.sheet === 'Konten_Website' ? '<p class="muted sm">Bagian: Hero, Topbar, Hero_Fitur, Layanan, Cara_Kerja, Keunggulan, Tentang. Judul Hero memakai tanda | untuk memisah baris atas dan bawah. Ikon: nama ikon Lucide (mis. truck, shirt).</p>' : ADM.sheet === 'Pengaturan_Web' ? '<p class="muted sm">Promo tampil jika Promo_Kode diisi dan tanggalnya berlaku (format yyyy-mm-dd). Nomor_WA format 62812xxxx. Mode_Statistik: Otomatis atau Manual. Nama/ikon PWA di manifest.webmanifest hanya berubah lewat berkas di GitHub.</p>' : ADM.sheet === 'Widget_Interaktif' ? '<p class="muted sm">Konfigurasi berupa JSON. Contoh hero_teks: {"kata":["Bersih,","Wangi,"]}.</p>' : ADM.sheet === 'Staf' ? '<p class="muted sm">Peran: Owner, Kasir, Produksi, Kurir. Email harus akun Google staf.</p>' : '';
      box.innerHTML = '<h2>' + SHEET_LABEL[ADM.sheet] + '</h2>' + hint + '<div class="scroll"><table class="dtbl"><thead><tr>' + cols.map(function (c) { return '<th>' + c.replace(/_/g, ' ') + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
        rows.map(function (row, ri) {
          return '<tr data-r="' + ri + '">' + cols.map(function (c) {
            var val = row[c] === undefined ? '' : row[c], isKey = c === d.kunci, lock = isKey && !row._new && ['Kode_Layanan', 'Kode_Widget', 'Kunci', 'ID_Konten', 'ID_Testimoni', 'ID_FAQ', 'ID', 'ID_Staf'].indexOf(c) > -1;
            if (BOOL.indexOf(c) > -1) return '<td><input type="checkbox" data-c="' + c + '"' + (val === true || /^(true|ya|1)$/i.test(String(val)) ? ' checked' : '') + ' aria-label="' + c + '"></td>';
            if (c === 'Peran') return '<td><select data-c="Peran">' + ['Owner', 'Kasir', 'Produksi', 'Kurir'].map(function (p) { return '<option' + (val === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></td>';
            if (LONG.indexOf(c) > -1) return '<td><textarea rows="2" data-c="' + c + '">' + esc(val) + '</textarea></td>';
            return '<td><input data-c="' + c + '" value="' + esc(val) + '"' + (lock ? ' readonly' : '') + (isKey && row._new && ADM.sheet !== 'Harga_Layanan' && ADM.sheet !== 'Widget_Interaktif' && ADM.sheet !== 'Pengaturan_Web' ? ' placeholder="(otomatis)" disabled' : '') + '></td>';
          }).join('') + '<td><button class="btn btn-primary btn-sm" data-save="' + ri + '" type="button">' + (row._new ? 'Tambah' : 'Simpan') + '</button></td></tr>';
        }).join('') + '</tbody></table></div>';
      $$('#a-tbl [data-save]').forEach(function (b) {
        b.onclick = function () {
          var tr = b.closest('tr'), baris = {}; $$('[data-c]', tr).forEach(function (e) { baris[e.dataset.c] = e.type === 'checkbox' ? e.checked : e.value; });
          busy(b, true); api('adminSimpan', { sheet: ADM.sheet, baris: baris }).then(function (r) { toast(r.message); if (tr.dataset.r >= d.baris.length) loadSheet(); }).catch(fail).then(function () { busy(b, false); });
        };
      });
    }).catch(function (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }

  /* ---------- Mulai ---------- */
  hydrate(document);
  if (!CFG.GAS_URL || CFG.GAS_URL.indexOf('ISI_DENGAN') > -1 || !CFG.GOOGLE_CLIENT_ID || CFG.GOOGLE_CLIENT_ID.indexOf('ISI_DENGAN') > -1) {
    $('#login-err').textContent = 'Isi GAS_URL dan GOOGLE_CLIENT_ID di js/config.js terlebih dahulu.';
  } else {
    var saved = ss.get('lk_tok');
    if (saved && jwtExp(saved) > Date.now() + 60000) onCred(saved);
    initGoogle();
  }
})();
