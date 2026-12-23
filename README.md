# Grow a Garden 2D

Game berkebun 2D berbasis HTML, CSS, dan JavaScript. Tidak memerlukan proses build, framework, atau instalasi dependency.

## Menjalankan di komputer

1. Buka `index.html` menggunakan browser modern (Google Chrome, Microsoft Edge, Firefox, atau Safari).
2. Progres permainan disimpan otomatis menggunakan `localStorage` pada browser dan perangkat yang digunakan.

## Isi game

- Tiga toko: benih, penjualan hasil panen, dan alat.
- Berbagai tanaman, termasuk tanaman tambahan dengan harga khusus.
- Menanam, menumbuhkan, memanen, dan menjual hasil panen.
- Alat penyiram, robot kebun, sekop, pistol, dan peluru.
- Cuaca cerah, hujan, kemarau, hujan pelangi, dan serangan zombie.
- Sistem HP pemain dan pertarungan zombie.
- Slot pemain lokal maksimal 10.

## Publikasikan dengan GitHub Pages

1. Buat repository baru di GitHub.
2. Ekstrak ZIP ini di komputer.
3. Unggah **isi folder** hasil ekstrak ke root repository. Pastikan `index.html` berada langsung di root, bukan di dalam subfolder tambahan.
4. Buka **Settings → Pages** pada repository.
5. Pada **Build and deployment**, pilih **Deploy from a branch**.
6. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
7. Tunggu proses deployment GitHub Pages selesai. URL situs akan ditampilkan pada halaman Pages repository.

## Catatan penyimpanan dan multiplayer

- Penyimpanan `localStorage` bersifat lokal untuk browser dan perangkat yang sama. Data tidak otomatis tersinkron antarperangkat atau antar-pengunjung situs.
- Sepuluh slot pemain pada versi ini merupakan simulasi lokal di satu browser, bukan multiplayer online lintas perangkat.
- Menghapus data situs atau penyimpanan browser dapat menghapus progres permainan.
- Karena game berupa situs statis, GitHub Pages dapat meng-host game ini tanpa backend.
