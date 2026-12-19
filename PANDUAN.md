# Panduan Pasang Laundry Khan

Aplikasi ini terdiri dari dua bagian yang dipasang terpisah:

| Bagian | Isi | Dipasang di |
|---|---|---|
| `backend/` | `Kode.gs` + `appsscript.json` (REST API JSON, database Google Sheets) | Google Apps Script |
| `frontend/` | Website publik, panel staf, PWA | GitHub Pages |

Urutannya: **A. Backend → B. Login Google → C. Isi config → D. Push ke GitHub → E. Aktifkan Pages → F. Uji.**

---

## A. Pasang Backend (Google Apps Script)

1. Buka <https://script.google.com> → **Proyek baru**. Beri nama `Laundry Khan`.
2. Hapus isi `Code.gs`, ganti nama berkas menjadi `Kode.gs`, lalu tempel seluruh isi `backend/Kode.gs`.
3. Buka **Pengaturan proyek** (ikon roda gigi) → centang **"Tampilkan berkas manifes appsscript.json di editor"**. Kembali ke Editor, buka `appsscript.json`, ganti isinya dengan `backend/appsscript.json`.
4. Pilih fungsi **`setupAppEnvironment`** di menu atas → **Jalankan**. Setujui izin (Spreadsheet, Drive, koneksi eksternal, email). Jika muncul "Google belum memverifikasi aplikasi ini": **Lanjutan → Buka Laundry Khan API (tidak aman)**. Ini normal untuk skrip milik sendiri.
5. Buka **Log eksekusi**. Jika muncul `✅ Setup berhasil!`, folder Drive dan spreadsheet sudah dibuat dan akun Anda otomatis terdaftar sebagai **Owner**.
   Setup hanya perlu dijalankan **sekali**.

## B. Buat Client ID Login Google (untuk panel staf)

1. Buka <https://console.cloud.google.com> → buat proyek baru (atau pakai yang ada).
2. **APIs & Services → OAuth consent screen**: pilih *External*, isi nama aplikasi dan email, simpan.
   Tambahkan akun Google staf Anda di **Test users** selama status masih *Testing*, atau klik **Publish app**.
3. **Credentials → Create credentials → OAuth client ID** → jenis **Web application**.
4. Pada **Authorized JavaScript origins** isi alamat situs Anda **tanpa garis miring dan tanpa nama repo**:
   `https://USERNAME.github.io`
5. Salin **Client ID** (berakhiran `.apps.googleusercontent.com`).
6. Kembali ke Apps Script → **Pengaturan proyek → Properti skrip → Tambah properti**:
   - Nama: `GOOGLE_CLIENT_ID`
   - Nilai: Client ID tadi

## C. Deploy backend sebagai Web App

1. Apps Script → **Deploy → Deployment baru → Aplikasi web**.
2. **Jalankan sebagai: Saya** · **Yang memiliki akses: Siapa saja**.
3. Klik **Deploy** dan salin **URL Aplikasi Web** (berakhiran `/exec`).

> Setiap kali Anda mengubah `Kode.gs`, buat **Deployment → Kelola deployment → ikon pensil → Versi baru → Deploy**. URL tetap sama.

Uji cepat: buka `URL_ANDA/exec?action=ping` di browser. Harus muncul JSON `{"app":"Laundry Khan",...,"success":true}`.

## D. Isi konfigurasi frontend

Buka `frontend/js/config.js` dan isi:

```js
GAS_URL: 'https://script.google.com/macros/s/XXXX/exec',
GOOGLE_CLIENT_ID: 'xxxx.apps.googleusercontent.com',
```

Lalu buka spreadsheet **🗃️ Database — Laundry Khan** di Google Drive dan sesuaikan:

- `Pengaturan_Web`: `Nomor_WA` (format `62812xxxxxxx`), `Telepon`, `Email`, `Alamat`, jam buka, link media sosial.
- `Harga_Layanan`: harga contoh **wajib diganti** dengan harga asli Anda.
- `Konten_Website`, `FAQ`: sesuaikan teks.
- `Pengaturan_Web` → `Tahun_Mulai` (mis. `2024`) agar angka "Tahun beroperasi" muncul.

Semua perubahan juga bisa dilakukan dari **panel staf → Admin** (hanya Owner). Setelah menyimpan, website publik langsung memakai data baru karena cache server dihapus otomatis.

## E. Push ke GitHub dan aktifkan Pages (lewat Terminal)

> **Jangan** memakai tombol "Upload files" di web GitHub, karena folder `css/`, `js/`, `assets/` akan menjadi rata dan tampilan rusak (404).
> Yang di-push hanya isi folder `frontend/`. Folder `backend/` **jangan** ikut.

1. Cek Git: `git --version` (jika belum ada, pasang dari <https://git-scm.com/downloads>).
2. Buat akun di <https://github.com>, lalu **+ → New repository**: nama mis. `laundry-khan`, pilih **Public**, **jangan** centang README/.gitignore/lisensi.
3. Atur identitas (sekali saja):
   ```bash
   git config --global user.name "Nama Anda"
   git config --global user.email "email-akun-github@example.com"
   ```
4. Masuk ke folder `frontend` dan pastikan strukturnya benar:
   ```bash
   cd "path/ke/laundry-khan/frontend"
   ls -la
   ```
   Harus terlihat: `index.html`, `staff.html`, `sw.js`, `manifest.webmanifest`, `offline.html`, folder `css/`, `js/`, `assets/`.
5. Push pertama:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/USERNAME/laundry-khan.git
   git push -u origin main
   ```
6. Saat diminta login: **Username** = username GitHub, **Password** = **Personal Access Token**, bukan password akun.
   Buat token di <https://github.com/settings/tokens> → *Generate new token (classic)* → centang **repo** → salin `ghp_...` dan tempel ke terminal (karakter tidak akan terlihat, itu normal).
7. Di repo GitHub: **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**. Centang **Enforce HTTPS**.
8. Tunggu 1–2 menit. Situs hidup di `https://USERNAME.github.io/laundry-khan/`.

Untuk pembaruan berikutnya:
```bash
git add .
git commit -m "Deskripsi perubahan"
git push
```
Jika tampilan belum berubah, tekan `Ctrl + Shift + R`. Jika ada perubahan berkas statis, naikkan `SW_VERSION` di `sw.js` (mis. `v2`) atau tekan **Rilis Versi Baru** di Admin.

## F. Uji setelah online

1. Buka situs publik: kartu layanan, kalkulator, tabel harga, dan form pickup tampil.
2. Kirim satu pesanan pickup dari website. Cek sheet `Transaksi`: harus ada baris berstatus *Menunggu Pickup*.
3. Buka `.../staff.html` → **Sign in with Google** memakai akun Owner → tab **Antrean** → **Timbang & Buat Nota** → **Simpan & Cetak Nota**.
4. Tambahkan staf (kasir, produksi, kurir) di **Admin → Staf** dengan email Google mereka.
5. Di Android Chrome: menu **⋮ → Pasang aplikasi**. Di iPhone Safari: **Bagikan → Tambah ke Layar Utama**.

---

## Catatan penting

**Yang sudah ada:** seluruh isi PRD v1.2 untuk website publik (16 elemen interaktif, saklar widget, cek status, form pickup, PWA, mode offline dasar, antrean pickup offline), panel kasir/antrean/dashboard/admin dengan peran dari server, nomor nota anti-ganda (LockService), log status hanya-tambah, cache 10 menit, pembatasan cek status 10x/menit, dan pencatatan interaksi harian agregat.

**Perbedaan dari PRD:**
- **Nama dan ikon PWA** ada di `manifest.webmanifest` (berkas statis), jadi mengubahnya berarti mengedit berkas itu lalu push. Warna tema, teks ajakan pasang, dan versi cache tetap bisa diatur dari sheet.
- **Strategi cache katalog:** *stale-while-revalidate* untuk katalog/harga dijalankan di sisi aplikasi (`localStorage`), bukan di service worker. Hasilnya sama: tampil cepat lalu diperbarui. Service worker menangani cache-first berkas statis dan tidak pernah menyentuh API.
- **Unduh Excel** berupa berkas **CSV** (terbuka di Excel), dan **PDF** lewat Cetak → Simpan sebagai PDF.
- **Kolom tambahan** di sheet agar PRD berjalan: `Harga_Ekspres`, `Harga_Premium` (harga per kecepatan), `Ikon`/`Durasi`/`Cocok_Untuk`/`Kode_Ref` pada `Konten_Website`, serta `Tanggal_Jemput`, `Alamat_Pickup`, `Sumber`, `Kode_Promo`, `Catatan`, `No_Rak` pada `Transaksi`.
- **Foto**: kolom gambar (layanan, sebelum-sesudah) diisi **URL gambar**. Unggah foto langsung ke Drive belum dibuat.

**Belum termasuk (fase lanjutan):**
- Notifikasi WhatsApp otomatis ke pelanggan. Saat ini staf mengirim lewat tombol **WhatsApp** di kartu antrean (pesan sudah terisi). Untuk otomatis, tambahkan modul `gas-notifikasi-wa-crm` (Fonnte).
- Kasir offline, notifikasi push, stok detergen, dan nota berbentuk file PDF di Drive.
- Persetujuan Owner untuk perubahan berat setelah nota dicetak: saat ini nota yang sudah dilengkapi tidak bisa diubah ulang lewat kasir (mencegah selisih kas).

**Keamanan:** peran dicek ulang ke sheet `Staf` di server pada setiap aksi. Token login diverifikasi ke Google. Tidak ada rahasia di frontend (Client ID memang publik). Jangan mengisi kunci API apa pun di `config.js`.

**Logo:** `assets/logo.svg` dan ikon PWA adalah ilustrasi pengganti bertema mesin cuci. Untuk memakai logo asli Laundry Khan, ganti `assets/logo.svg` dan berkas `assets/icon-*.png` (192, 512, maskable 512 dengan area aman 80%), lalu naikkan `SW_VERSION`.

**Promo & statistik:** tidak ada angka atau promo rekaan. Banner promo muncul hanya jika `Promo_Kode` diisi dan tanggalnya berlaku. Statistik dan ulasan muncul setelah ada data nyata.
