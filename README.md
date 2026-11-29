# Duplikat Website Undangan Pernikahan

Website undangan online dari `https://bemybeyonce.id/ayu-zaky/?dear=Kak%20Fira%20` telah diduplikasi secara lengkap dengan **seluruh aset lokal** (video latar, audio latar, gambar, font, CSS, JS).

Untuk mengganti foto, video prewedding, dan musik, Anda cukup **menimpa file di folder aset** sesuai panduan di **[KATALOG_ASET.md](file:///Users/yus/Project/App/tiara-panji/KATALOG_ASET.md)**.

## 📁 Struktur Direktori

```
tiara-panji/
├── index.html          # File HTML utama undangan (self-contained & standalone)
├── KATALOG_ASET.md     # Panduan lengkap nama file untuk mengganti foto & video
├── README.md           # Panduan penggunaan
└── assets/
    ├── video/          # Video latar prewedding (background-video.mp4)
    ├── audio/          # Musik latar (Westlife - I Wanna Grow Old With You)
    ├── images/         # Foto sampul, profil mempelai, slider, & galeri
    ├── fonts/          # Font lokal (Bodoni Moda, Candlefish, Ovo, Roboto, dll)
    ├── css/            # Seluruh stylesheet (Elementor, UIKit, WeddingKit)
    └── js/             # Library JavaScript (Elementor, Swiper, jQuery)
```

## 🚀 Cara Menjalankan

### Opsi 1: Buka Langsung di Browser
Buka file `index.html` di browser dengan query parameter nama tamu:
```
file:///Users/yus/Project/App/tiara-panji/index.html?dear=Kak%20Fira
```

### Opsi 2: Jalankan via Local Server
```bash
python3 -m http.server 8080
```
Lalu buka:
- [http://localhost:8080/?dear=Kak%20Fira](http://localhost:8080/?dear=Kak%20Fira)

## 🎨 Cara Mudah Mengganti Foto & Video
Lihat panduan lengkap di **[KATALOG_ASET.md](file:///Users/yus/Project/App/tiara-panji/KATALOG_ASET.md)**.
Cukup timpa file di folder `assets/images/`, `assets/video/`, dan `assets/audio/` dengan foto/video milik Anda tanpa perlu mengedit kode HTML!

## 📝 Menghubungkan Kolom Wishes ke Google Sheet

Ucapan tamu pada kolom **Wishes** dapat disimpan dan ditampilkan secara otomatis dari Google Sheets menggunakan Google Apps Script:

1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru.
2. Klik menu **Extensions (Ekstensi)** → **Apps Script**.
3. Hapus kode bawaan, lalu salin seluruh isi file `google-apps-script.gs` ke editor Apps Script dan simpan (`Ctrl + S`).
4. Klik **Deploy** → **New deployment** → pilih **Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. Klik **Deploy**, izinkan akses (*Authorize access*), lalu salin **Web app URL** yang muncul.
6. Buka `index.html`, cari variabel `GOOGLE_SHEET_WEBAPP_URL`, lalu tempel URL tersebut:
   ```js
   var GOOGLE_SHEET_WEBAPP_URL = 'https://script.google.com/macros/s/XXXX/exec';
   ```
7. Simpan `index.html`. Setiap ucapan baru di kolom Wishes akan langsung tersimpan ke sheet `Wishes` (kolom `Timestamp`, `Nama`, `Ucapan`) dan dimuat kembali saat halaman dibuka.
