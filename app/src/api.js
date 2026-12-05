const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

async function minta(path, { method = 'GET', body } = {}) {
  const init = { method }
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(`${API}${path}`, init)
  } catch {
    throw new Error(`Tidak dapat terhubung ke server API (${API}).`)
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = data?.detail
    const pesan = Array.isArray(detail) ? detail[0]?.msg : detail
    throw new Error(pesan || `Permintaan gagal (status ${res.status})`)
  }
  return data
}

export const ambilItems = () => minta('/item')
export const tambahItem = (item) => minta('/item', { method: 'POST', body: item })
export const ubahItem = (id, item) => minta(`/item/${id}`, { method: 'PUT', body: item })
export const hapusItem = (id) => minta(`/item/${id}`, { method: 'DELETE' })
