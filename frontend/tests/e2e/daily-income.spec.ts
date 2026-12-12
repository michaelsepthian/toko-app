import { test, expect, type Page } from '@playwright/test'
import { jakartaDay } from '../../lib/history-date'

async function incomeSummary(page: Page, version = 2) {
  let canceled = false
  const saves: unknown[] = []
  const snapshot = (isCanceled: boolean) => ({
    versi: version,
    bersih_kemarin: version === 3 ? '100000' : '0',
    tanggal: jakartaDay(),
    dihitung_pada: '2026-11-01T03:00:00Z',
    hash_sumber: (isCanceled ? 'b' : 'a').repeat(64),
    jumlah_selesai: isCanceled ? 4 : 5,
    jumlah_batal: isCanceled ? 1 : 0,
    total_selesai: isCanceled ? '400000' : '500000',
    total_batal: isCanceled ? '100000' : '0',
    total_sebelum_pembatalan: '500000',
    total_cash: isCanceled ? '400000' : '500000',
    total_non_cash: '0',
    biaya_toko: '0',
    total_bersih: isCanceled ? '400000' : '500000',
    total_pembelian: '0',
    pembelian_cash: '0',
    pembelian_belum_dirinci: '0',
    alokasi_sebelumnya: '0',
    selisih_belanja: '0',
    pembelian: [],
    metode: [],
  })
  const saved = {
    id: 1,
    tanggal: jakartaDay(),
    pengguna_id: 1,
    nama_pencatat: 'Pemilik',
    nama_toko: 'Toko',
    email_tujuan: null,
    kas_aktual: '500000',
    belanja_besok: '0',
    total_dana_seharusnya: '500000',
    total_dana_aktual: '500000',
    kas_seharusnya: '500000',
    selisih_kas: '0',
    sisa_kas: '500000',
    catatan: '',
    snapshot: snapshot(false),
    created_at: '2026-11-01T03:00:00Z',
  }
  const user = { id: 1, nama: 'Pemilik', username: 'pemilik', peran: 'PEMILIK' }
  const cors = {
    'access-control-allow-origin': 'http://127.0.0.1:3007',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  }
  await page.route('http://api.test/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors })
      return
    }
    let data: unknown = []
    if (path === '/auth/refresh') {
      await route.fulfill({
        status: 401,
        headers: cors,
        json: { error: { code: 'SESSION_INVALID', message: 'Sesi berakhir' } },
      })
      return
    }
    if (path === '/setup') data = { initialized: true, registration_open: false }
    if (path === '/auth/login')
      data = {
        user,
        access_token: 'test.jwt.signature',
        expires_at: new Date(Date.now() + 1800000).toISOString(),
        session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
      }
    if (path === '/me') data = user
    if (path === '/master-data')
      data = { version: '1', categories: [], units: [], payments: [], sources: [] }
    if (path === '/katalog/produk')
      data = { items: [], has_next: false, next_cursor: null, version: '1' }
    if (path === '/master-data/version') data = { version: '1' }
    if (path === '/ringkasan-harian/preview') data = snapshot(canceled)
    if (path === '/ringkasan-harian') {
      data = [saved]
      if (request.method() === 'POST') {
        const body = request.postDataJSON()
        saves.push(body)
        data = { ...saved, ...body }
      }
    }
    await route.fulfill({ headers: cors, json: { data } })
  })
  await page.goto('/')
  await page.getByLabel('Username', { exact: true }).fill('pemilik')
  await page.getByLabel('Password', { exact: true }).fill('password')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Riwayat', exact: true })
    .click()
  await page.getByRole('button', { name: 'Ringkasan Harian', exact: true }).click()
  const income = page
    .locator('div.rounded-2xl')
    .filter({ has: page.getByText('Pendapatan setelah pembatalan', { exact: true }) })
    .filter({ has: page.getByText(/transaksi berhasil · sudah dikurangi pembatalan/) })
  return {
    cancel: () => {
      canceled = true
    },
    income,
    saves,
  }
}

test('pembatalan mengurangi pendapatan sekali dan memperbarui ringkasan saat kembali ke halaman', async ({
  page,
}) => {
  const summary = await incomeSummary(page)
  await expect(summary.income).toContainText('500.000')
  summary.cancel()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(summary.income).toContainText('400.000')
  await expect(summary.income).not.toContainText('300.000')
  const funds = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Ringkasan dana harian', exact: true }) })
  await expect(funds.getByText('Penjualan sebelum pembatalan').locator('..')).toContainText(
    '500.000',
  )
  await expect(funds.getByText('− Transaksi dibatalkan').locator('..')).toContainText('100.000')
  await expect(funds.getByText('Total dana seharusnya').locator('..')).toContainText('400.000')
})

test('laporan lama tetap tersimpan tetapi Muat ulang menampilkan pendapatan terbaru', async ({
  page,
}) => {
  const summary = await incomeSummary(page)
  await expect(summary.income).toContainText('500.000')
  summary.cancel()
  await page.getByRole('button', { name: 'Muat ulang', exact: true }).click()
  await expect(summary.income).toContainText('400.000')
  await page.getByRole('button', { name: 'Lihat laporan', exact: true }).click()
  await expect(summary.income).toContainText('500.000')
  await expect(
    page.getByText('Transaksi telah berubah sejak laporan ini disimpan.', { exact: false }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Muat ulang', exact: true }).click()
  await expect(summary.income).toContainText('400.000')
  await expect(
    page.getByText('Data terbaru berdasarkan tanggal pendapatan (WIB)', { exact: true }),
  ).toBeVisible()
})

test('alokasi belanja besok mulai kosong dan boleh tidak diisi ketika menyimpan laporan', async ({
  page,
}) => {
  await incomeSummary(page)
  const actual = page.getByLabel('Total uang aktual yang dihitung pemilik', { exact: true })
  const budget = page.getByLabel('Uang belanja toko untuk besok (opsional)', { exact: true })
  await expect(actual).toHaveValue('')
  await expect(budget).toHaveValue('')
  await actual.fill('500000')
  const request = page.waitForRequest(
    (request) =>
      request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/ringkasan-harian',
  )
  await page.getByRole('button', { name: 'Simpan Ringkasan', exact: true }).click()
  expect((await request).postDataJSON().belanja_besok).toBe('0')
  await expect(page.getByText('Ringkasan harian tersimpan.', { exact: false })).toBeVisible()
})

test('ringkasan baru memakai bersih kemarin dan menyimpan tanpa potongan wajib', async ({
  page,
}) => {
  const { saves } = await incomeSummary(page, 3)
  const summary = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Ringkasan pendapatan harian', exact: true }),
  })
  const total = summary.getByText('Pendapatan bersih', { exact: true }).locator('..')
  await expect(total).toContainText('600.000')
  await expect(page.getByRole('heading', { name: 'Pembelian tercatat' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Pengeluaran uang tak terduga' })).toHaveCount(0)
  await expect(page.getByLabel('Email tujuan', { exact: false })).toHaveCount(0)
  const shopping = page.getByLabel('Uang belanja harian (opsional)')
  const debt = page.getByLabel('Potongan hutang (opsional)')
  await expect(shopping).toHaveValue('')
  await expect(debt).toHaveValue('')
  await shopping.fill('70000')
  await debt.fill('20000')
  await expect(total).toContainText('510.000')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await debt.press('Enter')
  await expect(debt).toBeEditable()
  expect(saves).toHaveLength(0)
  await shopping.clear()
  await debt.clear()
  await expect(total).toContainText('600.000')
  const request = page.waitForRequest(
    (request) =>
      request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/ringkasan-harian',
  )
  await page.getByRole('button', { name: 'Simpan Ringkasan', exact: true }).click()
  expect((await request).postDataJSON()).toMatchObject({
    versi_perhitungan: 3,
    belanja_harian: '0',
    potongan_hutang: '0',
  })
  await expect(page.getByText('Ringkasan harian tersimpan.', { exact: false })).toBeVisible()
  expect(saves).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Pratinjau email', exact: true })).toHaveCount(0)
  await expect(shopping).toHaveCount(0)
  await page.getByRole('button', { name: 'Buat versi terbaru', exact: true }).click()
  await expect(shopping).toBeEditable()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
