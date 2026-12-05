import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sarankanKategori } from '../api.js'
import useKoleksi from '../hooks/useKoleksi.js'
import './Tambah.css'

const KATEGORI = ['Pantai', 'Alam', 'Budaya', 'Kuliner']

const KABUPATEN = [
  'Bandar Lampung',
  'Metro',
  'Lampung Barat',
  'Lampung Selatan',
  'Lampung Tengah',
  'Lampung Timur',
  'Lampung Utara',
  'Mesuji',
  'Pesawaran',
  'Pesisir Barat',
  'Pringsewu',
  'Tanggamus',
  'Tulang Bawang',
  'Tulang Bawang Barat',
  'Way Kanan',
]

const AWAL = {
  judul: '',
  kategori: 'Pantai',
  kabupaten: 'Bandar Lampung',
  hargaTiket: '0',
  jamBuka: '08.00-17.00',
}

export default function Tambah() {
  const { tambah } = useKoleksi()
  const navigate = useNavigate()
  const [form, setForm] = useState(AWAL)
  const [galat, setGalat] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)

  // Fitur AI: saran kategori
  const [ai, setAi] = useState({ status: 'diam' }) // diam | memuat | hasil | galat | batal
  const pengendali = useRef(null)
  const memuatAi = ai.status === 'memuat'

  useEffect(() => () => pengendali.current?.abort(), []) // batalkan bila halaman ditinggalkan

  const ubah = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const mintaSaran = async () => {
    const ac = new AbortController()
    pengendali.current = ac
    setAi({ status: 'memuat' })
    try {
      const saran = await sarankanKategori(form.judul.trim(), form.kabupaten, ac.signal)
      const diterapkan = saran.yakin && KATEGORI.includes(saran.kategori)
      if (diterapkan) setForm((f) => ({ ...f, kategori: saran.kategori }))
      setAi({ status: 'hasil', saran, diterapkan })
    } catch (err) {
      if (err.name === 'AbortError') setAi({ status: 'batal' })
      else if (err.status === 502) setAi({ status: 'galat', pesan: 'AI gagal memberi saran yang valid. Coba lagi atau pilih kategori sendiri.' })
      else if (err.jaringan) setAi({ status: 'galat', pesan: 'Tidak dapat terhubung ke server. Pilih kategori sendiri.' })
      else setAi({ status: 'galat', pesan: err.message })
    } finally {
      if (pengendali.current === ac) pengendali.current = null
    }
  }

  const batalkanSaran = () => pengendali.current?.abort()

  const simpan = async (e) => {
    e.preventDefault()
    if (form.judul.trim().length < 3) {
      setGalat('Judul wajib diisi, minimal 3 karakter.')
      return
    }
    setGalat('')
    setMenyimpan(true)
    try {
      await tambah({
        ...form,
        judul: form.judul.trim(),
        jamBuka: form.jamBuka.trim(),
        hargaTiket: Number(form.hargaTiket) || 0,
      })
      navigate('/koleksi')
    } catch (err) {
      setGalat(err.message)
      setMenyimpan(false)
    }
  }

  return (
    <form className="formulir" onSubmit={simpan} noValidate>
      <h1>Tambah Destinasi</h1>

      <label htmlFor="judul">Judul</label>
      <input
        id="judul"
        name="judul"
        value={form.judul}
        onChange={ubah}
        placeholder="Nama destinasi"
        aria-invalid={galat ? 'true' : 'false'}
      />
      {galat && (
        <p role="alert" className="galat">
          {galat}
        </p>
      )}

      <label htmlFor="kategori">Kategori</label>
      <div className="baris-kategori">
        <select id="kategori" name="kategori" value={form.kategori} onChange={ubah}>
          {KATEGORI.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          type="button"
          className="tombol-ai"
          onClick={mintaSaran}
          disabled={form.judul.trim().length < 3 || memuatAi}
        >
          ✨ Sarankan kategori (AI)
        </button>
      </div>

      <div aria-live="polite" className="status-ai">
        {memuatAi && (
          <p className="memuat-ai">
            AI sedang menebak… perkiraan 5–15 detik{' '}
            <button type="button" className="tombol-batal" onClick={batalkanSaran}>
              Batal
            </button>
          </p>
        )}
        {ai.status === 'batal' && <p className="catatan-ai">Permintaan saran dibatalkan.</p>}
      </div>
      {ai.status === 'galat' && (
        <p role="alert" className="galat">
          {ai.pesan}
        </p>
      )}
      {ai.status === 'hasil' && (
        <section className="kotak-ai" aria-label="Saran kategori dari AI">
          <span className="lencana-ai">Dibuat AI</span>
          <p>
            Saran: <strong>{ai.saran.kategori}</strong> (keyakinan {Math.round(ai.saran.keyakinan * 100)}%)
          </p>
          <p className="alasan-ai">{ai.saran.alasan}</p>
          {ai.diterapkan ? (
            <p className="catatan-ai">Kategori sudah diisi otomatis. Periksa dan ubah bila kurang tepat.</p>
          ) : (
            <p className="catatan-ai kurang-yakin">AI kurang yakin, silakan pilih sendiri.</p>
          )}
        </section>
      )}

      <label htmlFor="kabupaten">Kabupaten/Kota</label>
      <select id="kabupaten" name="kabupaten" value={form.kabupaten} onChange={ubah}>
        {KABUPATEN.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>

      <label htmlFor="hargaTiket">Harga Tiket (Rp)</label>
      <input id="hargaTiket" name="hargaTiket" type="number" min="0" step="1000" value={form.hargaTiket} onChange={ubah} />

      <label htmlFor="jamBuka">Jam Buka</label>
      <input id="jamBuka" name="jamBuka" value={form.jamBuka} onChange={ubah} placeholder="08.00-17.00" />

      <button type="submit" disabled={menyimpan}>
        Simpan
      </button>
    </form>
  )
}
