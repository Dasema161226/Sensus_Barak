# Aplikasi Sensus Barak Karyawan

Arsitektur aplikasi:
1. **Database Teks**: Google Spreadsheet (`1bjqXiZLDWsLl-QIBfkFWykoGztrWUncYvccb8h8eD0w`)
2. **Database Foto**: Google Drive (folder otomatis `Dokumentasi Sensus Barak`)
3. **Backend API**: Google Apps Script (`1O-izobDlZhqGvO6mvKm3DbqQEhOWOZbJsqZI5x1bThGzJtOvL07Ow-q4`)
4. **Frontend**: GitHub Pages (`index.html`, `styles.css`, `app.js`, `config.js`)

## Langkah 1 — Deploy Backend (Google Apps Script)
1. Buka project Apps Script: `https://script.google.com/d/1O-izobDlZhqGvO6mvKm3DbqQEhOWOZbJsqZI5x1bThGzJtOvL07Ow-q4/edit`
2. Salin seluruh isi file `apps-script/Code.gs` ke dalam `Code.gs` di editor Apps Script, lalu simpan (**Ctrl+S**).
3. Jalankan fungsi `setupApp` satu kali dari editor Apps Script untuk memberikan izin akses ke Google Sheets & Google Drive.
4. Klik **Deploy > New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Salin **Web App URL** (berakhiran `/exec`).

## Langkah 2 — Hubungkan Frontend ke Backend
- Buka `config.js`, lalu isi `WEB_APP_URL` dengan URL `/exec` dari Langkah 1:
  ```js
  WEB_APP_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
  ```
- *(Opsional)* Anda juga dapat langsung menempelkan URL `/exec` melalui menu **Profil & Pengaturan** di dalam aplikasi.

## Langkah 3 — Deploy Frontend ke GitHub Pages
1. Push semua file di folder ini (`index.html`, `styles.css`, `app.js`, `config.js`, `.nojekyll`) ke repository GitHub Anda.
2. Buka **Settings > Pages** di repository GitHub.
3. Pada **Source**, pilih **Deploy from a branch** → branch `main` (folder `/ (root)`), lalu klik **Save**.
4. Aplikasi siap diakses melalui URL GitHub Pages Anda (`https://<username>.github.io/<nama-repo>/`).
