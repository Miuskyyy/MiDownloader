# MiDownloader

[English](README.md) | **Bahasa Indonesia**

Ekstensi Chrome untuk mengunduh video, foto, dan musik dari halaman web. Gambar bisa disimpan satu-satu, sebagai PDF, ZIP, atau satu gambar panjang.

## Pemasangan
1. Unduh proyek ini lalu ekstrak.
2. Buka `chrome://extensions` dan nyalakan **Developer mode** (kanan atas).
3. Klik **Load unpacked**, pilih folder `MiDownloader`.
4. Memperbarui: timpa isi folder lama, klik **muat ulang** di kartu ekstensi, lalu tekan F5 di halaman web.

## Ikon unduh di halaman
Tersedia di Facebook, Instagram, TikTok, X, Threads, Pinterest, Pixiv, dan Reddit. Di web lain, arahkan kursor ke video atau foto.

* Sekali klik mengunduh dengan kualitas tertinggi.
* Panah di sebelahnya membuka pilihan ukuran (dengan perkiraan MB), musik, atau subtitle bila ada.
* Angka di ikon menunjukkan jumlah file dalam satu postingan.

## Side bar
Klik ikon ekstensi atau tekan `Alt+Shift+P`.

**Gambar**
1. Pilih **Fokus gambar**, lalu klik gambar yang mau diambil (Shift + klik untuk rentang).
2. Gunakan pensil untuk memotong atau memutar, panah untuk menggabungkan gambar yang terpotong.
3. Pilih bentuk hasil (PDF, foto satu-satu, ZIP, gambar panjang), lalu **Unduh**.

**Video**
1. Centang video (bisa klik gambarnya), lalu tekan **Unduh**.
2. Tiap video bisa dipilih ukurannya, atau diambil musiknya saja (MP3).
3. **Potong dari / Sampai** diisi menit:detik, mis. `0:05` sampai `1:20`.

Daftar unduhan (ikon di kanan bawah) menampilkan persentase, dengan tombol **Jeda**, **Batal**, dan **Ulangi**.

## Pengaturan
* **Umum**: pola nama file, lokasi simpan, tampilan, bahasa, ekspor dan impor.
* **Gambar**: tombol di foto, format, kualitas, PDF, pengambilan galeri.
* **Video**: tombol di video, konten berisi banyak file, kualitas MP3.
* **Khusus web ini**: web tersebut punya setelan sendiri tanpa mengubah setelan web lain.

## Nama file
Pola bawaan: `{platform} {@author} {datetime}`. Klik bagian di Pengaturan untuk menambah atau membuang.
`{@author}` adalah username (mis. `@juun`), `{author}` adalah nama tampilan.

## Susunan folder
| Yang diunduh | Lokasi |
|---|---|
| Dari ikon, video, PDF, ZIP | `Downloads/MiDownloader/<nama web>/` |
| Foto satu-satu atau gambar panjang dari side bar | `Downloads/MiDownloader/<nama web>/<judul>/` |

Jika **Simpan ke folder khusus** dimatikan, file masuk langsung ke `Downloads`.

## Batasan
* YouTube tidak didukung.
* Video berproteksi (DRM) tidak bisa diunduh.
* Situs bisa mengubah cara memuat media kapan saja.
* Unduh hanya konten yang boleh kamu simpan, dan hormati hak pembuatnya.
