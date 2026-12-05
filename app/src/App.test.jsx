import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.jsx'
import mahasiswa from '../mahasiswa.json'

const DATA = [
  {
    id: '1',
    judul: 'Pantai Uji Coba',
    kategori: 'Pantai',
    kabupaten: 'Pesawaran',
    hargaTiket: 15000,
    jamBuka: '07.00-17.00',
  },
  {
    id: '2',
    judul: 'Museum Uji Coba',
    kategori: 'Budaya',
    kabupaten: 'Bandar Lampung',
    hargaTiket: 5000,
    jamBuka: '08.00-14.00',
  },
]

const json = (isi, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { 'Content-Type': 'application/json' } })

function mockApi({ post, del, get } = {}) {
  return vi.fn(async (url, init = {}) => {
    const { pathname } = new URL(url)
    const method = init.method ?? 'GET'
    if (method === 'GET' && pathname === '/item') return get ? get() : json(DATA)
    if (method === 'POST' && pathname === '/item') {
      return post ? post() : json({ ...JSON.parse(init.body), id: '99' }, 201)
    }
    if (method === 'DELETE' && pathname.startsWith('/item/')) {
      return del ? del() : new Response(null, { status: 204 })
    }
    return json({ detail: 'Not Found' }, 404)
  })
}

const panggilan = (method) => fetch.mock.calls.filter(([, init = {}]) => (init.method ?? 'GET') === method)

beforeEach(() => {
  vi.stubGlobal('fetch', mockApi())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function buka(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

test('rute tidak dikenal menampilkan 404', () => {
  buka('/tidak-ada')
  expect(screen.getByRole('heading', { name: '404' })).toBeInTheDocument()
})

test('menampilkan data hasil fetch GET /item di halaman koleksi', async () => {
  buka('/koleksi')
  expect(await screen.findByText('Pantai Uji Coba')).toBeInTheDocument()
  expect(screen.getByText('Museum Uji Coba')).toBeInTheDocument()
  const [[url]] = panggilan('GET')
  expect(new URL(url).pathname).toBe('/item')
})

test('form menolak judul kosong', async () => {
  buka('/tambah')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Judul wajib diisi')
  expect(panggilan('POST')).toHaveLength(0)
})

test('id yang tidak ada menampilkan pesan tidak ditemukan', async () => {
  buka('/koleksi/999')
  expect(await screen.findByText(/tidak ditemukan/i)).toBeInTheDocument()
  expect(screen.queryByText('404')).not.toBeInTheDocument()
})

test('pencarian menyaring kartu sesuai judul', async () => {
  const user = userEvent.setup()
  buka('/koleksi')
  await screen.findByText('Museum Uji Coba')
  await user.type(screen.getByRole('searchbox'), 'pantai')
  expect(screen.getByText('Pantai Uji Coba')).toBeInTheDocument()
  expect(screen.queryByText('Museum Uji Coba')).not.toBeInTheDocument()
})

test('halaman statistik menampilkan tabel jumlah per kategori', async () => {
  buka('/statistik')
  const tabel = await screen.findByRole('table')
  expect(within(tabel).getByText('Pantai')).toBeInTheDocument()
  expect(within(tabel).getByText('Budaya')).toBeInTheDocument()
  expect(within(tabel).getByText('Total')).toBeInTheDocument()
})

test('halaman tentang menampilkan nama dan NIM', () => {
  buka('/tentang')
  expect(screen.getByText(mahasiswa.nim)).toBeInTheDocument()
  expect(screen.getByText(mahasiswa.nama)).toBeInTheDocument()
})

test('menyimpan item baru mengirim POST /item lalu tampil di koleksi', async () => {
  const user = userEvent.setup()
  buka('/tambah')
  await screen.findByRole('button', { name: 'Simpan' })
  await user.type(screen.getByLabelText('Judul'), 'Air Terjun Uji Coba')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Air Terjun Uji Coba')).toBeInTheDocument()
  expect(screen.getByRole('searchbox')).toBeInTheDocument()

  const [[url, init]] = panggilan('POST')
  expect(new URL(url).pathname).toBe('/item')
  expect(init.headers['Content-Type']).toBe('application/json')
  expect(JSON.parse(init.body)).toEqual({
    judul: 'Air Terjun Uji Coba',
    kategori: 'Pantai',
    kabupaten: 'Bandar Lampung',
    hargaTiket: 0,
    jamBuka: '08.00-17.00',
  })
  expect(localStorage.length).toBe(0)
})

test('pesan 422 dari API tampil di form dan tidak pindah halaman', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi({ post: () => json({ detail: [{ msg: "Kategori 'Gunung' tidak dikenal" }] }, 422) }),
  )
  const user = userEvent.setup()
  buka('/tambah')
  await user.type(screen.getByLabelText('Judul'), 'Air Terjun Uji Coba')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("Kategori 'Gunung' tidak dikenal")
  expect(screen.getByRole('heading', { name: 'Tambah Destinasi' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Simpan' })).toBeEnabled()
})

test('hapus dari detail mengirim DELETE /item/{id} lalu item hilang dari koleksi', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  buka('/koleksi/2')
  await user.click(await screen.findByRole('button', { name: 'Hapus' }))
  await screen.findByRole('searchbox')
  expect(screen.queryByText('Museum Uji Coba')).not.toBeInTheDocument()
  expect(screen.getByText('Pantai Uji Coba')).toBeInTheDocument()
  const [[url]] = panggilan('DELETE')
  expect(new URL(url).pathname).toBe('/item/2')
})

test('hapus yang gagal menampilkan pesan dan item tetap ada', async () => {
  vi.stubGlobal('fetch', mockApi({ del: () => json({ detail: 'Destinasi tidak ditemukan' }, 404) }))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  buka('/koleksi/2')
  await user.click(await screen.findByRole('button', { name: 'Hapus' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Destinasi tidak ditemukan')
  expect(screen.getByRole('heading', { name: 'Museum Uji Coba' })).toBeInTheDocument()
})

test('server API mati menampilkan pesan gagal memuat', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi({
      get: () => {
        throw new TypeError('Failed to fetch')
      },
    }),
  )
  buka('/koleksi')
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Tidak dapat terhubung ke server API/))
})
