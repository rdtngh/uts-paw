const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

async function minta(path, { method = 'GET', body, signal } = {}) {
  const init = { method, signal }
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(`${API}${path}`, init)
  } catch (err) {
    if (err?.name === 'AbortError') throw err // dibatalkan pengguna, bukan galat jaringan
    const galat = new Error(`Tidak dapat terhubung ke server API (${API}).`)
    galat.jaringan = true
    throw galat
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = data?.detail
    const pesan = Array.isArray(detail) ? detail[0]?.msg : detail
    const galat = new Error(pesan || `Permintaan gagal (status ${res.status})`)
    galat.status = res.status
    throw galat
  }
  return data
}

export const ambilItems = () => minta('/item')
export const tambahItem = (item) => minta('/item', { method: 'POST', body: item })
export const ubahItem = (id, item) => minta(`/item/${id}`, { method: 'PUT', body: item })
export const hapusItem = (id) => minta(`/item/${id}`, { method: 'DELETE' })

// Fitur AI: saran kategori. Hasilnya hanya saran; pengguna tetap memilih dan menekan Simpan.
export const sarankanKategori = (judul, kabupaten, signal) =>
  minta('/ai/saran-kategori', { method: 'POST', body: { judul, kabupaten: kabupaten || null }, signal })
