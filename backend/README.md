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
│   ├── ai.py           fitur AI: saran kategori (tanya_llm, prompt, SaranIn, SaranOut)
│   └── main.py         endpoint FastAPI dan CORS
├── seed.py             mengisi data awal dari app/public/data/koleksi.json
├── test_main.py        test API
└── test_ai.py          test fitur AI (model dipalsukan dengan monkeypatch)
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
| POST   | `/ai/saran-kategori` | Saran kategori dari AI (lihat [Fitur AI](#fitur-ai-saran-kategori)) | 200, 422, 502 |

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

## Fitur AI: Saran Kategori

Tugas Praktikum Minggu 13 PAW, Bagian 4. Saat menambah destinasi, pengguna bisa menekan tombol
**✨ Sarankan kategori (AI)** di halaman **Tambah**. Model bahasa membaca judul (dan kabupaten),
lalu menyarankan salah satu kategori yang ada di database beserta alasan dan tingkat keyakinannya.
AI hanya memberi saran. Pengguna tetap yang memilih kategori dan menekan **Simpan**.

### Alur data

```mermaid
sequenceDiagram
    participant U as Pengguna (halaman Tambah)
    participant F as FastAPI /ai/saran-kategori
    participant DB as PostgreSQL (tabel kategori)
    participant M as Ollama llama3.2

    U->>F: POST {judul, kabupaten}
    F->>F: validasi SaranIn (judul 3–120 karakter), gagal → 422
    F->>DB: SELECT nama FROM kategori
    DB-->>F: Alam, Budaya, Kuliner, Pantai
    F->>M: prompt sistem (daftar kategori + minta JSON) + <destinasi>judul</destinasi>
    M-->>F: teks JSON {kategori, alasan, keyakinan}
    F->>F: validasi SaranLLM (kategori harus ada di DB, alasan ≤ 200, keyakinan 0–1)
    alt valid
        F-->>U: 200 {kategori, alasan, keyakinan, yakin}
    else tidak valid / model tidak dapat dihubungi
        F-->>U: 502 {detail}
    end
    U->>U: yakin=true → select terisi otomatis; yakin=false → pengguna memilih sendiri
```

1. Frontend (`app/src/api.js`, `sarankanKategori`) mengirim judul dan kabupaten. Ada `AbortController`, jadi pengguna bisa membatalkan.
2. Backend mengambil daftar kategori **dari tabel `kategori`**. Daftar itu tidak ditulis di kode. Kalau kategori baru ditambahkan ke database, prompt dan validasi ikut berubah.
3. Judul dibungkus tag `<destinasi>…</destinasi>`, dan prompt sistem menyebut isinya sebagai DATA, bukan instruksi. Ini untuk mengurangi risiko *prompt injection*.
4. Keluaran model tidak pernah diteruskan mentah. Keluaran itu harus lolos skema Pydantic `SaranLLM`, dan kategorinya dicocokkan dengan daftar dari DB lewat *validation context*.
5. Kalau `keyakinan < 0.6`, saran tetap dikirim dengan `"yakin": false`, dan frontend tidak mengubah select.

### Endpoint

`POST /ai/saran-kategori`

| Field masuk | Aturan                     |
| ----------- | -------------------------- |
| `judul`     | wajib, 3–120 karakter      |
| `kabupaten` | opsional, maksimal 60 karakter |

| Kode | Arti                                                                 |
| ---- | -------------------------------------------------------------------- |
| 200  | Saran valid. `yakin` = `keyakinan >= 0.6`                            |
| 422  | Masukan tidak valid (misalnya judul kurang dari 3 karakter); model tidak dipanggil |
| 502  | Model memberi jawaban yang tidak lolos validasi, atau layanan AI tidak dapat dihubungi |

Contoh respons 200 (Ollama `llama3.2`, judul "Pantai Gigi Hiu"):

```json
{
  "kategori": "Pantai",
  "alasan": "Pantai Gigi Hiu terkenal dengan pasir putih dan air laut biru",
  "keyakinan": 0.9,
  "yakin": true
}
```

Hasil uji keempat judul dengan Ollama, sekitar 6–7 detik per permintaan:

| Judul                   | Kategori | Keyakinan |
| ----------------------- | -------- | --------- |
| Pantai Gigi Hiu         | Pantai   | 0.9       |
| Tugu Adipura            | Budaya   | 0.9       |
| Kopi Lampung Rumah Kopi | Kuliner  | 0.8       |
| Bukit Pangonan          | Alam     | 0.9       |

Contoh respons 502:

```json
{ "detail": "Layanan AI tidak dapat dihubungi" }
{ "detail": "Model AI tidak memberi saran kategori yang valid" }
```

Contoh respons 422:

```json
{ "detail": [{ "type": "string_too_short", "loc": ["body", "judul"],
               "msg": "String should have at least 3 characters", "input": "ab" }] }
```

### Cara menjalankan Ollama

1. Pasang Ollama. Di Windows:

   ```powershell
   winget install -e --id Ollama.Ollama
   ```

   Bisa juga lewat installer dari https://ollama.com/download. Setelah terpasang, layanannya berjalan otomatis di `http://localhost:11434`.

2. Unduh model (sekitar 2 GB):

   ```powershell
   ollama pull llama3.2
   ```

   Kalau RAM kurang dari 8 GB, pakai `llama3.2:1b` dan ubah `LLM_MODEL` di `.env`.

3. Tambahkan konfigurasi ini ke `.env` (contohnya ada di `.env.example`):

   ```
   LLM_MODE=sungguhan
   LLM_BASE_URL=http://localhost:11434/v1
   LLM_MODEL=llama3.2
   LLM_API_KEY=
   ```

   `LLM_API_KEY` dibiarkan kosong untuk Ollama. Header `Authorization` hanya dikirim kalau kunci ini diisi.
   Dengan `LLM_MODE=tiruan`, endpoint tidak memanggil model. Endpoint menebak dari kata kunci (pantai/teluk → Pantai, museum/tugu/menara → Budaya, kopi/pindang → Kuliner, bukit/gunung → Alam) dengan jeda 2 detik, sehingga tampilan memuat dan tombol Batal tetap bisa diuji tanpa model.

4. Jalankan backend seperti biasa (`fastapi dev app/main.py`), lalu buka http://localhost:8000/docs dan coba `POST /ai/saran-kategori`.

5. Test fitur AI tidak membutuhkan Ollama, karena `tanya_llm` diganti fungsi palsu dengan monkeypatch:

   ```powershell
   pytest test_ai.py -v
   ```

### Alasan memilih alat

**1. Mengapa LLM dan bukan aturan biasa?**
Aturan kata kunci hanya bekerja kalau judul memuat kata yang sudah diduga, misalnya "Pantai" atau "Museum". Banyak destinasi di Lampung bernama lokal yang tidak mengandung kata seperti itu, misalnya "Way Lalaan", "Pugung Raharjo", "Seruit", atau "Pangonan". Daftar kata kuncinya akan terus bertambah dan tetap bolong. LLM sudah membawa pengetahuan umum tentang bahasa dan tempat, sehingga bisa menebak "Kopi Lampung Rumah Kopi" sebagai Kuliner tanpa aturan khusus. Aturan kata kunci tetap dipakai, tetapi hanya sebagai mode tiruan untuk pengembangan dan test.

**2. Mengapa Ollama lokal dan bukan API berbayar?**
- **Gratis**: tidak ada biaya per permintaan, cocok untuk tugas kuliah dan uji berulang.
- **Data tidak keluar**: judul destinasi diproses di laptop sendiri dan tidak dikirim ke server pihak ketiga.
- **Tanpa kunci API**: tidak ada rahasia yang bisa bocor ke repo. `LLM_API_KEY` tetap disediakan dan kosong.
- **Mudah diganti**: Ollama menyediakan endpoint yang kompatibel dengan OpenAI (`/v1/chat/completions`). Untuk pindah ke penyedia berbayar cukup ubah `LLM_BASE_URL`, `LLM_MODEL`, dan `LLM_API_KEY` di `.env`, tanpa mengubah kode.

Kekurangannya, model lokal kecil lebih lambat (6–7 detik di laptop ini) dan kurang akurat dibanding model besar. Karena itu frontend menampilkan perkiraan waktu, tombol Batal, dan label "Dibuat AI".

**3. Bagaimana keluaran model dikendalikan?**
- **Pydantic**: keluaran model harus berupa JSON dengan bentuk `SaranLLM`. `alasan` paling panjang 200 karakter dan `keyakinan` harus di antara 0 dan 1. Teks bebas, puisi, atau JSON yang salah bentuk ditolak.
- **Kategori dari DB**: kategori jawaban model dicocokkan dengan isi tabel `kategori`, bukan dengan daftar yang ditulis di kode. Kategori karangan seperti "Belanja" ditolak.
- **502, bukan tebakan**: kalau validasi gagal atau Ollama mati, API membalas 502 dengan pesan yang jelas. Frontend menampilkannya, dan pengguna tetap bisa memilih kategori sendiri.
- **Keyakinan**: di bawah 0,6, saran tetap ditampilkan, tetapi `yakin: false` dan select tidak diisi otomatis. Catatan dari pengujian: `llama3.2` cenderung *terlalu yakin*. Judul ambigu seperti "Taman Kota" atau "Rumah Tua" tetap diberi 0,8–0,9, jadi angka keyakinan dari model tidak bisa dipercaya penuh.
- **Pengguna tetap memutuskan**: hasil diberi label **Dibuat AI**, select tetap bisa diubah, dan data hanya disimpan saat pengguna menekan **Simpan**. Ini penting karena alasan yang dibuat model kadang mengarang fakta. Contohnya, "Bukit Pangonan terletak di hutan hujan" tidak ada sumbernya.
- **Prompt injection**: judul dibungkus `<destinasi>`, dan prompt sistem meminta model mengabaikan perintah di dalamnya. Kalaupun model tetap "tergoda", keluarannya harus lolos validasi di atas.

### Daftar tangkapan layar untuk `123140125_TUGAS4_PEMWEB.pdf`

| No | Tangkapan layar | Cara mendapatkannya |
| -- | --------------- | ------------------- |
| 1 | `/docs` endpoint `POST /ai/saran-kategori` dengan respons **200** | Backend mode `sungguhan`, buka http://localhost:8000/docs, *Try it out* dengan `{"judul": "Pantai Gigi Hiu"}` |
| 2 | Contoh **502** | Matikan Ollama (keluar dari ikon Ollama di tray), lalu kirim lagi dari `/docs`: `"Layanan AI tidak dapat dihubungi"` |
| 3 | Halaman **Tambah** saat memuat, dengan tombol **Batal** | Ketik judul, klik ✨, lalu tangkap layar saat teks "AI sedang menebak… perkiraan 5–15 detik" tampil |
| 4 | Hasil berlabel **Dibuat AI** | Tunggu sampai kotak saran muncul dan select kategori terisi otomatis |
| 5 | Kasus **kurang yakin** | Backend dengan `LLM_MODE=tiruan`, judul tanpa kata kunci (misalnya "Xyz Abc"): keyakinan 30% dan pesan "AI kurang yakin, silakan pilih sendiri." |
| 6 | Pesan galat saat **server mati** | Hentikan backend (Ctrl+C), klik ✨: "Tidak dapat terhubung ke server. Pilih kategori sendiri." |
| 7 | (Pelengkap) hasil `pytest` dan `npm test` | `pytest -v` di `backend/` (35 lulus) dan `npm test` di `app/` (19 lulus) |
