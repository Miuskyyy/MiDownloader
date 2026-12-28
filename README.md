# MiDownloader

Ekstensi Chrome untuk mengunduh video, foto, dan musik dari halaman web. Gambar bisa disimpan satu-satu, sebagai PDF, ZIP, atau satu gambar panjang.

## Pemasangan
1. Ekstrak zip, lalu buka `chrome://extensions`.
2. Nyalakan **Developer mode** (kanan atas).
3. Klik **Load unpacked**, pilih folder `MiDownloader`.
4. Memperbarui: timpa isi folder lama, klik tombol **muat ulang** di kartu ekstensi, lalu tekan F5 di halaman web.

## Dua cara mengunduh
**Lewat ikon di halaman.** Arahkan kursor ke video atau foto, klik ikon unduh. File langsung tersimpan apa adanya dengan kualitas tertinggi.

**Lewat side bar.** Klik ikon ekstensi atau tekan `Alt+Shift+P`. Angka di ikon menunjukkan jumlah video dan foto besar di halaman.

## Pilih File
**Gambar**
1. Pilih **Fokus gambar**, lalu klik gambar yang mau diambil (Shift + klik untuk rentang).
2. Pensil untuk memotong atau memutar; panah untuk menggabungkan gambar yang terpotong.
3. Pilih bentuk hasil (PDF, foto satu-satu, ZIP, gambar panjang), lalu **Unduh**.

**Video**
1. Centang video, lalu tekan **Unduh** di bawah. Ceklis = pilih semua, X = batal, panah melingkar = muat ulang.
2. Per video bisa memilih ukuran, atau tombol musik untuk MP3 saja.
3. **Potong dari / Sampai** diisi menit:detik, mis. `0:05` sampai `1:20`. Awal video dibulatkan mundur ke keyframe terdekat, MP3 dipotong tepat.

Ikon daftar di kanan bawah menampilkan persentase unduhan dan riwayat.

## Pengaturan
* **Umum**: pola nama file (klik bagian untuk menambah atau membuang, **Reset** untuk bawaan), lokasi simpan, tampilan, cadangan.
* **Gambar**: tombol di foto, format, kualitas, PDF, pengambilan galeri.
* **Video**: tombol di video, konten berisi banyak file, kualitas MP3.

## Nama file
`{@author}` adalah username (mis. `@juun`), `{author}` adalah nama tampilan. Kalau situs tidak memberi nama tampilan, yang dipakai username.

Tombol **Ekspor** di Pengaturan menyimpan setelan umum, setelan khusus tiap web, dan setelan side bar.

## Setelan khusus per web
Di tab **Pengaturan**, centang **Khusus web ini** agar web tersebut punya pola nama, folder, dan setelan sendiri. Web lain tetap memakai setelan bawaan. Menghapus centang akan membuang setelan khusus web itu. Daftar "Matikan di situs ini" dan jumlah unduhan bersamaan selalu berlaku untuk semua web.

## Susunan folder
Jika **Simpan ke folder khusus** menyala:

| Yang diunduh | Lokasi |
|---|---|
| Dari ikon, video, PDF, ZIP | `Downloads/MiDownloader/<nama web>/` |
| Foto satu-satu atau gambar panjang dari side bar | `Downloads/MiDownloader/<nama web>/<judul>/` |

Jika dimatikan, file masuk langsung ke `Downloads`.

## YouTube
YouTube tidak didukung ekstensi ini, pakai IDM.

## Batasan
Situs bisa mengubah cara memuat media kapan saja. Video berproteksi (DRM) tidak bisa diunduh.
