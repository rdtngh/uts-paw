import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'

const json = (isi, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { 'Content-Type': 'application/json' } })

// mock fetch: GET /item untuk koleksi, POST /ai/saran-kategori sesuai skenario test
function mockApi(saran) {
  return vi.fn(async (url, init = {}) => {
    const { pathname } = new URL(url)
    const method = init.method ?? 'GET'
    if (method === 'GET' && pathname === '/item') return json([])
    if (method === 'POST' && pathname === '/ai/saran-kategori') return saran(init)
    return json({ detail: 'Not Found' }, 404)
  })
}

const panggilanAi = () => fetch.mock.calls.filter(([url]) => url.endsWith('/ai/saran-kategori'))

async function bukaTambah() {
  render(
    <MemoryRouter initialEntries={['/tambah']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: 'Tambah Destinasi' })
}

const tombolAi = () => screen.getByRole('button', { name: /Sarankan kategori \(AI\)/ })

beforeEach(() => {
  vi.stubGlobal('fetch', mockApi(() => json({ detail: 'belum diatur' }, 500)))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('tombol AI mati bila judul kurang dari 3 karakter', async () => {
  const user = userEvent.setup()
  await bukaTambah()
  expect(tombolAi()).toBeDisabled()
  await user.type(screen.getByLabelText('Judul'), 'ab')
  expect(tombolAi()).toBeDisabled()
  await user.type(screen.getByLabelText('Judul'), 'c')
  expect(tombolAi()).toBeEnabled()
})

test('alur sukses: kotak Dibuat AI tampil dan select terisi otomatis, tetap bisa diubah', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(() => json({ kategori: 'Budaya', alasan: 'Tugu adalah monumen.', keyakinan: 0.92, yakin: true })),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Tugu Adipura')
  await user.click(tombolAi())

  const kotak = await screen.findByRole('region', { name: 'Saran kategori dari AI' })
  expect(within(kotak).getByText('Dibuat AI')).toBeInTheDocument()
  expect(kotak).toHaveTextContent('Budaya')
  expect(kotak).toHaveTextContent('92%')
  expect(kotak).toHaveTextContent('Tugu adalah monumen.')
  expect(screen.getByLabelText('Kategori')).toHaveValue('Budaya')

  // body yang dikirim berisi judul dan kabupaten
  const [, init] = panggilanAi()[0]
  expect(JSON.parse(init.body)).toEqual({ judul: 'Tugu Adipura', kabupaten: 'Bandar Lampung' })

  // pengguna tetap bisa mengganti pilihan AI
  await user.selectOptions(screen.getByLabelText('Kategori'), 'Alam')
  expect(screen.getByLabelText('Kategori')).toHaveValue('Alam')
})

test('yakin=false: tampil pesan kurang yakin dan select tidak diubah', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(() => json({ kategori: 'Alam', alasan: 'Judul ambigu.', keyakinan: 0.4, yakin: false })),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Bukit Pangonan')
  await user.click(tombolAi())

  expect(await screen.findByText('AI kurang yakin, silakan pilih sendiri.')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Saran kategori dari AI' })).toHaveTextContent('40%')
  expect(screen.getByLabelText('Kategori')).toHaveValue('Pantai') // nilai awal, tidak berubah
})

test('502: tampil pesan galat yang jelas dan select tidak diubah', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(() => json({ detail: 'Model AI tidak memberi saran kategori yang valid' }, 502)),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Pantai Gigi Hiu')
  await user.click(tombolAi())

  expect(await screen.findByRole('alert')).toHaveTextContent('AI gagal memberi saran yang valid')
  expect(screen.queryByText('Dibuat AI')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Kategori')).toHaveValue('Pantai')
  expect(tombolAi()).toBeEnabled() // bisa dicoba lagi
})

test('server mati: tampil "Tidak dapat terhubung ke server"', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(() => {
      throw new TypeError('Failed to fetch')
    }),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Pantai Gigi Hiu')
  await user.click(tombolAi())

  expect(await screen.findByRole('alert')).toHaveTextContent('Tidak dapat terhubung ke server')
})

test('memuat: teks perkiraan waktu dan tombol Batal membatalkan permintaan tanpa galat', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(
      (init) =>
        new Promise((_, tolak) => {
          init.signal.addEventListener('abort', () => tolak(new DOMException('aborted', 'AbortError')))
        }),
    ),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Pantai Gigi Hiu')
  await user.click(tombolAi())

  expect(screen.getByText(/AI sedang menebak… perkiraan 5–15 detik/)).toBeInTheDocument()
  expect(tombolAi()).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Batal' }))
  expect(await screen.findByText('Permintaan saran dibatalkan.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByText(/AI sedang menebak/)).not.toBeInTheDocument()
  expect(tombolAi()).toBeEnabled()
})

test('saran AI tidak menyimpan apa pun: POST /item hanya terjadi saat Simpan ditekan', async () => {
  vi.stubGlobal(
    'fetch',
    mockApi(() => json({ kategori: 'Pantai', alasan: 'Pantai.', keyakinan: 0.9, yakin: true })),
  )
  const user = userEvent.setup()
  await bukaTambah()
  await user.type(screen.getByLabelText('Judul'), 'Pantai Gigi Hiu')
  await user.click(tombolAi())
  await screen.findByText('Dibuat AI')
  const postItem = fetch.mock.calls.filter(([url, init = {}]) => url.endsWith('/item') && init.method === 'POST')
  expect(postItem).toHaveLength(0)
})
