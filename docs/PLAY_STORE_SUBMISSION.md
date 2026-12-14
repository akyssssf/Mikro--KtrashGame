# Panduan Submit Google Play Store: Mikro! Petualangan Cing

Dokumen ini berisi seluruh berkas, teks Store Listing, dan jawaban formulir kepatuhan yang siap disalin ke Google Play Console.

## 1. Daftar Berkas Siap Unggah

- **Android App Bundle (`.aab`)**: `android/app/build/outputs/bundle/release/app-release.aab`
  - `applicationId`: `id.creative21.mikro`
  - `versionCode`: `1`, `versionName`: `1.0`
  - `minSdkVersion`: `26`, `targetSdkVersion`: `35`, `compileSdkVersion`: `37`
- **App Icon (512 x 512 px, PNG 32-bit)**: `store-listing/icon-512.png`
- **Feature Graphic (1024 x 500 px, PNG tanpa transparansi)**: `store-listing/feature-graphic-1024x500.png`
- **Screenshot HP 16:9 (1920 x 1080 px)**: seluruh file di `store-listing/phone/` (6 gambar)
- **Screenshot Tablet 7 inci (1280 x 800 px)**: seluruh file di `store-listing/tablet-7/` (4 gambar)
- **Screenshot Tablet 10 inci (1920 x 1200 px)**: seluruh file di `store-listing/tablet-10/` (4 gambar)
- **URL Kebijakan Privasi (HTTPS)**: `https://akyssssf.github.io/Mikro--KtrashGame/privacy.html` *(otomatis aktif setelah push ke branch `main` melalui GitHub Actions)*

---

## 2. Teks Store Listing Siap Salin (Bahasa Indonesia / `id`)

- **Nama Aplikasi** *(23 / 30 karakter)*:
  ```text
  Mikro! Petualangan Cing
  ```

- **Deskripsi Singkat** *(71 / 80 karakter)*:
  ```text
  Jelajahi Desa Lestari, pilah 7 jenis plastik, dan jaga kesehatan tanah!
  ```

- **Deskripsi Lengkap** *(~1.550 / 4.000 karakter)*:
  ```text
  Desa Lestari dulu hijau dan subur, tetapi sampah plastik mulai menumpuk di jalanan, pasar, dan tepian sungai. Bersama Cing si cacing tanah, bantu warga desa membersihkan lingkungan, mengenali 7 jenis plastik, dan melihat bagaimana keputusan hari ini menentukan kondisi tanah hingga ratusan tahun ke depan.

  Fitur utama permainan:
  - Jelajahi 3 area 3D Desa Lestari: Pusat Desa, Pasar, dan Tepian Sungai.
  - Kenali 7 kode daur ulang plastik (1 PET hingga 7 Lainnya) serta sampah organik lewat Ensiklopedia Kartu Plastik 3D.
  - Kumpulkan alat bantu seperti Jaring, Tas Kain, Pencapit, dan Lensa Waktu untuk menuntaskan misi warga desa.
  - Mainkan mini-game pemilahan di Tempat Daur Ulang: pisahkan sampah yang bisa dipakai ulang, didaur ulang, atau dikomposkan.
  - Amati dampak jangka panjang melalui Lensa Waktu (hingga 50 tahun) dan Gerbang Waktu (hingga 1.000 tahun) untuk melihat proses terbentuknya mikroplastik di dalam lapisan tanah.
  - Dapat dimainkan 100% offline tanpa koneksi internet, tanpa akun login, tanpa iklan, dan tanpa pembelian dalam aplikasi.

  Mikro! Petualangan Cing dirancang untuk pelajar SD, SMP, SMA, guru, dan keluarga sebagai media belajar interaktif tentang pengelolaan plastik dan kesehatan tanah. Dikembangkan bersama 21 Creative dan Program Studi D3 Teknik Informatika PSDKU Universitas Sebelas Maret.
  ```

- **Pengaturan Store Settings**:
  - **App or game**: `Game`
  - **Category**: `Educational` (Edukasi)
  - **Tags**: `Educational`, `Simulation`, `Casual`, `Offline`
  - **Email address**: `d3tifpsdku@gmail.com`
  - **Website**: `https://akyssssf.github.io/Mikro--KtrashGame/`

---

## 3. Panduan Jawaban Formulir Play Console (App Content)

1. **Privacy Policy**
   - Masukkan URL: `https://akyssssf.github.io/Mikro--KtrashGame/privacy.html`
2. **App Access**
   - Pilih: `All functionality in my app is available without any restrictions` (tidak memerlukan akun login atau kode akses).
3. **Ads**
   - Pilih: `No, my app does not contain ads`.
4. **Content Rating (IARC / IGRS Indonesia)**
   - Email kontak rating: `d3tifpsdku@gmail.com`
   - Kategori kuesioner: `All Other App Types` atau `Reference, News, or Educational` / `Game`.
   - Jawaban untuk seluruh kategori konten sensitif (Kekerasan, Ketakutan, Seksualitas, Bahasa Kasar, Zat Terlarang, Perjudian, Interaksi Pengguna, Berbagi Lokasi, Pembelian Digital): pilih **No** untuk semuanya.
   - Hasil yang diharapkan: **3+ / Semua Umur** (IARC / IGRS).
5. **Target Audience and Content**
   - **Opsi A (Review standar lebih cepat)**: Pilih kelompok usia `13-15`, `16-17`, `18 and over` (tidak masuk antrean review ketat *Designed for Families*, namun tetap mendapat rating konten 3+/Semua Umur).
   - **Opsi B (Menargetkan anak SD < 13 tahun secara eksplisit)**: Centang `9-12` ke atas. Aplikasi sudah memenuhi syarat teknis utama *Families Policy* (nol iklan, nol SDK analitik/pelacak, nol pembelian dalam aplikasi, nol tautan luar di dalam game).
6. **Data Safety (Keamanan Data)**
   - Pertanyaan: *Does your app collect or share any of the required user data types?*
   - Pilih: **No**. (Seluruh progres hanya disimpan lokal di perangkat melalui `localStorage` dan tidak pernah keluar dari perangkat.)
7. **Government Apps / Financial Features / Health**
   - Pilih **No** pada ketiga deklarasi tersebut.
8. **Advance Notice (Izin Penggunaan Logo UNS)**
   - Karena splash screen menampilkan logo Universitas Sebelas Maret (`public/intro/uns.png`), unggah PDF surat izin resmi menggunakan template di `docs/TEMPLATE_SURAT_IZIN_LOGO_UNS.md` ke menu **App Content > Advance Notice** sebelum mengirim review Production.

---

## 4. Checklist Backup Keystore & Alur Rilis

1. **Pencadangan Keystore (Wajib sebelum rilis pertama)**
   - Cadangkan kedua file lokal berikut (yang dikecualikan dari Git di `.gitignore`) ke penyimpanan aman terpisah (Google Drive pribadi/instansi atau password manager):
     - `android/upload-keystore.jks`
     - `android/keystore.properties`
   - Aktifkan **Play App Signing** saat mengunggah `.aab` pertama kali di Play Console.
2. **Push ke GitHub agar Privacy Policy Live**
   - Jalankan `git add` / `git commit` / `git push origin main` dan pastikan `https://akyssssf.github.io/Mikro--KtrashGame/privacy.html` dapat dibuka (status HTTP 200).
3. **Internal Testing -> Closed Testing -> Production**
   - Unggah `app-release.aab` terlebih dahulu ke **Internal Testing**, uji di HP Android fisik, dan periksa tab **Pre-launch report** di Play Console.
   - Promosikan ke **Closed Testing**. Jika memakai Akun Developer Personal, daftarkan minimal **12 akun Gmail tester** yang opt-in dan tetap terinstal selama **14 hari berturut-turut** sebelum menekan **Apply for production access**.
   - Setelah akses Production disetujui, kirim review Production (estimasi 2-7 hari kerja).
