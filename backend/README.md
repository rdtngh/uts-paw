# Backend Destinasi Wisata Lampung (FastAPI + PostgreSQL)

Tugas Praktikum Minggu 12 PAW, Bagian 4: Studi Kasus Website UTS dengan PostgreSQL.
Raditya Alrasyid Nugroho (123140125).

Website React di `app/` tidak lagi menyimpan data di localStorage. Semua data destinasi
disimpan di PostgreSQL dan diakses lewat API FastAPI di folder ini.

| Bagian   | Teknologi                                           |
| -------- | --------------------------------------------------- |
| Database | PostgreSQL, database `wisata_123140125`, user `radit` |
| ORM      | SQLAlchemy 2 (`Mapped`, `mapped_column`)            |
| Migrasi  | Alembic                                             |
| API      | FastAPI + Pydantic 2                                |
| Test     | pytest + TestClient terhadap database sungguhan     |

## Struktur

```
backend/
├── .env.example        contoh DATABASE_URL (salin menjadi .env)
├── requirements.txt
├── alembic.ini
├── alembic/
│   ├── env.py          membaca .env dan memakai Base.metadata
│   └── versions/       berkas migrasi
├── app/
│   ├── database.py     engine, Base, get_db()
│   ├── models.py       model Kategori dan Item
│   ├── schemas.py      ItemIn, ItemOut, KategoriOut (JSON camelCase)
│   └── main.py         endpoint FastAPI dan CORS
├── seed.py             mengisi data awal dari app/public/data/koleksi.json
└── test_main.py        test API
```

## Cara menyiapkan

Perintah di bawah memakai PowerShell di Windows dan dijalankan dari folder `backend/`.

1. Buat virtual environment, lalu pasang paket:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Salin `.env.example` menjadi `.env`, lalu ganti `GANTI_PASSWORD` dengan password user `radit`:

   ```powershell
   Copy-Item .env.example .env
   ```

   File `.env` tercantum di `.gitignore`, jadi password tidak ikut ter-commit.

3. Buat tabel lewat migrasi:

   ```powershell
   alembic upgrade head
   ```

4. Isi data awal. Seed aman dijalankan berulang kali, karena item dengan judul yang sudah ada dilewati:

   ```powershell
   python seed.py
   ```

5. Jalankan server API:

   ```powershell
   fastapi dev app/main.py
   ```

   API berjalan di http://localhost:8000. Dokumentasi interaktifnya ada di http://localhost:8000/docs.

6. Jalankan test API (server tidak perlu menyala):

   ```powershell
   pytest -v
   ```

### Menjalankan frontend

Buka terminal kedua di folder `app/`:

```powershell
npm install
npm run dev
```

Website berjalan di http://localhost:5173. Secara bawaan frontend memanggil API di
`http://localhost:8000`. Kalau alamat API berbeda, salin `app/.env.example` menjadi `app/.env`
lalu ubah `VITE_API_URL`.

## Diagram tabel

```mermaid
erDiagram
    kategori ||--o{ item : "memiliki"

    kategori {
        integer id PK "SERIAL"
        varchar(50) nama UK "NOT NULL"
    }

    item {
        integer id PK "SERIAL"
        varchar(120) judul "NOT NULL"
        integer kategori_id FK "NOT NULL, INDEX, ON DELETE RESTRICT"
        varchar(60) kabupaten "NOT NULL"
        integer harga_tiket "NOT NULL, DEFAULT 0, CHECK >= 0"
        varchar(20) jam_buka "NOT NULL"
        timestamptz dibuat "NOT NULL, DEFAULT now()"
    }
```

- Relasinya **kategori 1–N item**: satu kategori dipakai banyak destinasi, dan setiap destinasi wajib punya tepat satu kategori.
- `ON DELETE RESTRICT`: kategori yang masih dipakai item tidak bisa dihapus.
- `UNIQUE (nama)`: tidak boleh ada dua kategori dengan nama yang sama.
- `CHECK (harga_tiket >= 0)`: harga tiket tidak boleh negatif. Aturan ini tetap berlaku walaupun data dimasukkan tanpa lewat API.
- Index `ix_item_kategori_id` mempercepat penyaringan item berdasarkan kategori.

## Endpoint

Body dan respons memakai camelCase, sama seperti item di `koleksi.json`:

```json
{ "id": "1", "judul": "Pantai Sari Ringgung", "kategori": "Pantai",
  "kabupaten": "Pesawaran", "hargaTiket": 25000, "jamBuka": "07.00-17.00" }
```

| Method | Path          | Keterangan                                                           | Kode status     |
| ------ | ------------- | -------------------------------------------------------------------- | --------------- |
| GET    | `/kategori`   | Daftar kategori                                                      | 200             |
| GET    | `/item`       | Daftar item urut id. Query opsional: `kategori` (nama) dan `q` (cari judul, tidak peka huruf besar) | 200 |
| GET    | `/item/{id}`  | Detail satu item                                                     | 200, 404        |
| POST   | `/item`       | Tambah item                                                          | 201, 422        |
| PUT    | `/item/{id}`  | Ubah seluruh isi item                                                | 200, 404, 422   |
| DELETE | `/item/{id}`  | Hapus item                                                           | 204, 404        |

- **404**: `{"detail": "Destinasi tidak ditemukan"}`.
- **422** muncul kalau data tidak valid atau nama kategori tidak dikenal. Pesannya selalu ada di `detail[0].msg`, contohnya `Kategori 'Gunung' tidak dikenal. Pilih salah satu: Alam, Budaya, Kuliner, Pantai`.
- Aturan validasi `ItemIn`:
  - `judul`: 3–120 karakter;
  - `kabupaten`: minimal 3 karakter;
  - `hargaTiket`: bilangan bulat ≥ 0;
  - `jamBuka`: harus berformat `HH.MM-HH.MM`.
- CORS mengizinkan `http://localhost:5173` (Vite dev) dan `http://localhost:4173` (Vite preview).

## Bukti data tetap ada setelah restart

1. Jalankan backend (`fastapi dev app/main.py`) dan frontend (`npm run dev`).
2. Buka http://localhost:5173/koleksi dan pastikan 12 destinasi tampil. Data ini datang dari GET /item.
3. Tambah destinasi baru di halaman **Tambah**. Destinasi itu langsung muncul di Koleksi.
4. Matikan backend dengan `Ctrl+C` di terminalnya. Kalau halaman di-refresh sekarang, akan muncul pesan "Tidak dapat terhubung ke server API".
5. Nyalakan lagi backend dengan `fastapi dev app/main.py`, lalu refresh halaman. Destinasi baru tadi masih ada, karena tersimpan di PostgreSQL, bukan di memori server atau localStorage browser.
6. Cek langsung di database:

   ```powershell
   psql -U radit -d wisata_123140125 -c "SELECT id, judul, kategori_id, dibuat FROM item ORDER BY id DESC LIMIT 3;"
   ```

7. Hapus satu destinasi lewat halaman **Detail**, lalu jalankan lagi query di langkah 6. Baris tersebut sudah tidak ada.
