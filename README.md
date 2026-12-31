# Grow a Garden 2D — Multiplayer Lokal

Game berkebun 2D dengan dunia bersama untuk maksimal **10 pemain**. Server lokal menyinkronkan pemain, kebun, saldo, inventaris, cuaca, pertumbuhan tanaman, dan serangan zombie.

## Cara termudah: browser sebagai server (tanpa hosting, tanpa Node.js)

1. Upload semua file ke repository GitHub, lalu aktifkan **Settings → Pages → Deploy from a branch → main / root**.
2. Host membuka link GitHub Pages, mengisi nama, **mengosongkan kode room**, lalu menekan Masuk.
3. Host klik tombol **HOST • Kode** di bawah layar untuk menyalin link, lalu mengirimnya ke teman.
4. Teman membuka link itu (atau memasukkan kode room) dan mengisi nama.

Catatan:
- Tab host harus tetap terbuka (jangan ditutup atau diminimalkan lama). Jika host keluar atau me-refresh halaman, koneksi pemain lain terputus sementara; host dapat masuk kembali dan room akan mencoba dipulihkan dengan kode yang sama. Setelah refresh, bagikan ulang tautan bila teman belum tersambung kembali.
- Perlu internet untuk mempertemukan pemain (layanan gratis PeerJS). Jaringan kantor/sekolah/seluler tertentu dapat memblokir koneksi antar perangkat.
- Dunia disimpan di browser host (localStorage). Menghapus data browser akan menghapus progres.
- Untuk mencoba di satu komputer, pakai browser kedua atau jendela incognito.

Bagian di bawah adalah cara alternatif lewat **alamat IP** di Wi-Fi/LAN yang sama.

## Kebutuhan

- Windows, macOS, atau Linux.
- Node.js versi 18 atau lebih baru (npm sudah termasuk di Node.js).
- Browser modern seperti Google Chrome, Microsoft Edge, atau Firefox.

## Menjalankan server di komputer host

1. Unduh dan ekstrak ZIP proyek ini.
2. Buka folder proyek hasil ekstrak (folder yang berisi `package.json` dan `server.js`).
3. Buka Terminal / Command Prompt pada folder tersebut.
4. Jalankan perintah berikut:

   ```bash
   npm install
   npm start
   ```

5. Biarkan jendela terminal tetap terbuka selama ingin bermain.
6. Buka browser pada komputer host dan kunjungi:

   **http://localhost:3000**

Server menyimpan dunia permainan secara otomatis ke `data/world.json`. File ini dibuat saat server berjalan dan tidak perlu diunggah ke GitHub.

### Menjalankan di Windows dengan klik dua kali

Jalankan `start.bat`. Script tersebut akan memasang dependency jika belum ada, lalu menjalankan server.

## Mengajak pemain lain di jaringan Wi-Fi yang sama

1. Jalankan server pada komputer host dengan `npm start` atau `start.bat`.
2. Lihat alamat **Perangkat lain** yang muncul di terminal, misalnya `http://192.168.1.10:3000`.
3. Pastikan komputer/ponsel pemain lain tersambung ke jaringan Wi-Fi/LAN yang sama.
4. Pemain lain membuka alamat IP host tersebut pada browser, bukan `localhost`.
5. Masukkan nama masing-masing. Setiap browser/perangkat mendapatkan satu slot pemain.

Jika perangkat lain tidak dapat terhubung, izinkan Node.js melewati Windows Firewall untuk jaringan Private. Pastikan port TCP 3000 tidak diblokir.

## Aturan multiplayer

- Maksimal 10 kebun/pemain aktif ditampilkan dalam satu dunia. Pemain yang keluar dapat tersimpan di arsip server agar progresnya dapat dipulihkan saat kembali.
- Satu sesi browser memiliki satu identitas pemain. Saat kembali dengan browser yang sama, pemain dapat melanjutkan kebun sebelumnya. Pada masuk pertama, game juga mencoba memindahkan data pemain aktif dari versi single-player lama di browser ke server.
- Maksimal 10 pemain online secara bersamaan. Saat pemain keluar, slot dapat digunakan pemain baru; data kebun pemain yang keluar dipindahkan ke arsip server agar progresnya tetap tersimpan dan dapat dipulihkan saat ia kembali dengan browser yang sama.
- Setiap pemain hanya bisa mengelola kebunnya sendiri, tetapi dapat melihat kebun pemain lain.
- Semua pemain berbagi kondisi cuaca dan gelombang zombie.
- Saat musim kemarau, Toko Kebun tetap buka dan tab Benih menampilkan enam pilihan khusus: Kurma ($9.999.999), Cactus ($100), Vanila ($10.000), Pohon Venus ($7.000), Pohon es krim ($10.000.000), dan Apel ($1).
- Tambahan 10 tanaman untuk toko pada musim selain kemarau: Anggur ($55.555.555), Pohon misterius ($100.000.000), Pohon bumi ($555.555.555), Pohon api ($999.999.999), Pohon Jupiter ($5.000.000.000), Labu ($200), Durian ($111), Bunga melati ($110), Pohon bola ($9.999.999.999), dan Pohon boneka ($55.555.555.555).
- Klik petak kosong satu kali untuk membuka pop-up benih dan menanam. Klik tanaman untuk membuka pop-up alat. Tanaman yang sudah matang dipanen dengan klik dua kali pada tanaman.
- Saat gelombang zombie berlangsung, setiap pemain yang sedang online dan memiliki HP di atas 0 menerima serangan 5 HP setiap 4 detik selama masih ada zombie.
- Dunia disimpan pada komputer host di `data/world.json`. Cadangkan file ini untuk backup.

## Unggah ke GitHub

1. Buat repository baru di GitHub.
2. Ekstrak ZIP ini.
3. Unggah seluruh isi folder proyek ke root repository (termasuk `server.js` dan `package.json`).
4. Commit perubahan.

**Catatan:** mode kode room berjalan di GitHub Pages. Untuk mode IP, GitHub menyimpan kode proyek, tetapi GitHub Pages hanya melayani website statis dan tidak menjalankan proses Node.js/Socket.IO. Untuk multiplayer melalui jaringan lokal, jalankan server di komputer host seperti langkah di atas. Agar bisa dimainkan melalui internet dari lokasi berbeda, deploy `server.js` ke layanan hosting Node.js dan atur URL server pada klien.

## Struktur proyek

```text
grow-a-garden-github/
├── index.html        # Antarmuka game 2D dan klien Socket.IO
├── net.js            # Mode browser sebagai server (WebRTC)
├── server.js         # Server multiplayer lokal dan penyimpanan dunia
├── package.json      # Dependency dan perintah npm start
├── start.bat         # Peluncur Windows
├── start.sh          # Peluncur macOS/Linux
├── .gitignore        # Mengecualikan dependency dan data runtime
├── .nojekyll         # Penanda konfigurasi repositori
└── README.md         # Panduan ini
```


## Pembaruan cuaca dan pertahanan

- Saat HP pemain mencapai 0 dalam serangan zombie, kebun dan inventaris pemain tersebut direset ke kondisi awal, lalu permainan dimulai ulang otomatis.
- Zombie memiliki 10 HP; setiap peluru mengurangi 1 HP sehingga diperlukan 10 tembakan untuk mengalahkan satu zombie.
- Cuaca asteroid menghancurkan tanaman di bedeng kecuali Pohon alien, Apel black hole, Pohon Jupiter, Pohon bumi, Pohon misterius, Pohon bintang, dan Pohon angka.
- Tanaman baru: Pohon alien ($10.000), Pohon bintang ($999.999.999.999), dan Pohon angka ($100.000.000.000.000.000).
