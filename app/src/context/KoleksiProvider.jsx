import { useEffect, useState } from 'react'
import { KoleksiContext } from './koleksiContext.js'
import { ambilItems, hapusItem, tambahItem, ubahItem } from '../api.js'

export function KoleksiProvider({ children }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let aktif = true
    ambilItems()
      .then((data) => aktif && setItems(data))
      .catch((err) => aktif && setError(err.message))
      .finally(() => aktif && setLoading(false))
    return () => {
      aktif = false
    }
  }, [])

  const tambah = async (item) => {
    const baru = await tambahItem(item)
    setItems((lama) => [...lama, baru])
    return baru
  }

  const ubah = async (id, item) => {
    const hasil = await ubahItem(id, item)
    setItems((lama) => lama.map((i) => (i.id === hasil.id ? hasil : i)))
    return hasil
  }

  const hapus = async (id) => {
    await hapusItem(id)
    setItems((lama) => lama.filter((i) => i.id !== String(id)))
  }

  return (
    <KoleksiContext.Provider value={{ items, loading, error, tambah, ubah, hapus }}>
      {children}
    </KoleksiContext.Provider>
  )
}
