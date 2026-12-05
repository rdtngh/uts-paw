import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import PesanStatus from '../components/PesanStatus.jsx'
import useKoleksi from '../hooks/useKoleksi.js'
import './Detail.css'

const formatHarga = (harga) => (Number(harga) === 0 ? 'Gratis' : `Rp${Number(harga).toLocaleString('id-ID')}`)

export default function Detail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { items, loading, error, hapus } = useKoleksi()
  const [galat, setGalat] = useState('')
  const [menghapus, setMenghapus] = useState(false)

  if (loading || error) return <PesanStatus loading={loading} error={error} />

  const item = items.find((i) => String(i.id) === String(id))

  if (!item) {
    return (
      <section>
        <h1>Destinasi tidak ditemukan</h1>
        <p>Destinasi yang kamu cari tidak ada atau sudah dihapus.</p>
        <Link to="/koleksi">Kembali ke koleksi</Link>
      </section>
    )
  }

  const konfirmasiHapus = async () => {
    if (!window.confirm(`Hapus "${item.judul}" dari koleksi?`)) return
    setGalat('')
    setMenghapus(true)
    try {
      await hapus(item.id)
      navigate('/koleksi')
    } catch (err) {
      setGalat(`Gagal menghapus: ${err.message}`)
      setMenghapus(false)
    }
  }

  return (
    <section>
      <h1>{item.judul}</h1>
      <dl className="rincian">
        <dt>Kategori</dt>
        <dd>{item.kategori}</dd>
        <dt>Kabupaten/Kota</dt>
        <dd>{item.kabupaten}</dd>
        <dt>Harga Tiket</dt>
        <dd>{formatHarga(item.hargaTiket)}</dd>
        <dt>Jam Buka</dt>
        <dd>{item.jamBuka}</dd>
      </dl>
      {galat && (
        <p role="alert" className="pesan-status pesan-gagal">
          {galat}
        </p>
      )}
      <div className="aksi">
        <button type="button" className="tombol-hapus" onClick={konfirmasiHapus} disabled={menghapus}>
          Hapus
        </button>
        <Link to="/koleksi">Kembali ke koleksi</Link>
      </div>
    </section>
  )
}
