import { test, expect, type Page } from '@playwright/test'
import { jakartaDay } from '../../lib/history-date'
import { catalogFixture } from './catalog-fixture'

async function mockAPI(
  page: Page,
  role = 'PEMILIK',
  timeoutOnce = false,
  stock = '10',
  productCount = 1,
  openPage = true,
  missingPricesAndBarcode = false,
) {
  const calls: { path: string; body: Record<string, unknown> }[] = []
  const product = {
    id: 1,
    nama: 'Beras Ramos',
    sku: 'BR-001',
    barcode: missingPricesAndBarcode ? null : '0012345678901',
    harga_jual: missingPricesAndBarcode ? '0' : '10000',
    harga_jual_terisi: !missingPricesAndBarcode,
    stok_minimum: '2',
    kategori_id: 1,
    satuan_id: 1,
    aktif: true,
    is_favorit: false,
  }
  const methods = [
    {
      id: 1,
      nama: 'Cash',
      jenis: 'CASH',
      tarif_persen: '0',
      tarif_tetap: '0',
      penanggung_biaya: 'TOKO',
      aktif: true,
      untuk_penjualan: true,
      untuk_pembelian: true,
    },
    {
      id: 2,
      nama: 'QRIS',
      jenis: 'QRIS',
      tarif_persen: '0.7',
      tarif_tetap: '0',
      penanggung_biaya: 'PELANGGAN',
      aktif: true,
      untuk_penjualan: true,
      untuk_pembelian: false,
    },
    {
      id: 3,
      nama: 'Transfer Supplier',
      jenis: 'TRANSFER',
      tarif_persen: '0',
      tarif_tetap: '2500',
      penanggung_biaya: 'TOKO',
      aktif: true,
      untuk_penjualan: false,
      untuk_pembelian: true,
    },
  ]
  const products = Array.from({ length: productCount }, (_, index) => ({
    ...product,
    id: index + 1,
    ...(index
      ? {
          nama: `Produk Uji ${index + 1}`,
          sku: `TEST-${index + 1}`,
          barcode: String(1000000000000 + index),
        }
      : {}),
  }))
  let version = 1
  let dropped = false
  const stockByProduct = new Map<number, string>()
  const costByProduct = new Map<number, string | null>()
  const cors = {
    'access-control-allow-origin': 'http://127.0.0.1:3007',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  }
  const user = { id: 1, nama: 'Kasir Test', username: 'kasir', peran: role }
  const jwt = 'test.jwt.signature'
  await page.route('http://api.test/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors })
      return
    }
    if (path === '/auth/refresh') {
      await route.fulfill({
        status: 401,
        headers: cors,
        json: { error: { code: 'SESSION_INVALID', message: 'Sesi berakhir' } },
      })
      return
    }
    if (path === '/setup') {
      await route.fulfill({
        json: { data: { initialized: true, registration_open: false } },
        headers: cors,
      })
      return
    }
    if (path === '/auth/logout') {
      await route.fulfill({ headers: cors, json: { data: { logged_out: true } } })
      return
    }
    if (path === '/auth/login') {
      await route.fulfill({
        json: {
          data: {
            user,
            access_token: jwt,
            expires_at: new Date(Date.now() + 1800000).toISOString(),
            session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
          },
        },
        headers: cors,
      })
      return
    }
    if (request.headers().authorization !== `Bearer ${jwt}`) {
      await route.fulfill({
        status: 401,
        json: { error: { message: 'Missing token' } },
        headers: cors,
      })
      return
    }
    let result: unknown = []
    if (request.method() === 'POST') {
      const body = request.postDataJSON()
      calls.push({ path, body })
      if (path === '/penjualan' || path === '/pembelian') {
        if (timeoutOnce && !dropped) {
          dropped = true
          await route.abort('failed')
          return
        }
        const purchase = path === '/pembelian'
        result = {
          id: 1,
          nomor: purchase ? 'BELI-20261028-230000-1' : 'BILL-20261028-230000-1',
          tanggal: '2026-10-28T16:00:00Z',
          status: 'SELESAI',
          metode_pembayaran_id: body.metode_pembayaran_id,
          subtotal_barang: purchase ? '7000' : '10000',
          diskon_transaksi: '0',
          total_belanja: purchase ? '7000' : '10000',
          biaya_pembayaran: '0',
          total_tagihan: '10000',
          total_pembayaran: '7000',
          jumlah_dibayar: body.jumlah_dibayar || '0',
          kembalian: '10000',
          detail: [
            {
              id: 1,
              produk_id: 1,
              nama_produk: product.nama,
              jumlah: '1',
              harga_jual: '10000',
              harga_beli: '7000',
              diskon: '0',
              subtotal: purchase ? '7000' : '10000',
            },
          ],
        }
      } else {
        result = { id: 9, ...body }
        if (path === '/produk/cepat') {
          const id = products.length + 1
          result = { ...product, ...body, id, harga_jual: '0', harga_jual_terisi: false }
          products.push(result as typeof product)
          stockByProduct.set(id, body.stok_awal)
          costByProduct.set(id, body.harga_beli_acuan)
          version++
        } else if (path === '/produk') {
          products.push(result as typeof product)
          version++
        }
      }
    } else if (request.method() === 'PUT' && path.endsWith('/favorit')) {
      const product = products.find((product) => product.id === Number(path.split('/')[2]))!
      product.is_favorit = request.postDataJSON().is_favorit
      version++
      result = product
    } else if (request.method() === 'PUT' && path.endsWith('/harga')) {
      const product = products.find((product) => product.id === Number(path.split('/')[2]))!
      const body = request.postDataJSON()
      calls.push({ path, body })
      if ('harga_beli_acuan' in body) costByProduct.set(product.id, body.harga_beli_acuan)
      if ('harga_jual' in body) {
        product.harga_jual = body.harga_jual ?? '0'
        product.harga_jual_terisi = body.harga_jual !== null
      }
      version++
      result = product
    } else if (request.method() === 'PUT' && /^\/produk\/\d+$/.test(path)) {
      const product = products.find((product) => product.id === Number(path.split('/')[2]))!
      const body = request.postDataJSON()
      calls.push({ path, body })
      const { harga_beli_acuan, ...fields } = body
      if ('harga_beli_acuan' in body) costByProduct.set(product.id, harga_beli_acuan)
      Object.assign(product, fields)
      version++
      result = product
    } else {
      if (path === '/master-data')
        result = {
          version: String(version),
          categories: [{ id: 1, nama: 'Sembako' }],
          units: [{ id: 1, nama: 'pcs' }],
          payments: methods,
          sources:
            role === 'PEMILIK'
              ? [{ id: 1, nama: 'Grosir Makmur', jenis: 'TOKO', aktif: true }]
              : [],
        }
      if (path === '/katalog/produk')
        result = catalogFixture(products, url.searchParams, String(version))
      if (/^\/produk\/\d+$/.test(path))
        result = products.find((product) => product.id === Number(path.split('/')[2]))
      if (path === '/master-data/version') result = { version: String(version) }
      if (path === '/stok/ringkasan')
        result = products.map((product) => ({ id: product.id, stok: stock, stok_minimum: '2' }))
      if (path === '/stok/produk')
        result = url.searchParams
          .getAll('produk_id')
          .map(Number)
          .map((id) => ({
            id,
            stok: stockByProduct.get(id) ?? stock,
            ...(role === 'PEMILIK'
              ? {
                  harga_beli_acuan: costByProduct.get(id) ?? null,
                  harga_beli_terakhir:
                    missingPricesAndBarcode || stockByProduct.has(id) ? null : '8000',
                }
              : {}),
          }))
      if (path === '/me') result = { id: 1, nama: 'Kasir Test', peran: role }
      if (path === '/produk')
        result =
          url.searchParams.has('barcode') && url.searchParams.get('barcode') !== product.barcode
            ? []
            : [product]
      if (path === '/kategori') result = [{ id: 1, nama: 'Sembako' }]
      if (path === '/satuan') result = [{ id: 1, nama: 'pcs' }]
      if (path === '/stok') result = [{ id: 1, stok: stock, stok_minimum: '2' }]
      if (path === '/metode-pembayaran') result = methods
      if (path === '/sumber-pembelian')
        result = [{ id: 1, nama: 'Grosir Makmur', jenis: 'TOKO', aktif: true }]
    }
    await route.fulfill({
      status: request.method() === 'POST' ? 201 : 200,
      json: { data: result },
      headers: cors,
    })
  })
  if (!openPage) return calls
  await page.goto('/')
  await page.getByLabel('Username', { exact: true }).fill('kasir')
  await page.getByLabel('Password', { exact: true }).fill('password')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
  if (!missingPricesAndBarcode) {
    await expect(
      page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }),
    ).toBeVisible()
  }
  return calls
}

test('scan exact, cash checkout, dan payload API', async ({ page }) => {
  const calls = await mockAPI(page)
  const scan = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
  await scan.fill('9999999999999')
  await scan.press('Enter')
  await expect(page.getByRole('alert').filter({ hasText: 'Barcode' })).toContainText(
    'tidak ditemukan',
  )
  await scan.fill('0012345678901')
  await scan.press('Enter')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await expect(
    page
      .getByRole('group', { name: 'Metode pembayaran' })
      .getByRole('button', { name: 'Transfer Supplier' }),
  ).toHaveCount(0)
  await expect(page.getByLabel('Print struk setelah pembayaran')).toHaveCount(0)
  await page.getByRole('button', { name: /Bayar.*F8/ }).click()
  await page.getByRole('dialog').getByLabel('Print struk setelah pembayaran').uncheck()
  await page.getByLabel('Uang diterima').fill('20000')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran' }).click()
  await expect(page.getByRole('dialog')).toContainText('BILL-20261028-230000-1')
  const sale = calls.find((call) => call.path === '/penjualan')!
  expect(sale.body.items).toEqual([{ produk_id: 1, jumlah: '1', diskon: '0' }])
  expect(sale.body.jumlah_dibayar).toBe('20000')
  expect(sale.body).not.toHaveProperty('subtotal_barang')
  expect(sale.body.idempotency_key).toMatch(/^[a-f0-9-]{36}$/)
  await page.screenshot({ path: 'test-results/kasir-payment.png', fullPage: true })
})

test('klik nama pada daftar belanja kasir memilih baris dan menyeleksi jumlah', async ({
  page,
}) => {
  await mockAPI(page)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  const line = page.locator('.sale-cart-line').filter({ hasText: 'Beras Ramos' })
  await line.getByRole('heading', { name: 'Beras Ramos', exact: true }).click()
  const quantity = line.getByLabel('Jumlah Beras Ramos', { exact: true })
  await expect(quantity).toBeFocused()
  await expect(line).toHaveAttribute('data-active', 'true')
  expect(
    await quantity.evaluate((input) => [
      (input as HTMLInputElement).selectionStart,
      (input as HTMLInputElement).selectionEnd,
    ]),
  ).toEqual([0, 1])
  await line.getByRole('button', { name: 'Tambah Beras Ramos', exact: true }).click()
  await expect(quantity).toHaveValue('2')
})

test('pembelian mencatat sumber, harga beli dan metode yang sesuai', async ({ page }) => {
  const calls = await mockAPI(page)
  await page.locator('.pos-more > summary').click()
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Pembelian', exact: true })
    .click()
  const scan = page.getByRole('textbox', { name: 'Cari atau scan produk pembelian' })
  await scan.fill('0012345678901')
  await scan.press('Enter')
  await page.getByLabel('Harga beli Beras Ramos').fill('7000')
  await page.getByRole('button', { name: 'Tempat beli / sales', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cari tempat beli / sales' }).fill('makmur')
  await page.keyboard.press('Enter')
  await page.getByLabel('Nomor nota (opsional)').fill('NOTA-01')
  await page.getByRole('button', { name: 'Metode pembayaran', exact: true }).click()
  await expect(page.getByRole('listbox', { name: 'Metode pembayaran' })).not.toContainText('QRIS')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Simpan Pembelian · F8/ }).click()
  await page.getByRole('button', { name: 'Konfirmasi & Simpan' }).click()
  await expect(page.getByRole('dialog')).toContainText('BELI-20261028-230000-1')
  const buy = calls.find((call) => call.path === '/pembelian')!
  expect(buy.body.items).toEqual([{ produk_id: 1, jumlah: '1', diskon: '0', harga_beli: '7000' }])
  expect(buy.body.sumber_pembelian_id).toBe(1)
  expect(buy.body.nomor_nota).toBe('NOTA-01')
})

test('kasir tidak memiliki menu pemilik', async ({ page }) => {
  await mockAPI(page, 'KASIR')
  const nav = page.getByRole('navigation', { name: 'Menu utama' })
  await expect(nav.getByRole('button', { name: 'Pembelian', exact: true })).toHaveCount(0)
  await expect(nav.getByRole('button', { name: 'Data Master' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Buka Laci/ })).toBeVisible()
})

test('ukuran teks Perangkat berlaku di seluruh tampilan dan tersimpan di browser', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAPI(page, 'KASIR')
  const nav = page.getByRole('navigation', { name: 'Menu utama' })
  const openDevices = async () => {
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Perangkat', exact: true }).click()
  }
  const fitViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

  await openDevices()
  const scale = page.getByRole('combobox', { name: 'Ukuran teks' })
  const title = page.getByRole('heading', { name: 'Tampilan', exact: true })
  await expect(scale).toHaveValue('1')
  await expect(title).toHaveCSS('font-size', '20px')
  await expect(page.getByRole('button', { name: 'Edit perangkat', exact: true })).toHaveCount(0)
  for (const factor of [1.5, 2, 2.5]) {
    await scale.selectOption(String(factor))
    await expect(title).toHaveCSS('font-size', `${20 * factor}px`)
    expect(await fitViewport()).toBe(true)
  }
  await nav.getByRole('button', { name: 'Produk', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Produk', exact: true })).toHaveCSS(
    'font-size',
    '60px',
  )
  await expect(page.getByRole('table', { name: 'Tabel daftar produk' })).toBeVisible()
  expect(await fitViewport()).toBe(true)
  await page.setViewportSize({ width: 320, height: 720 })
  await nav.getByRole('button', { name: 'Penjualan', exact: true }).click()
  const scan = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
  await scan.fill('0012345678901')
  await scan.press('Enter')
  await page.getByRole('tab', { name: /Keranjang/ }).click()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  expect(await fitViewport()).toBe(true)
  await page.getByRole('button', { name: 'Bayar', exact: true }).click()
  const payment = page.getByRole('dialog', { name: 'Pembayaran', exact: true })
  await expect(payment).toBeVisible()
  await expect(payment.getByRole('heading', { name: 'Konfirmasi Pembayaran' })).toHaveCSS(
    'font-size',
    '57.5px',
  )
  expect(
    await payment
      .locator('.responsive-panel-body')
      .evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
  ).toBe(true)
  const cash = payment.getByLabel('Uang diterima')
  await cash.fill('20000')
  await expect(cash).toHaveValue('20.000')
  const receipt = payment.getByLabel('Print struk setelah pembayaran')
  await expect(receipt).toHaveCSS('appearance', 'none')
  await receipt.check()
  await receipt.uncheck()
  await expect(receipt).not.toBeChecked()
  await page.reload()
  await openDevices()
  await expect(scale).toHaveValue('2.5')
  await scale.selectOption('1')
  await expect(title).toHaveCSS('font-size', '20px')
})

test('skala 1,5× menjaga isian dan label pembayaran pembelian tetap muat', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.addInitScript(() => localStorage.setItem('toko:font-scale', '1.5'))
  await mockAPI(page)
  await page.getByLabel('Menu lainnya', { exact: true }).click()
  await page.getByRole('button', { name: 'Pembelian', exact: true }).click()
  const scan = page.getByLabel('Cari atau scan produk pembelian', { exact: true })
  await scan.fill('0012345678901')
  await scan.press('Enter')
  await page.getByRole('tab', { name: /Keranjang/ }).click()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  const price = page.getByLabel('Harga beli Beras Ramos', { exact: true })
  await price.fill('12345678')
  await expect(price).toHaveValue('12.345.678')
  const method = page.getByRole('button', { name: 'Metode pembayaran', exact: true })
  await method.click()
  await page.getByRole('option', { name: 'Transfer Supplier' }).click()
  const label = method.getByText('Transfer Supplier', { exact: true })
  await expect(label).toHaveCSS('white-space', 'normal')
  expect(await method.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(
    true,
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('retry setelah koneksi putus memakai body dan key yang sama', async ({ page }) => {
  const calls = await mockAPI(page, 'PEMILIK', true)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await expect(page.getByLabel('Print struk setelah pembayaran')).toHaveCount(0)
  await page.getByRole('button', { name: /Bayar.*F8/ }).click()
  await page.getByRole('dialog').getByLabel('Print struk setelah pembayaran').uncheck()
  await page.getByLabel('Uang diterima').fill('20000')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Tanggal operasional (WIB)', { exact: true })).toBeDisabled()
  await page.reload()
  await page.getByRole('button', { name: /Coba lagi/ }).click()
  await expect(page.getByRole('dialog')).toContainText('BILL-20261028-230000-1')
  const sales = calls.filter((call) => call.path === '/penjualan')
  expect(sales).toHaveLength(2)
  expect(sales[0].body).toEqual(sales[1].body)
})

test('pencarian dan pembayaran dapat diselesaikan dengan keyboard', async ({ page }) => {
  const calls = await mockAPI(page)
  await page.locator('#cart-heading').click()
  await page.keyboard.type('beras')
  const search = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
  await expect(search).toHaveValue('beras')
  await expect(search).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await page.keyboard.press('F3')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toBeFocused()
  await page.getByLabel('Jumlah Beras Ramos').fill('2')
  await page.keyboard.press('Enter')
  await expect(search).toBeFocused()
  await page.keyboard.press('F8')
  await expect(page.getByLabel('Uang diterima')).toBeFocused()
  await page.keyboard.type('100000')
  await expect(page.getByLabel('Uang diterima')).toHaveValue('100.000')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
  await expect(page.getByRole('button', { name: /Selesai.*Enter/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(search).toBeFocused()
  expect(calls.find((call) => call.path === '/penjualan')?.body.items).toEqual([
    { produk_id: 1, jumlah: '2', diskon: '0' },
  ])
})

test('penjualan menyembunyikan stok dan tetap dapat dibayar; F9 kosongkan keranjang', async ({
  page,
}) => {
  const calls = await mockAPI(page, 'PEMILIK', false, '0')
  const card = page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true })
  await expect(card).toBeEnabled()
  await expect(card).toHaveAttribute('data-highlighted', 'true')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await expect(page.locator('.sale-cart')).not.toContainText('Stok')
  await expect(card).not.toContainText('Stok')
  await page.keyboard.press('F9')
  const clear = page.getByRole('dialog', { name: 'Kosongkan daftar belanja Transaksi 1?' })
  await expect(clear.getByRole('button', { name: 'Batal' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await page.keyboard.press('F9')
  await clear.getByRole('button', { name: 'Kosongkan daftar', exact: true }).click()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveCount(0)
  await expect(page.getByLabel('Cari atau scan produk penjualan')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('F8')
  await expect(page.getByRole('dialog')).not.toContainText('Stok')
  await page.keyboard.type('20000')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
  expect(calls.filter((call) => call.path === '/penjualan')).toHaveLength(1)
})

test('dropdown produk mencari pilihan dengan keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 })
  await mockAPI(page)
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  await page.getByRole('button', { name: 'Tambah Produk', exact: true }).click()
  await page.getByRole('button', { name: 'Kategori', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const popup = dialog.locator('.search-select-popup:popover-open')
  await expect(popup).toBeInViewport({ ratio: 1 })
  const search = page.getByRole('combobox', { name: 'Cari kategori' })
  await expect(search).toBeFocused()
  await search.fill('semb')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Kategori', exact: true })).toContainText('Sembako')
  await page.getByRole('button', { name: 'Satuan', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cari satuan' }).fill('tidak ada')
  await expect(page.getByText('Tidak ada pilihan yang cocok.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Satuan', exact: true })).toBeFocused()
  await expect(dialog).toBeVisible()
  await expect(popup).toHaveCount(0)
})

test('F10 memakai jalur buka laci dan menampilkan hasilnya', async ({ page }) => {
  await mockAPI(page, 'KASIR')
  // Mode browser default belum mengaktifkan QZ Tray. Pesannya membuktikan handler shortcut dipanggil tanpa akses perangkat.
  await page.keyboard.press('F10')
  await expect(page.locator('.pos-toast')).toContainText('QZ Tray')
  await expect(page.locator('.pos-error-banner')).toHaveCount(0)
})

for (const width of [390, 1440]) {
  test(`perangkat laci belum sesuai menampilkan toast 5 detik tanpa mengganggu penjualan ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockAPI(page, 'KASIR')
    await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
    await page.clock.install({ time: new Date('2026-11-10T03:00:00Z') })
    await page.clock.pauseAt(new Date('2026-11-10T03:00:01Z'))
    await page.getByRole('button', { name: 'Buka Laci', exact: true }).click()
    const notice = page.locator('.pos-toast')
    await expect(notice).toContainText('Buka laci belum berhasil:')
    await expect(notice).toContainText('QZ Tray')
    await expect(page.locator('.pos-error-banner')).toHaveCount(0)
    await page.clock.runFor(4999)
    await expect(notice).toBeVisible()
    await page.clock.runFor(1)
    await expect(notice).toHaveCount(0)
    await expect(page.getByLabel('Jumlah Beras Ramos', { exact: true })).toHaveValue('1')
    await page.keyboard.press('F10')
    await expect(notice).toContainText('QZ Tray')
    await notice.getByRole('button', { name: 'Tutup pemberitahuan', exact: true }).click()
    await expect(notice).toHaveCount(0)
    await expect(page.locator('.pos-error-banner')).toHaveCount(0)
  })
}

test('lebar panel dapat diubah horizontal dan tombol bayar tetap selebar panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockAPI(page)
  const divider = page.getByRole('separator', { name: 'Atur lebar daftar belanja' })
  const cart = page.locator('.sale-cart')
  const before = (await cart.boundingBox())!
  const handle = (await divider.boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + 110, handle.y + handle.height / 2)
  await page.mouse.up()
  const after = (await cart.boundingBox())!
  expect(after.width).toBeGreaterThan(before.width + 60)
  expect(after.height).toBeCloseTo(before.height, 0)
  await divider.focus()
  const value = Number(await divider.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowLeft')
  expect(Number(await divider.getAttribute('aria-valuenow'))).toBeLessThan(value)
  const pay = (await page.locator('.sale-pay').boundingBox())!
  const methods = (await page.locator('.sale-methods').boundingBox())!
  expect(pay.width).toBeCloseTo(methods.width, 0)
  expect(pay.y).toBeGreaterThan(methods.y)
  await divider.dblclick()
  await expect(divider).toHaveAttribute('aria-valuenow', '45')
})

test('geser tinggi total belanja untuk memperbesar dan memperkecil nominal', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockAPI(page)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  const separator = page.getByRole('separator', { name: 'Atur tinggi total belanja' })
  const label = page.getByText('Total Belanja', { exact: true })
  const total = page.locator('#sale-total-amount')
  const fontSize = () => total.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
  const expectAlignment = async () => {
    const labelBox = (await label.boundingBox())!
    const totalBox = (await total.boundingBox())!
    expect(labelBox.x + labelBox.width).toBeLessThan(totalBox.x)
    expect(labelBox.y + labelBox.height / 2).toBeCloseTo(totalBox.y + totalBox.height / 2, 0)
  }
  const drag = async (distance: number) => {
    const handle = (await separator.boundingBox())!
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + distance, { steps: 4 })
    await page.mouse.up()
  }

  const initialFontSize = await fontSize()
  expect(initialFontSize).toBeGreaterThanOrEqual(48)
  const initialHeight = (await total.boundingBox())!.height
  await expectAlignment()
  await drag(-72)
  await expect.poll(fontSize).toBeGreaterThan(initialFontSize * 1.25)
  expect((await total.boundingBox())!.height).toBeGreaterThan(initialHeight)
  await drag(120)
  await expect.poll(fontSize).toBeLessThan(initialFontSize)
  await separator.press('ArrowUp')
  await expect(separator).toHaveAttribute('aria-valuenow', '44')
  await separator.dblclick()
  await expect(separator).toHaveAttribute('aria-valuenow', '72')

  await page.getByLabel('Jumlah Beras Ramos').fill('9999')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('tab', { name: /Keranjang/ }).click()
  await separator.press('End')
  await expectAlignment()
  expect(await total.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await expect(total).toContainText('99.990.000')
})

test('ukuran panel penjualan tersimpan setelah refresh dan login per akun', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('toko:sale-panel-width', '50'))
  await mockAPI(page)
  const otherUser = { id: 2, nama: 'Kasir Lain', username: 'kasir-lain', peran: 'KASIR' }
  const cors = {
    'access-control-allow-origin': 'http://127.0.0.1:3007',
    'access-control-allow-credentials': 'true',
  }
  let otherUserSignedIn = false
  await page.route('http://api.test/api/v1/auth/login', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    otherUserSignedIn = route.request().postDataJSON().username === otherUser.username
    if (!otherUserSignedIn) {
      await route.fallback()
      return
    }
    await route.fulfill({
      headers: cors,
      json: {
        data: {
          user: otherUser,
          access_token: 'test.jwt.signature',
          expires_at: new Date(Date.now() + 1800000).toISOString(),
          session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
        },
      },
    })
  })
  await page.route('http://api.test/api/v1/me', async (route) => {
    if (otherUserSignedIn && route.request().method() === 'GET') {
      await route.fulfill({ headers: cors, json: { data: otherUser } })
    } else {
      await route.fallback()
    }
  })
  const width = page.getByRole('separator', { name: 'Atur lebar daftar belanja' })
  const height = page.getByRole('separator', { name: 'Atur tinggi total belanja' })
  const logout = async () => {
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await page.getByRole('button', { name: 'Keluar', exact: true }).click()
    await expect(page.getByLabel('Username', { exact: true })).toBeVisible()
  }
  const login = async (username: string) => {
    await page.getByLabel('Username', { exact: true }).fill(username)
    await page.getByLabel('Password', { exact: true }).fill('password')
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  }

  await expect(width).toHaveAttribute('aria-valuenow', '50')
  await width.press('ArrowRight')
  await height.press('End')
  await expect(height).toHaveAttribute('aria-valuenow', '234')
  await page.setViewportSize({ width: 1440, height: 480 })
  await page.reload()
  await expect(width).toHaveAttribute('aria-valuenow', '52')
  await expect(height).toHaveAttribute('aria-valuenow', '124')
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(height).toHaveAttribute('aria-valuenow', '234')

  await logout()
  await login('kasir-lain')
  await expect(width).toHaveAttribute('aria-valuenow', '50')
  await expect(height).toHaveAttribute('aria-valuenow', '72')
  await width.press('ArrowLeft')
  await height.press('ArrowDown')
  await page.reload()
  await expect(width).toHaveAttribute('aria-valuenow', '48')
  await expect(height).toHaveAttribute('aria-valuenow', '60')

  await logout()
  await login('kasir')
  await expect(width).toHaveAttribute('aria-valuenow', '52')
  await expect(height).toHaveAttribute('aria-valuenow', '234')
})

test('transaksi berikutnya kembali menggunakan metode tunai', async ({ page }) => {
  await mockAPI(page)
  const methods = page.getByRole('group', { name: 'Metode pembayaran' })
  await expect(methods.getByRole('button', { name: 'Tunai' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await page.keyboard.press('F5')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran', exact: true }).click()
  await page.getByRole('button', { name: /Selesai.*Enter/ }).click()
  await expect(methods.getByRole('button', { name: 'Tunai' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Enter menutup popup berhasil walau fokus terlepas dan tidak menambah barang saat ditahan', async ({
  page,
}) => {
  await mockAPI(page)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await page.keyboard.press('F8')
  await page.getByLabel('Uang diterima').fill('20000')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
  await page
    .getByRole('button', { name: /Selesai.*Enter/ })
    .evaluate((button) => (button as HTMLElement).blur())
  await page.keyboard.down('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Cari atau scan produk penjualan')).toBeFocused()
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveCount(0)
})

test('master sekali tanpa paging, tidak dimuat ulang setelah penjualan; stok hanya di pembelian', async ({
  page,
}) => {
  const reads: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().startsWith('http://api.test'))
      reads.push(new URL(request.url()).pathname)
  })
  await mockAPI(page)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await page.keyboard.press('F8')
  await page.getByLabel('Uang diterima').fill('20000')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
  await page.keyboard.press('Enter')
  expect(reads.filter((path) => path === '/api/v1/master-data')).toHaveLength(1)
  expect(
    reads.filter((path) =>
      /^\/api\/v1\/(produk|kategori|satuan|metode-pembayaran|sumber-pembelian|stok)$/.test(path),
    ),
  ).toHaveLength(0)
  expect(reads.filter((path) => path === '/api/v1/stok/ringkasan')).toHaveLength(0)
  await page.locator('.pos-more > summary').click()
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Pembelian', exact: true })
    .click()
  await expect(page.getByRole('heading', { name: 'Stok Produk', exact: true })).toBeVisible()
  await expect.poll(() => reads.filter((path) => path === '/api/v1/stok/ringkasan').length).toBe(1)
})

test('riwayat penjualan dimulai hari ini dan dapat difilter tanggal tertentu', async ({ page }) => {
  const queries: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (request.method() === 'GET' && url.pathname === '/api/v1/penjualan') queries.push(url)
  })
  await mockAPI(page)
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Riwayat', exact: true })
    .click()
  const date = page.getByLabel('Tanggal penjualan (WIB)', { exact: true })
  await expect(date).toHaveValue(jakartaDay())
  await expect(date).toBeEnabled()
  await expect.poll(() => queries.at(-1)?.searchParams.get('tanggal')).toBe(jakartaDay())
  await date.fill('2026-10-01')
  await expect.poll(() => queries.at(-1)?.searchParams.get('tanggal')).toBe('2026-10-01')
  expect(queries.at(-1)?.searchParams.get('offset')).toBe('0')
  await expect(page.getByText('Tidak ada penjualan pada tanggal ini.')).toBeVisible()
  await page.getByRole('button', { name: 'Hari ini', exact: true }).click()
  await expect(date).toHaveValue(jakartaDay())
  await expect.poll(() => queries.at(-1)?.searchParams.get('tanggal')).toBe(jakartaDay())
})

test('tanggal pendapatan tersimpan per tab dan dikirim tanpa mengubah tanggal riwayat', async ({
  page,
}) => {
  const calls = await mockAPI(page)
  const date = page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByLabel('Tanggal operasional (WIB)', { exact: true })
  await expect(date).toHaveValue(jakartaDay())
  await date.fill('2026-10-01')
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await page.getByRole('button', { name: 'Tambah transaksi', exact: true }).click()
  await expect(date).toHaveValue(jakartaDay())
  await date.fill('2026-10-02')
  await page.getByRole('tab', { name: /Transaksi 1/ }).click()
  await expect(date).toHaveValue('2026-10-01')
  await page.reload()
  await expect(date).toHaveValue('2026-10-01')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await page.getByRole('button', { name: /Bayar.*F8/ }).click()
  await expect(date).toBeDisabled()
  await expect(page.getByRole('dialog')).toContainText('1 Oktober 2026')
  await page.getByLabel('Uang diterima').fill('20000')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
  expect(calls.find((call) => call.path === '/penjualan')?.body.tanggal_pendapatan).toBe(
    '2026-10-01',
  )
  await page.getByRole('button', { name: /Selesai.*Enter/ }).click()
  await expect(date).toHaveValue('2026-10-01')
  await page.reload()
  await expect(date).toHaveValue('2026-10-01')
  await page.getByRole('tab', { name: /Transaksi 2/ }).click()
  await expect(date).toHaveValue('2026-10-02')
})

test('nominal form baru kosong dan diskon serta tarif kosong dikirim sebagai nol', async ({
  page,
}) => {
  const calls = await mockAPI(page)
  const nav = page.getByRole('navigation', { name: 'Menu utama' })
  await nav.getByRole('button', { name: 'Produk', exact: true }).click()
  await page.getByRole('button', { name: 'Tambah Produk', exact: true }).click()
  const price = page.getByLabel('Harga beli (opsional)', { exact: true })
  await expect(price).toHaveValue('')
  await price.pressSequentially('0015000')
  await expect(price).toHaveValue('15.000')
  await price.fill('0,50')
  await expect(price).toHaveValue('0,50')
  await page.getByRole('button', { name: 'Tutup form produk', exact: true }).click()
  await page.getByRole('button', { name: 'Buang isian' }).click()
  await page.locator('.pos-more > summary').click()
  await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
  await page.getByRole('button', { name: /Sembako.*BR-001.*Beras Ramos/ }).click()
  await expect(page.getByLabel('Harga beli Beras Ramos', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Diskon Beras Ramos', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Diskon transaksi', { exact: true })).toHaveValue('')
  await page.getByLabel('Harga beli Beras Ramos', { exact: true }).fill('7000')
  await page.getByRole('button', { name: /Simpan Pembelian · F8/ }).click()
  await page.getByRole('button', { name: 'Konfirmasi & Simpan', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Transaksi tersimpan')
  expect(calls.find((call) => call.path === '/pembelian')?.body.diskon_transaksi).toBe('0')
  expect(calls.find((call) => call.path === '/pembelian')?.body.items).toEqual([
    { produk_id: 1, jumlah: '1', diskon: '0', harga_beli: '7000' },
  ])
  await page.getByRole('dialog').getByRole('button', { name: 'Selesai', exact: true }).click()
  await expect(page.getByLabel('Diskon transaksi', { exact: true })).toHaveValue('')
  await page.locator('.pos-more > summary').click()
  await nav.getByRole('button', { name: 'Data Master', exact: true }).click()
  await page.getByRole('button', { name: 'Metode Pembayaran', exact: true }).click()
  await page.getByRole('button', { name: 'Tambah Metode Pembayaran', exact: true }).click()
  await expect(page.getByLabel('Tarif persen', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Tarif tetap (Rp)', { exact: true })).toHaveValue('')
  await page.getByLabel('Nama metode', { exact: true }).fill('Metode tanpa biaya')
  await page.getByRole('button', { name: 'Simpan Metode', exact: true }).click()
  await expect.poll(() => calls.filter((call) => call.path === '/metode-pembayaran').length).toBe(1)
  const method = calls.find((call) => call.path === '/metode-pembayaran')!
  expect(method.body.tarif_tetap).toBe('0')
  expect(method.body.tarif_persen).toBe('0')
})

for (const width of [320, 390, 768, 1440]) {
  test(`penjualan, produk dan detail riwayat responsif ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockAPI(page)
    const drawer = page.getByRole('button', { name: 'Buka Laci', exact: true })
    const menu = page.getByLabel('Menu lainnya', { exact: true })
    const drawerBounds = await drawer.boundingBox()
    const menuBounds = await menu.boundingBox()
    expect(Math.abs(drawerBounds!.y - menuBounds!.y)).toBeLessThanOrEqual(1)
    expect(menuBounds!.x).toBeGreaterThan(drawerBounds!.x)
    await menu.click()
    await expect(page.getByRole('button', { name: 'Perangkat', exact: true })).toBeVisible()
    expect(
      await page.locator('.pos-more-menu').evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        return bounds.left >= 0 && bounds.right <= innerWidth
      }),
    ).toBe(true)
    await menu.click()
    const noOverflow = async () => {
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.right > innerWidth
          })
          .map((el) => ({ class: el.className, right: el.getBoundingClientRect().right }))
          .slice(0, 10),
      )
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        JSON.stringify(overflow),
      ).toBe(true)
    }
    await noOverflow()
    await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
    await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
    if (width < 1024) {
      const tabs = page.getByRole('tablist', { name: 'Bagian penjualan' })
      await expect(page.locator('.sale-cart')).toBeHidden()
      await tabs.getByRole('tab', { name: /Keranjang 1/ }).click()
      await expect(page.locator('.sale-catalog')).toBeHidden()
      await expect(page.locator('.sale-cart')).toBeVisible()
      await tabs.getByRole('tab', { name: 'Produk', exact: true }).click()
      await expect(page.locator('.sale-catalog')).toBeVisible()
      await tabs.getByRole('tab', { name: /Keranjang/ }).click()
      await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
    } else {
      await expect(page.locator('.sale-cart')).toBeVisible()
      await expect(page.locator('.sale-catalog')).toBeVisible()
      await expect(page.getByRole('tablist', { name: 'Bagian penjualan' })).toBeHidden()
    }
    await noOverflow()
    await page.screenshot({ path: `test-results/mobile-sales-${width}.png`, fullPage: true })
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Produk', exact: true })
      .click()
    await expect(page.getByRole('heading', { name: 'Daftar Produk', exact: true })).toBeVisible()
    await expect(page.getByLabel('Nama produk', { exact: true })).not.toBeVisible()
    await page.getByRole('button', { name: 'Tambah Produk', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Tambah Produk', exact: true })).toBeVisible()
    await expect(page.getByLabel('Nama produk', { exact: true })).toBeFocused()
    await page.getByRole('button', { name: 'Tutup form produk', exact: true }).click()
    const productRow = page.getByRole('button', { name: 'Edit produk Beras Ramos', exact: true })
    await productRow.click()
    await expect(page.getByRole('dialog', { name: 'Edit Produk', exact: true })).toBeVisible()
    await expect(page.getByLabel('Nama produk', { exact: true })).toHaveValue('Beras Ramos')
    await expect(productRow.locator('svg')).toHaveCount(1)
    await noOverflow()
    await page.screenshot({ path: `test-results/product-editor-${width}.png` })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(productRow).toBeFocused()
    await noOverflow()
    await page.screenshot({ path: `test-results/mobile-products-${width}.png`, fullPage: true })
    const transaction = {
      nama_kasir: 'Siti Kasir',
      id: 44,
      nomor: 'BILL-20261102-000044',
      tanggal: '2026-11-02T03:00:00Z',
      tanggal_pendapatan: '2026-11-01',
      status: 'SELESAI',
      metode_pembayaran_id: 1,
      total_tagihan: '10000',
      diskon_transaksi: '0',
      biaya_pembayaran: '0',
      jumlah_dibayar: '20000',
      kembalian: '10000',
      detail: [
        {
          id: 1,
          nama_produk: 'Beras Ramos',
          jumlah: '1',
          harga_jual: '10000',
          diskon: '0',
          subtotal: '10000',
        },
      ],
    }
    await page.route('http://api.test/api/v1/penjualan**', (route) =>
      route.fulfill({
        json: {
          data: new URL(route.request().url()).pathname.endsWith('/44')
            ? transaction
            : [transaction],
        },
        headers: {
          'Access-Control-Allow-Origin': 'http://127.0.0.1:3007',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': 'Authorization,Content-Type',
        },
      }),
    )
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Riwayat', exact: true })
      .click()
    const row = page.getByRole('button', { name: `Detail ${transaction.nomor}`, exact: true })
    await expect(row).toBeVisible()
    await noOverflow()
    await page.screenshot({ path: `test-results/mobile-history-${width}.png`, fullPage: true })
    await row.focus()
    await page.keyboard.press('Enter')
    const detail = page.getByRole('dialog')
    await expect(detail).toContainText('Beras Ramos')
    await expect(detail).toContainText('Kasir: Siti Kasir')
    await expect(detail).not.toContainText('Tanggal pendapatan')
    await expect(detail).not.toContainText('Waktu pencatatan')
    await page.screenshot({ path: `test-results/mobile-detail-${width}.png` })
    await page.keyboard.press('Escape')
    await expect(detail).not.toBeVisible()
    await expect(row).toBeFocused()
  })
}

for (const width of [320, 1440]) {
  test(`seluruh area tanggal operasional membuka kalender ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.addInitScript(() => {
      Object.defineProperty(HTMLInputElement.prototype, 'showPicker', {
        configurable: true,
        value() {
          this.dataset.pickerOpens = String(Number(this.dataset.pickerOpens ?? 0) + 1)
        },
      })
    })
    await mockAPI(page)
    const date = page.getByLabel('Tanggal operasional (WIB)', { exact: true })
    const control = page.locator('.pos-operating-date')
    const bounds = await control.boundingBox()
    expect(bounds).not.toBeNull()
    const positions = [
      { x: 5, y: 5 },
      { x: bounds!.width / 2, y: bounds!.height / 2 },
      { x: bounds!.width - 5, y: bounds!.height - 5 },
    ]
    for (const [index, position] of positions.entries()) {
      await control.click({ position })
      await expect(date).toHaveAttribute('data-picker-opens', String(index + 1))
      await page.keyboard.press('Escape')
    }
    await date.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await expect(date).toHaveAttribute('data-picker-opens', '5')
    await date.fill('2026-10-01')
    await expect(control).toContainText('1 Oktober 2026')
    expect(await date.getAttribute('max')).toBeNull()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/operational-date-${width}.png` })
  })
}

for (const width of [320, 390, 768, 1440]) {
  test(`pembelian dan data master nyaman digunakan ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const calls = await mockAPI(page)
    const noOverflow = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await expect(page.locator('.sale-product-top .lucide-plus')).toHaveCount(0)
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
    const catalog = page.locator('#purchase-panel-products')
    const cart = page.locator('#purchase-panel-cart')
    if (width < 1024) {
      await expect(cart).toBeHidden()
      await expect(catalog).toBeVisible()
      await expect(page.getByRole('tablist', { name: 'Bagian pembelian' })).toBeVisible()
      await expect(page.locator('.purchase-inventory')).toBeHidden()
    } else {
      await expect(cart).toBeVisible()
      await expect(catalog).toBeVisible()
      await expect(page.getByRole('tablist', { name: 'Bagian pembelian' })).toBeHidden()
    }
    await noOverflow()
    await page.screenshot({ path: `test-results/purchase-catalog-${width}.png`, fullPage: true })
    await catalog.getByRole('button', { name: /Beras Ramos/ }).click()
    if (width < 1024) {
      const tabs = page.getByRole('tablist', { name: 'Bagian pembelian' })
      await tabs.getByRole('tab', { name: /Keranjang 1/ }).click()
      await expect(catalog).toBeHidden()
      await expect(cart).toBeVisible()
      await expect(page.locator('.purchase-inventory')).toBeVisible()
    }
    const quantity = page.getByLabel('Jumlah Beras Ramos', { exact: true })
    await expect(quantity).toHaveValue('1')
    expect((await quantity.boundingBox())!.width).toBeGreaterThan(40)
    await cart.getByRole('button', { name: 'Tambah Beras Ramos', exact: true }).click()
    await expect(quantity).toHaveValue('2')
    await cart.getByRole('button', { name: 'Kurangi Beras Ramos', exact: true }).click()
    await page.getByLabel('Harga beli Beras Ramos', { exact: true }).fill('7000')
    if (width < 1024) {
      const tabs = page.getByRole('tablist', { name: 'Bagian pembelian' })
      await tabs.getByRole('tab', { name: 'Produk', exact: true }).click()
      await expect(cart).toBeHidden()
      await tabs.getByRole('tab', { name: /Keranjang/ }).click()
      await expect(page.getByLabel('Harga beli Beras Ramos', { exact: true })).toHaveValue('7.000')
      await expect(quantity).toHaveValue('1')
    }
    await page.getByRole('button', { name: 'Tempat beli / sales', exact: true }).click()
    await page.getByRole('option', { name: 'Grosir Makmur (TOKO)' }).click()
    await noOverflow()
    await page.screenshot({ path: `test-results/purchase-cart-${width}.png`, fullPage: true })
    await page.getByRole('button', { name: /Simpan Pembelian · F8/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Konfirmasi Pembelian')
    await noOverflow()
    await dialog.getByRole('button', { name: 'Konfirmasi & Simpan' }).click()
    await expect(dialog).toContainText('Transaksi tersimpan')
    expect(calls.find((call) => call.path === '/pembelian')?.body.sumber_pembelian_id).toBe(1)
    await dialog.getByRole('button', { name: 'Selesai', exact: true }).click()
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Data Master', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Tambah kategori', exact: true })).toBeVisible()
    await noOverflow()
    await page.getByRole('button', { name: 'Tempat Beli / Sales', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Daftar Tempat Beli / Sales' })).toBeVisible()
    await page.getByRole('button', { name: 'Edit Grosir Makmur', exact: true }).click()
    await expect(page.getByLabel('Nama tempat beli / sales', { exact: true })).toHaveValue(
      'Grosir Makmur',
    )
    await expect(page.getByLabel('Nama tempat beli / sales', { exact: true })).toBeFocused()
    await noOverflow()
    await page.getByRole('button', { name: 'Tutup Edit Tempat Beli / Sales', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Tambah Tempat Beli / Sales', exact: true }).click()
    await expect(page.getByLabel('Nama tempat beli / sales', { exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Metode Pembayaran', exact: true }).click()
    await page.getByRole('button', { name: 'Edit Transfer Supplier', exact: true }).click()
    await expect(page.getByLabel('Nama metode', { exact: true })).toHaveValue('Transfer Supplier')
    await expect(page.getByLabel('Nama metode', { exact: true })).toBeFocused()
    await noOverflow()
    await page.screenshot({ path: `test-results/master-payments-${width}.png`, fullPage: true })
    const updateRequest = page.waitForRequest(
      (request) => request.method() === 'PUT' && request.url().endsWith('/metode-pembayaran/3'),
    )
    await page.getByRole('button', { name: 'Simpan Metode', exact: true }).click()
    expect((await updateRequest).postDataJSON().nama).toBe('Transfer Supplier')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Tambah Metode Pembayaran', exact: true }).click()
    await expect(page.getByLabel('Nama metode', { exact: true })).toHaveValue('')
  })
}

test('tab mobile mendukung keyboard, pembayaran, dan pergantian ukuran layar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAPI(page)
  const tabs = page.getByRole('tablist', { name: 'Bagian penjualan' })
  const products = tabs.getByRole('tab', { name: 'Produk', exact: true })
  const cart = tabs.getByRole('tab', { name: /Keranjang/ })
  const search = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
  await page.screenshot({ path: 'test-results/mobile-product-tab.png', fullPage: true })
  await search.fill('99999999999')
  await search.press('Enter')
  await expect(page.getByRole('alert').filter({ hasText: 'Barcode' })).toBeVisible()
  await search.fill('Beras')
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await expect(products).toHaveAttribute('aria-selected', 'true')
  await expect(cart).toContainText('1')
  await products.focus()
  await page.keyboard.press('ArrowRight')
  await expect(cart).toBeFocused()
  await expect(page.locator('.sale-catalog')).toBeHidden()
  await page.keyboard.press('F2')
  await expect(search).toBeFocused()
  await expect(products).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('F3')
  await expect(page.getByLabel('Jumlah Beras Ramos')).toBeFocused()
  await expect(cart).toHaveAttribute('aria-selected', 'true')
  await page.setViewportSize({ width: 1024, height: 844 })
  await expect(tabs).toBeHidden()
  await expect(page.locator('.sale-catalog')).toBeVisible()
  await expect(page.locator('.sale-cart')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.sale-catalog')).toBeHidden()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await page.screenshot({ path: 'test-results/mobile-cart-tab.png', fullPage: true })
  await page.getByRole('button', { name: /^Bayar/ }).click()
  await page.getByRole('dialog').getByLabel('Print struk setelah pembayaran').uncheck()
  await page.getByLabel('Uang diterima').fill('20000')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('PEMBAYARAN BERHASIL')
})

for (const width of [390, 1440]) {
  test(`tanggal operasional masa depan bisa disimpan ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const calls = await mockAPI(page)
    const date = page.getByLabel('Tanggal operasional (WIB)', { exact: true })
    expect(await date.getAttribute('max')).toBeNull()
    await date.fill('2099-12-31')
    await expect(date).toHaveAttribute('aria-invalid', 'false')
    await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
    if (width < 1024)
      await page
        .getByRole('tablist', { name: 'Bagian penjualan' })
        .getByRole('tab', { name: /Keranjang/ })
        .click()
    await page.getByRole('button', { name: /^Bayar/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('31 Desember 2099')
    await dialog.getByLabel('Print struk setelah pembayaran').uncheck()
    await page.getByLabel('Uang diterima').fill('20000')
    await page.getByRole('button', { name: 'Selesaikan Pembayaran', exact: true }).click()
    await expect(dialog).toContainText('PEMBAYARAN BERHASIL')
    expect(calls.find((call) => call.path === '/penjualan')?.body.tanggal_pendapatan).toBe(
      '2099-12-31',
    )
  })
}

for (const width of [390, 1440]) {
  test(`edit produk melalui ikon pensil dan simpan modal ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockAPI(page)
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Produk', exact: true })
      .click()
    const row = page.getByRole('button', { name: 'Edit produk Beras Ramos', exact: true })
    await row.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Edit Produk', exact: true })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Nama produk', { exact: true })).toBeFocused()
    await dialog.getByLabel('Harga jual', { exact: true }).fill('12000')
    await dialog.getByRole('button', { name: 'Kategori', exact: true }).click()
    await page.getByRole('option', { name: 'Sembako', exact: true }).click()
    let attempts = 0
    const payloads: Record<string, unknown>[] = []
    await page.route('http://api.test/api/v1/produk/1', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': 'http://127.0.0.1:3007',
            'access-control-allow-credentials': 'true',
            'access-control-allow-headers': 'authorization,content-type',
            'access-control-allow-methods': 'PUT,OPTIONS',
          },
        })
        return
      }
      payloads.push(route.request().postDataJSON())
      attempts++
      await route.fulfill({
        status: attempts === 1 ? 400 : 200,
        json:
          attempts === 1
            ? { error: { message: 'Produk belum dapat disimpan' } }
            : { data: { id: 1, ...payloads.at(-1) } },
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:3007',
          'access-control-allow-credentials': 'true',
        },
      })
    })
    await dialog.getByRole('button', { name: 'Simpan Produk', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('Produk belum dapat disimpan')
    await expect(dialog.getByLabel('Harga jual', { exact: true })).toHaveValue('12.000')
    await dialog.getByRole('button', { name: 'Simpan Produk', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('Produk tersimpan')
    expect(payloads.at(-1)).toMatchObject({
      nama: 'Beras Ramos',
      harga_jual: '12000',
      kategori_id: 1,
      satuan_id: 1,
    })
  })
}

test('kasir melihat daftar produk tanpa akses modal edit', async ({ page }) => {
  await mockAPI(page, 'KASIR')
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  await expect(page.locator('.product-table-row')).toContainText('Beras Ramos')
  await expect(page.getByRole('columnheader', { name: 'Harga Beli', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tambah Produk', exact: true })).toHaveCount(0)
  await page.getByRole('rowheader', { name: 'Beras Ramos', exact: true }).click()
  await expect(page.locator('.product-table-row')).toContainText('10 pcs')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit produk Beras Ramos' })).toHaveCount(0)
})

test('acuan tetap terlihat, berlaku lintas halaman dan hanya merekomendasikan harga', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const calls = await mockAPI(page, 'PEMILIK', false, '10', 55)
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  const table = page.getByRole('table', { name: 'Tabel daftar produk' })
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  const first = table
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Produk Uji 55', exact: true }) })
  await expect(first).toContainText('Rp 10.000')
  const target = page.getByLabel('Acuan markup semua produk (%)', { exact: true })
  await expect(target).toHaveValue('6')
  await target.fill('30')
  const applyCatalogMarkup = page.getByRole('button', { name: 'Terapkan ke Daftar Produk' })
  await applyCatalogMarkup.click()
  await expect(first).toContainText('Perlu check')
  await expect(first).toContainText('Rekomendasi Rp 10.400')
  const cost = first.getByRole('button', { name: 'Ubah harga beli produk uji 55' })
  const sale = first.getByRole('button', { name: 'Ubah harga jual produk uji 55' })
  const edit = first.getByRole('button', { name: 'Edit produk Produk Uji 55' })
  await expect(sale).toHaveText('Rp 10.000')
  await expect(first.getByText('Harga beli', { exact: true })).toBeVisible()
  await expect(first.getByText('Harga jual', { exact: true })).toBeVisible()
  await expect(table.getByRole('columnheader')).toHaveCount(0)
  const nameBounds = (await first.getByRole('rowheader').boundingBox())!
  const costBounds = (await cost.boundingBox())!
  const saleBounds = (await sale.boundingBox())!
  const editBounds = (await edit.boundingBox())!
  expect(nameBounds.y + nameBounds.height).toBeLessThan(editBounds.y)
  expect(costBounds.y).toBe(saleBounds.y)
  expect(costBounds.x).toBeLessThan(saleBounds.x)
  expect(saleBounds.x + saleBounds.width).toBeLessThan(editBounds.x)

  const barcodeLabel = first.getByText('Barcode', { exact: true })
  const stockLabel = first.getByText('Stok', { exact: true })
  const barcodeBounds = (await barcodeLabel.boundingBox())!
  const stockBounds = (await stockLabel.boundingBox())!
  expect(barcodeBounds.x).toBe(costBounds.x)
  expect(stockBounds.x).toBe(saleBounds.x)
  expect(stockBounds.y).toBe(barcodeBounds.y)
  expect(stockBounds.y).toBeGreaterThan(saleBounds.y + saleBounds.height)

  const columns = page.getByRole('group', { name: 'Kolom' })
  const barcodeOption = columns.getByRole('checkbox', { name: 'Barcode' })
  const stockOption = columns.getByRole('checkbox', { name: 'Stok' })
  await barcodeOption.uncheck()
  await expect(barcodeLabel).toHaveCount(0)
  expect((await stockLabel.boundingBox())!.x).toBe(costBounds.x)
  await barcodeOption.check()
  await stockOption.uncheck()
  await expect(stockLabel).toHaveCount(0)
  expect((await barcodeLabel.boundingBox())!.x).toBe(costBounds.x)
  await stockOption.check()

  const scrollRegion = page.getByRole('region', { name: 'Tabel daftar produk' })
  expect(
    await scrollRegion.evaluate((element) => {
      element.scrollTop = 400
      return element.scrollTop > 0 && element.scrollWidth === element.clientWidth
    }),
  ).toBe(true)
  await expect(applyCatalogMarkup).toBeInViewport()
  const recommendation = first.getByRole('button', { name: 'Rekomendasi Rp 10.400' })
  await expect(recommendation.getByText('Rp 10.400', { exact: true })).toHaveCSS(
    'white-space',
    'nowrap',
  )
  await recommendation.click()
  await expect(first).toHaveCount(0)
  await expect(review.getByText('Oke', { exact: true })).toBeVisible()
  const reviewSale = review.getByRole('button', { name: 'Ubah harga jual produk uji 55' })
  await expect(reviewSale).toHaveText('Rp 10.400')
  const reviewTarget = page.getByLabel('Acuan markup pemeriksaan (%)', { exact: true })
  await expect(reviewTarget).toHaveValue('6')
  await reviewTarget.fill('40')
  await page.getByRole('button', { name: 'Terapkan ke Pemeriksaan' }).click()
  await expect(review).toContainText('Rekomendasi Rp 11.200')
  await expect(reviewSale).toHaveText('Rp 10.400')
  await expect(target).toHaveValue('30')

  const editor = page.getByRole('dialog', { name: 'Edit Produk' })
  await review.getByRole('button', { name: 'Edit produk Produk Uji 55', exact: true }).click()
  await expect(editor.getByLabel('Acuan markup (%)', { exact: true })).toHaveValue('40')
  await editor.getByRole('button', { name: 'Tutup form produk', exact: true }).click()
  await expect(editor).toHaveCount(0)

  await page.setViewportSize({ width: 1024, height: 844 })
  const header = review.getByRole('columnheader', { name: 'Nama Produk' })
  const handle = header.getByRole('separator', { name: 'Lebar kolom Nama Produk' })
  await handle.scrollIntoViewIfNeeded()
  const width = (await header.boundingBox())!.width
  const grip = (await handle.boundingBox())!
  const touch = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...touch, x: touch.x + 28 }],
  })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
  await expect.poll(async () => (await header.boundingBox())!.width).toBe(width + 28)
  await page.setViewportSize({ width: 390, height: 844 })

  await page.locator('.product-list .product-page-end').scrollIntoViewIfNeeded()
  const last = table
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Beras Ramos', exact: true }) })
  await expect(last).toContainText('Rekomendasi Rp 10.400')
  await last.getByRole('button', { name: 'Edit produk Beras Ramos', exact: true }).click()
  await expect(editor.getByLabel('Acuan markup (%)', { exact: true })).toHaveValue('30')
  await editor.getByLabel('Acuan markup (%)', { exact: true }).fill('40')
  await expect(editor.getByText('Rp 11.200', { exact: true })).toHaveCSS('white-space', 'nowrap')
  await expect(editor.getByLabel('Harga jual', { exact: true })).toHaveValue('10.000')
  await editor.getByRole('button', { name: 'Rekomendasi' }).click()
  await expect(editor.getByLabel('Harga jual', { exact: true })).toHaveValue('11.200')
  expect(calls.filter((call) => call.path.startsWith('/produk'))).toHaveLength(0)
  expect(
    await page.evaluate(() => [
      localStorage.getItem('toko:product-markup:1'),
      localStorage.getItem('toko:product-review-markup:1'),
    ]),
  ).toEqual(['30', '40'])
})

test('edit harga langsung menampilkan catatan berurutan dan menyimpan draf setelah konfirmasi', async ({
  page,
}) => {
  const calls = await mockAPI(page, 'PEMILIK', false, '10', 1, true, true)
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  const row = page.locator('.product-table-row')
  const notes = row.locator('.product-price-note > span')
  await expect(notes).toHaveText(['Set harga beli', 'Harga jual belum ada', 'Barcode belum ada'])
  await row.getByRole('button', { name: 'Ubah harga beli beras ramos', exact: true }).dblclick()
  await row.getByRole('textbox', { name: 'Harga beli Beras Ramos' }).fill('5000')
  const sale = row.getByRole('button', { name: 'Ubah harga jual beras ramos', exact: true })
  await expect(sale).toHaveText('Rp 5.300')
  await expect(notes).toHaveText(['Barcode belum ada'])
  await row.getByRole('textbox', { name: 'Harga beli Beras Ramos' }).press('Enter')
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  await expect(review.getByRole('rowheader', { name: 'Beras Ramos' })).toBeVisible()
  const reviewCheck = review.getByRole('checkbox', { name: 'Sudah diperiksa Beras Ramos' })
  await expect(reviewCheck).not.toBeChecked()
  await expect(row.getByRole('button', { name: 'Ubah harga beli beras ramos' })).toBeFocused()
  await sale.press('Enter')
  await row.getByRole('textbox', { name: 'Harga jual Beras Ramos' }).fill('4900')
  await expect(notes).toHaveText(['Perlu check', 'Barcode belum ada'])
  await row.getByRole('button', { name: 'Rekomendasi Rp 5.300' }).click()
  await expect(sale).toHaveText('Rp 5.300')
  await expect(notes).toHaveText(['Barcode belum ada'])
  expect(calls.filter((call) => call.path === '/produk/1/harga')).toHaveLength(0)

  const failOnce = async (route: import('@playwright/test').Route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    await page.unroute('**/produk/1/harga', failOnce)
    await route.fulfill({
      status: 500,
      headers: {
        'access-control-allow-origin': 'http://127.0.0.1:3007',
        'access-control-allow-credentials': 'true',
      },
      json: { error: { message: 'Gagal menyimpan harga' } },
    })
  }
  await page.route('**/produk/1/harga', failOnce)
  const save = row.getByRole('button', { name: 'Simpan harga Beras Ramos' })
  await expect(row.locator('.product-row-actions > button').last()).toHaveAccessibleName(
    'Simpan harga Beras Ramos',
  )
  await save.click()
  await expect(row.getByRole('alert')).toHaveText('Gagal menyimpan harga')
  await expect(sale).toHaveText('Rp 5.300')
  await save.click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Harga Beras Ramos tersimpan.' }),
  ).toBeVisible()
  await expect(save).toHaveCount(0)
  await expect(sale).toHaveText('Rp 5.300')
  await expect(reviewCheck).toBeChecked()
  await page.getByRole('button', { name: 'Sudah Cek Semua' }).click()
  await expect(review).toHaveCount(0)
  expect(calls.filter((call) => call.path === '/produk/1/harga').map((call) => call.body)).toEqual([
    { harga_beli_acuan: '5000', harga_jual: '5300' },
  ])
  await page.reload()
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  await expect(sale).toHaveText('Rp 5.300')
  await expect(notes).toHaveText(['Barcode belum ada'])
})

test('periksa produk tanpa mengubah harga dan bagikan pengaturan kolom', async ({ page }) => {
  const calls = await mockAPI(page, 'PEMILIK', false, '10', 2)
  const menu = page.getByRole('navigation', { name: 'Menu utama' })
  const productTab = menu.getByRole('button', { name: 'Produk', exact: true })
  await productTab.click()
  const catalog = page.getByRole('table', { name: 'Tabel daftar produk' })
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  const rowName = page.getByRole('rowheader', { name: 'Beras Ramos', exact: true })
  await expect(review).toHaveCount(0)
  await expect(catalog.getByRole('columnheader', { name: 'Aksi' })).toHaveCSS(
    'text-align',
    'center',
  )
  await expect(catalog.locator('.product-row-actions').first()).toHaveCSS(
    'justify-content',
    'center',
  )
  await catalog
    .getByRole('row')
    .filter({ has: rowName })
    .getByRole('button', { name: 'Periksa' })
    .click()
  await expect(catalog.getByRole('rowheader', { name: 'Beras Ramos' })).toHaveCount(0)
  const nextReview = catalog.getByRole('button', { name: 'Periksa Produk Uji 2' })
  await expect(nextReview).toBeFocused()
  await expect(nextReview).toBeInViewport()
  const checkbox = review.getByRole('checkbox', { name: 'Sudah diperiksa Beras Ramos' })
  await expect(checkbox).not.toBeChecked()
  await expect(checkbox).toHaveCSS('appearance', 'none')
  await expect(review.locator('.product-row-actions')).toHaveCSS('justify-content', 'center')
  const finish = page.getByRole('button', { name: 'Sudah Cek Semua' })
  await expect(finish).toBeDisabled()
  await page.getByLabel('Cari daftar produk').fill('Uji 2')
  await expect(catalog.getByRole('rowheader', { name: 'Produk Uji 2' })).toBeVisible()
  await expect(review.getByRole('rowheader', { name: 'Beras Ramos' })).toBeVisible()
  const columns = page.getByRole('group', { name: 'Kolom' })
  const markup = page.getByLabel('Acuan markup semua produk (%)', { exact: true })
  const columnsBounds = (await columns.boundingBox())!
  const markupBounds = (await markup.boundingBox())!
  expect(markupBounds.x).toBeGreaterThan(columnsBounds.x + columnsBounds.width)
  await expect(columns.getByRole('checkbox', { name: 'Stok' })).toHaveCSS('appearance', 'none')
  await columns.getByRole('checkbox', { name: 'Stok' }).uncheck()
  await expect(catalog.getByRole('columnheader', { name: 'Stok' })).toHaveCount(0)
  await expect(review.getByRole('columnheader', { name: 'Stok' })).toHaveCount(0)
  await expect(review.getByRole('columnheader', { name: 'Barcode' })).toBeVisible()
  await columns.getByRole('checkbox', { name: 'Barcode' }).uncheck()
  await expect(catalog.getByRole('columnheader', { name: 'Barcode' })).toHaveCount(0)
  await expect(review.getByRole('columnheader', { name: 'Barcode' })).toHaveCount(0)
  const header = review.getByRole('columnheader', { name: 'Nama Produk' })
  const handle = header.getByRole('separator', { name: 'Lebar kolom Nama Produk' })
  const originalWidth = (await header.boundingBox())!.width
  await handle.press('ArrowRight')
  await expect.poll(async () => (await header.boundingBox())!.width).toBe(originalWidth + 16)
  const point = (await handle.boundingBox())!
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2)
  await page.mouse.down()
  await page.mouse.move(point.x + point.width / 2 + 40, point.y + point.height / 2)
  await page.mouse.up()
  const resizedWidth = originalWidth + 56
  await expect.poll(async () => (await header.boundingBox())!.width).toBe(resizedWidth)
  await expect
    .poll(
      async () =>
        (await catalog.getByRole('columnheader', { name: 'Nama Produk' }).boundingBox())!.width,
    )
    .toBe(resizedWidth)
  await menu.getByRole('button', { name: 'Penjualan', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await productTab.click()
  await expect(checkbox).not.toBeChecked()
  await expect(columns.getByRole('checkbox', { name: 'Stok' })).not.toBeChecked()
  await expect(columns.getByRole('checkbox', { name: 'Barcode' })).not.toBeChecked()
  await expect.poll(async () => (await header.boundingBox())!.width).toBe(resizedWidth)
  await page.getByLabel('Acuan markup pemeriksaan (%)', { exact: true }).fill('30')
  await page.getByRole('button', { name: 'Terapkan ke Pemeriksaan' }).click()
  await expect(review.getByText('Perlu check')).toBeVisible()
  await checkbox.press('Space')
  await expect(checkbox).toBeChecked()
  expect(await checkbox.evaluate((input) => getComputedStyle(input, '::before').opacity)).toBe('1')
  await expect(finish).toBeEnabled()
  await checkbox.click()
  await expect(checkbox).not.toBeChecked()
  await expect(finish).toBeDisabled()
  await checkbox.click()
  await expect(checkbox).toBeChecked()
  await expect(finish).toBeEnabled()
  await finish.click()
  await expect(review).toHaveCount(0)
  await expect(catalog.getByRole('rowheader', { name: 'Beras Ramos' })).toBeVisible()
  expect(calls.filter((call) => call.path.startsWith('/produk'))).toHaveLength(0)
})

test('keluarkan satu produk dari daftar periksa dan konfirmasi pembuangan draf', async ({
  page,
}) => {
  const calls = await mockAPI(page, 'PEMILIK', false, '10', 2)
  await page.getByRole('button', { name: 'Produk', exact: true }).click()
  const catalog = page.getByRole('table', { name: 'Tabel daftar produk' })
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  const periksa = catalog.getByRole('button', { name: 'Periksa Beras Ramos' })
  const remove = review.getByRole('button', { name: 'Keluarkan Beras Ramos dari daftar periksa' })
  const otherProduct = review.getByRole('rowheader', { name: 'Produk Uji 2' })
  const dialog = page.getByRole('dialog', { name: 'Keluarkan produk dari daftar periksa?' })

  await periksa.click()
  await expect(catalog.getByRole('button', { name: 'Periksa Produk Uji 2' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Tabel daftar produk' })).toBeFocused()
  await remove.click()
  await expect(remove).toHaveCount(0)
  await expect(periksa).toBeVisible()
  await expect(otherProduct).toBeVisible()
  await expect(dialog).toHaveCount(0)

  await catalog.getByRole('button', { name: 'Ubah harga jual beras ramos' }).press('Enter')
  const input = page.getByRole('textbox', { name: 'Harga jual Beras Ramos' })
  await input.fill('12800')
  await input.press('Enter')
  await remove.click()
  await expect(dialog.getByRole('button', { name: 'Batal' })).toBeFocused()
  await dialog.getByRole('button', { name: 'Batal' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(review.getByRole('button', { name: 'Ubah harga jual beras ramos' })).toHaveText(
    'Rp 12.800',
  )
  await remove.click()
  await dialog.getByRole('button', { name: 'Keluarkan', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(remove).toHaveCount(0)
  await expect(otherProduct).toBeVisible()
  await expect(catalog.getByRole('button', { name: 'Ubah harga jual beras ramos' })).toHaveText(
    'Rp 10.000',
  )
  await expect(page.getByRole('button', { name: 'Sudah Cek Semua' })).toBeDisabled()
  expect(calls.filter((call) => call.path.startsWith('/produk'))).toHaveLength(0)
})

test('peringatan pindah menu membedakan draf dan tanda periksa', async ({ page }) => {
  const calls = await mockAPI(page)
  const productTab = page.getByRole('button', { name: 'Produk', exact: true })
  const cashierTab = page.getByRole('button', { name: 'Penjualan', exact: true })
  await productTab.click()
  const catalog = page.getByRole('table', { name: 'Tabel daftar produk' })
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  await catalog.getByRole('button', { name: 'Ubah harga jual beras ramos' }).press('Enter')
  const activeInput = page.getByRole('textbox', { name: 'Harga jual Beras Ramos' })
  await activeInput.fill('12800')
  await activeInput.press('Enter')
  await expect(review.getByRole('rowheader', { name: 'Beras Ramos' })).toBeVisible()
  await review.getByRole('button', { name: 'Ubah harga jual beras ramos' }).press('Enter')
  await activeInput.fill('10000')
  await activeInput.press('Enter')
  await expect(review).toHaveCount(0)
  await expect(catalog.getByRole('button', { name: 'Ubah harga jual beras ramos' })).toBeFocused()

  await catalog.getByRole('button', { name: 'Periksa' }).click()
  const sale = review.getByRole('button', { name: 'Ubah harga jual beras ramos' })
  const input = review.getByRole('textbox', { name: 'Harga jual Beras Ramos' })
  await sale.press('Enter')
  await input.fill('12900')
  await input.press('Enter')
  const warning = page.getByRole('dialog', { name: 'Ada produk yang belum disimpan' })
  await cashierTab.click()
  await expect(warning).toBeVisible()
  await expect(warning.getByRole('button', { name: 'Tetap di Produk' })).toBeFocused()
  await warning.getByRole('button', { name: 'Tetap di Produk' }).click()
  await expect(warning).toHaveCount(0)
  await expect(sale).toHaveText('Rp 12.900')
  await cashierTab.click()
  await page.keyboard.press('Escape')
  await expect(warning).toHaveCount(0)
  await expect(sale).toHaveText('Rp 12.900')
  await cashierTab.click()
  await warning.getByRole('button', { name: 'Tinggalkan' }).click()
  await expect(cashierTab).toHaveAttribute('aria-current', 'page')
  await productTab.click()
  await expect(sale).toHaveText('Rp 10.000')
  expect(calls.filter((call) => call.path.startsWith('/produk'))).toHaveLength(0)

  await sale.press('Enter')
  await input.fill('12800')
  await input.press('Enter')
  await sale.press('Enter')
  await input.fill('10000')
  await input.press('Enter')
  await expect(review.getByRole('button', { name: 'Simpan harga Beras Ramos' })).toHaveCount(0)
  await cashierTab.click()
  await expect(cashierTab).toHaveAttribute('aria-current', 'page')
  await expect(warning).toHaveCount(0)
})

test('simpan harga aktif menahan navigasi hingga respons diterima', async ({ page }) => {
  await mockAPI(page)
  const productTab = page.getByRole('button', { name: 'Produk', exact: true })
  await productTab.click()
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  await page.getByRole('button', { name: 'Ubah harga jual beras ramos' }).press('Enter')
  const input = page.getByRole('textbox', { name: 'Harga jual Beras Ramos' })
  await input.fill('13000')
  await input.press('Enter')
  let finishSave!: () => void
  const waitForSave = new Promise<void>((resolve) => {
    finishSave = resolve
  })
  await page.route('**/produk/1/harga', async (route) => {
    if (route.request().method() === 'PUT') await waitForSave
    await route.fallback()
  })
  try {
    await review.getByRole('button', { name: 'Simpan harga Beras Ramos' }).click()
    await expect(
      review.getByRole('button', { name: 'Keluarkan Beras Ramos dari daftar periksa' }),
    ).toBeDisabled()
    await page.locator('.pos-more > summary').click()
    await page.getByRole('button', { name: 'Data Master', exact: true }).click()
    const warning = page.getByRole('dialog', { name: 'Ada produk yang belum disimpan' })
    const leave = warning.getByRole('button', { name: 'Tinggalkan' })
    await expect(leave).toBeDisabled()
    await expect(warning).toContainText('Tunggu sampai penyimpanan harga selesai.')
    await page.keyboard.press('Escape')
    await expect(warning).toHaveCount(0)
    await page.locator('.pos-more > summary').click()
    await page.getByRole('button', { name: 'Data Master', exact: true }).click()
    await expect(leave).toBeDisabled()
    finishSave()
    await expect(leave).toBeEnabled()
    await leave.click()
    await expect(review).toHaveCount(0)
    await productTab.click()
    await expect(
      review.getByRole('checkbox', { name: 'Sudah diperiksa Beras Ramos' }),
    ).toBeChecked()
    await expect(review.getByRole('button', { name: 'Ubah harga jual beras ramos' })).toHaveText(
      'Rp 13.000',
    )
  } finally {
    finishSave()
  }
})

test('form edit meneruskan draf harga ke hasil pemeriksaan', async ({ page }) => {
  const calls = await mockAPI(page)
  await page.getByRole('button', { name: 'Produk', exact: true }).click()
  await page.getByRole('button', { name: 'Ubah harga jual beras ramos' }).press('Enter')
  const input = page.getByRole('textbox', { name: 'Harga jual Beras Ramos' })
  await input.fill('14000')
  await input.press('Enter')
  const review = page.getByRole('table', { name: 'Tabel produk untuk diperiksa' })
  const edit = review.getByRole('button', { name: 'Edit produk Beras Ramos' })
  const dialog = page.getByRole('dialog', { name: 'Edit Produk' })
  await edit.click()
  await expect(dialog.getByLabel('Harga jual', { exact: true })).toHaveValue('14.000')
  await dialog.getByRole('button', { name: 'Tutup form produk' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(review.getByRole('button', { name: 'Simpan harga Beras Ramos' })).toBeVisible()
  await edit.click()
  await dialog.getByRole('button', { name: 'Simpan Produk' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(review.getByRole('checkbox', { name: 'Sudah diperiksa Beras Ramos' })).toBeChecked()
  await expect(review.getByRole('button', { name: 'Simpan harga Beras Ramos' })).toHaveCount(0)
  expect(calls.find((call) => call.path === '/produk/1')?.body).toMatchObject({
    harga_jual: '14000',
  })
})

test('produk baru menerima barcode, kategori dan satuan tanpa input harga atau stok', async ({
  page,
}) => {
  const calls = await mockAPI(page)
  await page
    .getByRole('navigation', { name: 'Menu utama' })
    .getByRole('button', { name: 'Produk', exact: true })
    .click()
  await page.getByRole('button', { name: 'Tambah Produk', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Tambah Produk', exact: true })
  await form.getByLabel('Nama produk', { exact: true }).fill('Madu Hutan')
  await expect(form.getByLabel('Barcode', { exact: true })).toHaveAttribute('required', '')
  await form.getByLabel('Barcode', { exact: true }).fill('0001122')
  await form.getByRole('button', { name: 'Kategori', exact: true }).click()
  await page.getByRole('option', { name: 'Sembako', exact: true }).click()
  await form.getByRole('button', { name: 'Satuan', exact: true }).click()
  await page.getByRole('option', { name: 'pcs', exact: true }).click()
  const stock = form.getByLabel('Stok awal (opsional)', { exact: true })
  await stock.fill('1,25')
  await expect(stock).toHaveValue('1.25')
  await stock.clear()
  await form.getByRole('button', { name: 'Simpan Produk', exact: true }).click()
  await expect(form).toHaveCount(0)
  await expect(page.getByRole('row').filter({ hasText: 'Madu Hutan' })).toContainText('Belum diisi')
  expect(calls.find((call) => call.path === '/produk/cepat')?.body).toMatchObject({
    nama: 'Madu Hutan',
    barcode: '0001122',
    kategori_id: 1,
    satuan_id: 1,
    harga_beli_acuan: null,
    stok_awal: '0',
  })
})

for (const width of [320, 1440]) {
  test(`pemilih tanggal riwayat seragam dengan tanggal operasional ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.addInitScript(() => {
      Object.defineProperty(HTMLInputElement.prototype, 'showPicker', {
        configurable: true,
        value() {
          this.dataset.pickerOpens = String(Number(this.dataset.pickerOpens ?? 0) + 1)
        },
      })
    })
    await mockAPI(page)
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Riwayat', exact: true })
      .click()
    const date = page.getByLabel('Tanggal penjualan (WIB)', { exact: true })
    await expect(date).toBeEnabled()
    const control = page.locator('.history-date-control')
    const bounds = (await control.boundingBox())!
    for (const [index, position] of [
      { x: 5, y: 5 },
      { x: bounds.width / 2, y: bounds.height / 2 },
      { x: bounds.width - 5, y: bounds.height - 5 },
    ].entries()) {
      await control.click({ position })
      await expect(date).toHaveAttribute('data-picker-opens', String(index + 1))
      await page.keyboard.press('Escape')
    }
    await date.press('Enter')
    await expect(date).toHaveAttribute('data-picker-opens', '4')
    await date.press('Space')
    await expect(date).toHaveAttribute('data-picker-opens', '5')
    const request = page.waitForRequest(
      (request) =>
        request.method() === 'GET' &&
        new URL(request.url()).searchParams.get('tanggal') === '2099-12-31',
    )
    await date.fill('2099-12-31')
    await request
    await expect(control).toContainText('31 Desember 2099')
    await expect(date).toBeEnabled()
    expect(await date.getAttribute('max')).toBeNull()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({
      path: `test-results/history-date-control-${width}.png`,
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Hari ini', exact: true }).click()
    await expect(date).toHaveValue(jakartaDay())
  })
}

for (const width of [320, 390]) {
  test(`search produk tetap terlihat saat scroll mobile ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 620 })
    await mockAPI(page, 'PEMILIK', false, '10', 100)
    const saleSearch = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const visibleSearch = async (selector: string, minimumTop: number) => {
      await expect
        .poll(async () => {
          const bounds = (await page.locator(selector).boundingBox())!
          return bounds.y >= minimumTop - 1 && bounds.y + bounds.height <= 620
        })
        .toBe(true)
    }
    await visibleSearch('.sale-search', 65)
    await page.locator('.sale-virtual-catalog').evaluate((element) => {
      element.scrollTop = 1800
    })
    await visibleSearch('.sale-search', 65)
    await saleSearch.fill('Beras')
    await expect(
      page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }),
    ).toBeVisible()
    await page.screenshot({ path: `test-results/sticky-sales-search-${width}.png` })
    await page.evaluate(() => scrollTo(0, 0))
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Pembelian', exact: true })
      .click()
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await visibleSearch('.purchase-search-area form', 65)
    await page.locator('.purchase-products').evaluate((element) => {
      element.scrollTop = 1800
    })
    await visibleSearch('.purchase-search-area form', 65)
    await page.getByLabel('Cari atau scan produk pembelian', { exact: true }).fill('Beras')
    await expect(
      page.locator('.purchase-products').getByRole('button', { name: /Beras Ramos/ }),
    ).toBeVisible()
    await page.screenshot({ path: `test-results/sticky-purchase-search-${width}.png` })
    await page.evaluate(() => scrollTo(0, 0))
    await page
      .getByRole('navigation', { name: 'Menu utama' })
      .getByRole('button', { name: 'Produk', exact: true })
      .click()
    await page.evaluate(() => scrollTo(0, 1800))
    const primaryNav = page.locator('.pos-primary-nav')
    await expect(primaryNav).toHaveCSS('position', 'fixed')
    const pinnedNav = (await primaryNav.boundingBox())!
    const toolbarOffset = pinnedNav.y + pinnedNav.height + 8
    await visibleSearch('.product-search-bar', toolbarOffset)
    expect((await page.locator('.product-search-bar').boundingBox())!.y).toBeLessThanOrEqual(
      toolbarOffset + 1,
    )
    await page.screenshot({ path: `test-results/sticky-product-search-${width}.png` })
    await page.getByLabel('Cari daftar produk', { exact: true }).fill('Beras')
    await expect(page.locator('.product-table-row')).toHaveCount(1)
    await expect(page.locator('.product-table-row')).toContainText('Beras Ramos')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

for (const width of [390, 1440]) {
  test(`loading daftar produk dan favorit terlihat ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const initialResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === '/api/v1/master-data',
    )
    const initialCatalogResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === '/api/v1/katalog/produk',
    )
    await mockAPI(page)
    const initial = await (await initialResponse).json()
    const initialCatalog = await (await initialCatalogResponse).json()
    await expect(
      page.getByRole('button', { name: 'Urutan produk penjualan', exact: true }),
    ).toBeHidden()
    await expect(page.getByLabel('Utamakan favorit', { exact: true })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Perbarui terlaris', exact: true })).toBeHidden()
    await expect(page.locator('.sale-result-count')).toBeHidden()
    const options = page.locator('.sale-product-options')
    await options.locator('summary').click()
    const sort = page.getByRole('button', { name: 'Urutan produk penjualan', exact: true })
    await expect(sort).toBeVisible()
    await sort.click()
    await page.getByRole('option', { name: 'Nama A–Z', exact: true }).click()
    await expect(sort).toContainText('Nama A–Z')
    await page.getByLabel('Utamakan favorit', { exact: true }).check()
    await expect(page.getByRole('button', { name: 'Perbarui terlaris', exact: true })).toBeVisible()
    await expect(options.locator('.sale-result-count')).toContainText('1 produk')
    await options.locator('summary').click()
    await expect(sort).toBeHidden()
    await options.locator('summary').click()
    await expect(sort).toContainText('Nama A–Z')
    await expect(page.getByLabel('Utamakan favorit', { exact: true })).toBeChecked()
    await options.locator('summary').click()
    const cors = {
      'access-control-allow-origin': 'http://127.0.0.1:3007',
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,PUT,OPTIONS',
    }
    let releaseMaster!: () => void
    const masterGate = new Promise<void>((resolve) => {
      releaseMaster = resolve
    })
    await page.route(/\/api\/v1\/master-data(?:\?refresh=true)?$/, async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors })
        return
      }
      await masterGate
      await route.fulfill({ json: initial, headers: cors })
    })
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await page.getByRole('button', { name: 'Muat ulang data', exact: true }).click()
    await expect(
      page.locator('.sale-catalog').getByRole('status', { name: 'Memuat daftar produk' }),
    ).toBeVisible()
    await expect(page.locator('.sale-no-products')).toHaveCount(0)
    await page.screenshot({ path: `test-results/product-loading-${width}.png` })
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    await nav.getByRole('button', { name: 'Produk', exact: true }).click()
    await expect(
      page.locator('.product-list').getByRole('status', { name: 'Memuat daftar produk' }),
    ).toBeVisible()
    await expect(page.locator('.product-table-row')).toHaveCount(0)
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
    await expect(
      page.locator('.purchase-products').getByRole('status', { name: 'Memuat daftar produk' }),
    ).toBeVisible()
    releaseMaster()
    await expect(page.locator('.purchase-products .product-loading')).toHaveCount(0)
    await nav.getByRole('button', { name: 'Penjualan', exact: true }).click()
    let releaseFavorite!: () => void
    let favoriteGate = new Promise<void>((resolve) => {
      releaseFavorite = resolve
    })
    let fail = false
    await page.route('http://api.test/api/v1/produk/1/favorit', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors })
        return
      }
      await favoriteGate
      if (!fail) {
        initialCatalog.data.items[0].is_favorit = true
        await page.route('http://api.test/api/v1/katalog/produk?**', (route) =>
          route.fulfill({ json: initialCatalog, headers: cors }),
        )
      }
      await route.fulfill({
        status: fail ? 500 : 200,
        json: fail
          ? { error: { message: 'Favorit belum tersimpan' } }
          : { data: initialCatalog.data.items[0] },
        headers: cors,
      })
    })
    await page.getByRole('button', { name: 'Tandai favorit Beras Ramos', exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Menyimpan favorit Beras Ramos', exact: true }),
    ).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('.product-favorite-progress')).toBeVisible()
    expect(
      await page
        .locator('.product-favorite-progress svg')
        .evaluate((element) => getComputedStyle(element).animationName),
    ).toBe('product-loading-spin')
    await page.screenshot({ path: `test-results/favorite-loading-${width}.png` })
    releaseFavorite()
    const favorite = page.getByRole('button', { name: 'Hapus favorit Beras Ramos', exact: true })
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.product-favorite-progress')).toHaveCount(0)
    fail = true
    favoriteGate = new Promise<void>((resolve) => {
      releaseFavorite = resolve
    })
    await favorite.click()
    await expect(page.locator('.product-favorite-progress')).toBeVisible()
    releaseFavorite()
    await expect(page.locator('.sale-page').getByRole('alert')).toContainText(
      'Favorit belum tersimpan',
    )
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(favorite).toBeEnabled()
    await expect(page.locator('.product-favorite-progress')).toHaveCount(0)
  })
}

for (const width of [390, 1440]) {
  test(`daftar produk bertambah per 50 dan pencarian tetap lengkap ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockAPI(page, 'PEMILIK', false, '10', 125)
    const saleSpace = page.locator('.sale-virtual-space')
    const saleScroller = page.locator('.sale-virtual-catalog')
    await expect(saleSpace).toHaveAttribute('data-loaded-count', '50')
    expect(await page.locator('.sale-product').count()).toBeLessThanOrEqual(50)
    await saleScroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(saleSpace).toHaveAttribute('data-loaded-count', '100')
    expect(await saleScroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    await saleScroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(saleSpace).toHaveAttribute('data-loaded-count', '125')
    await saleScroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(
      page.getByRole('button', { name: 'Tambah Produk Uji 125 ke keranjang', exact: true }),
    ).toBeVisible()
    const saleSearch = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
    await saleSearch.fill('TEST-120')
    await expect(page.locator('.sale-product')).toHaveCount(1)
    await expect(
      page.getByRole('button', { name: 'Tambah Produk Uji 120 ke keranjang', exact: true }),
    ).toBeVisible()
    await saleSearch.fill('')
    await expect(saleSpace).toHaveAttribute('data-loaded-count', '50')
    await saleSearch.focus()
    for (let index = 0; index < 55; index++) await page.keyboard.press('ArrowDown')
    await expect(saleSpace).toHaveAttribute('data-loaded-count', '100')
    await saleSearch.fill('1000000000124')
    await saleSearch.press('Enter')
    if (width < 1024)
      await page
        .getByRole('tablist', { name: 'Bagian penjualan' })
        .getByRole('tab', { name: /Keranjang/ })
        .click()
    await expect(page.getByLabel('Jumlah Produk Uji 125', { exact: true })).toHaveValue('1')
    await page.evaluate(() => scrollTo(0, 0))
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
    const purchaseScroller = page.locator('.purchase-products')
    await expect(purchaseScroller.locator(':scope > button')).toHaveCount(50)
    await expect(page.locator('.stock-list-row')).toHaveCount(50)
    await purchaseScroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(purchaseScroller.locator(':scope > button')).toHaveCount(100)
    expect(await purchaseScroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    await purchaseScroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(purchaseScroller.locator(':scope > button')).toHaveCount(125)
    await expect(purchaseScroller.locator('.product-page-end')).toHaveCount(0)
    const purchaseSearch = page.getByLabel('Cari atau scan produk pembelian', { exact: true })
    await purchaseSearch.fill('TEST-120')
    await expect(purchaseScroller.locator(':scope > button')).toHaveCount(1)
    await purchaseSearch.fill('')
    await expect(purchaseScroller.locator(':scope > button')).toHaveCount(50)
    await purchaseSearch.fill('1000000000124')
    await purchaseSearch.press('Enter')
    if (width < 1024)
      await page
        .getByRole('tablist', { name: 'Bagian pembelian' })
        .getByRole('tab', { name: /Keranjang/ })
        .click()
    await expect(
      page.locator('.purchase-cart').getByLabel('Jumlah Produk Uji 125', { exact: true }),
    ).toHaveValue('1')
    await page.evaluate(() => scrollTo(0, 0))
    await nav.getByRole('button', { name: 'Produk', exact: true }).click()
    const rows = page.locator('.product-table-row')
    await expect(rows).toHaveCount(50)
    await page.locator('.product-list .product-page-end').scrollIntoViewIfNeeded()
    await expect(rows).toHaveCount(100)
    await page.locator('.product-list .product-page-end').scrollIntoViewIfNeeded()
    await expect(rows).toHaveCount(125)
    expect(new Set(await rows.allTextContents()).size).toBe(125)
    const productSearch = page.getByLabel('Cari daftar produk', { exact: true })
    await productSearch.fill('TEST-120')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Produk Uji 120')
    await productSearch.fill('')
    await expect(rows).toHaveCount(50)
    await page.screenshot({ path: `test-results/infinite-products-${width}.png` })
  })
}

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
  { width: 3840, height: 2160 },
]) {
  test(`area kerja memakai lebar layar besar ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await mockAPI(page, 'PEMILIK', false, '10', 125)
    const fullWidth = async (selector: string) => {
      await expect
        .poll(
          async () =>
            Math.round((await page.locator(selector).boundingBox())!.width) -
            (await page.evaluate(() => document.documentElement.clientWidth)),
        )
        .toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await fullWidth('.sale-layout')
    await fullWidth('.pos-topbar-inner')
    const layout = (await page.locator('.sale-layout').boundingBox())!
    expect(Math.abs(layout.y + layout.height - viewport.height)).toBeLessThanOrEqual(1)
    const columns = await page
      .locator('.sale-product-row')
      .first()
      .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
    expect(columns).toBeGreaterThanOrEqual(viewport.width >= 2560 ? 5 : 4)
    if (viewport.height >= 2160) {
      // More than 50 cards can fit on a tall monitor; paging must not get stuck.
      await expect
        .poll(async () =>
          Number(await page.locator('.sale-virtual-space').getAttribute('data-loaded-count')),
        )
        .toBeGreaterThan(50)
    }
    await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
    await expect(page.getByLabel('Jumlah Beras Ramos', { exact: true })).toHaveValue('1')
    const pay = (await page.locator('.sale-pay').boundingBox())!
    expect(pay.y + pay.height).toBeLessThanOrEqual(viewport.height)
    await page.screenshot({ path: `test-results/wide-sales-${viewport.width}.png` })
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    await nav.getByRole('button', { name: 'Produk', exact: true }).click()
    await fullWidth('.products-page')
    await nav.getByRole('button', { name: 'Riwayat', exact: true }).click()
    await fullWidth('.history-page')
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
    await fullWidth('.purchase-layout')
    await fullWidth('.purchase-inventory')
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Data Master', exact: true }).click()
    await fullWidth('.masters-page')
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await nav.getByRole('button', { name: 'Perangkat', exact: true }).click()
    await fullWidth('.pos-view-content > .mx-auto')
    // Workspace width must not stretch focused forms/dialogs to the monitor width.
    await nav.getByRole('button', { name: 'Penjualan', exact: true }).click()
    await page.getByRole('button', { name: /^Bayar/ }).click()
    const dialog = (await page.getByRole('dialog').boundingBox())!
    expect(dialog.width).toBeLessThanOrEqual(720)
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(viewport.height)
  })
}

test('resize layar mempertahankan rasio panel dan keranjang serta akses produk terakhir', async ({
  page,
}) => {
  await page.setViewportSize({ width: 2560, height: 1440 })
  await mockAPI(page, 'PEMILIK', false, '10', 500)
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  const divider = page.getByRole('separator', { name: 'Atur lebar daftar belanja' })
  await divider.focus()
  await page.keyboard.press('Home')
  await expect(divider).toHaveAttribute('aria-valuenow', '20')
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect
    .poll(async () => Number(await divider.getAttribute('aria-valuenow')))
    .toBeGreaterThan(20)
  await page.setViewportSize({ width: 3840, height: 2160 })
  await expect(divider).toHaveAttribute('aria-valuenow', '20')
  await expect(page.getByLabel('Jumlah Beras Ramos', { exact: true })).toHaveValue('1')
  const space = page.locator('.sale-virtual-space')
  for (
    let attempt = 0;
    attempt < 12 && Number(await space.getAttribute('data-loaded-count')) < 500;
    attempt++
  ) {
    const previous = Number(await space.getAttribute('data-loaded-count'))
    await page.locator('.sale-virtual-catalog').evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect
      .poll(async () => Number(await space.getAttribute('data-loaded-count')))
      .toBeGreaterThan(previous)
  }
  await page.locator('.sale-virtual-catalog').evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await expect(
    page.getByRole('button', { name: 'Tambah Produk Uji 500 ke keranjang', exact: true }),
  ).toBeVisible()
  expect(await page.locator('.sale-product').count()).toBeLessThan(500)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/wide-sales-resized.png' })
})

test('4275 produk tetap membuka daftar dengan maksimal 50 baris', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAPI(page, 'PEMILIK', false, '10', 4275)
  await expect(page.locator('.sale-virtual-space')).toHaveAttribute('data-loaded-count', '50')
  await expect.poll(() => page.locator('.sale-product').count()).toBeLessThan(50)
  const nav = page.getByRole('navigation', { name: 'Menu utama' })
  await nav.getByRole('button', { name: 'Produk', exact: true }).click()
  await expect(page.locator('.product-table-row')).toHaveCount(50)
  await expect(
    page.getByText('50 produk ditampilkan · gulir untuk lainnya', { exact: true }),
  ).toBeVisible()
  await page.getByLabel('Cari daftar produk', { exact: true }).fill('TEST-4275')
  await expect(page.locator('.product-table-row')).toHaveCount(1)
  await expect(page.locator('.product-table-row')).toContainText('Produk Uji 4275')
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByLabel('Menu lainnya', { exact: true }).click()
  await nav.getByRole('button', { name: 'Pembelian', exact: true }).click()
  await expect(page.locator('.purchase-products > button')).toHaveCount(50)
  await expect(page.locator('.stock-list-row')).toHaveCount(50)
  await page.getByLabel('Cari atau scan produk pembelian', { exact: true }).fill('TEST-4275')
  await expect(page.locator('.purchase-products > button')).toHaveCount(1)
  await expect(page.locator('.purchase-products > button')).toContainText('Produk Uji 4275')
})

test.describe('mobile sales workspace scroll', () => {
  test.use({ hasTouch: true })

  for (const width of [320, 390, 768]) {
    test(`scroll produk dan keranjang menyisakan tab di atas ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await mockAPI(page, 'PEMILIK', false, '10', 125)
      const tabs = page.getByRole('tablist', { name: 'Bagian penjualan' })
      const catalog = page.locator('.sale-virtual-catalog')
      const wheelInside = async (selector: string, delta: number) => {
        const bounds = (await page.locator(selector).boundingBox())!
        const y = Math.min(690, bounds.y + Math.min(55, bounds.height / 2))
        await page.mouse.move(bounds.x + bounds.width / 2, y)
        await page.mouse.wheel(0, delta)
      }
      await page.evaluate(() => scrollTo(0, 0))
      await catalog.evaluate((node) => {
        node.scrollTop = 0
      })
      expect((await tabs.boundingBox())!.y).toBeGreaterThan(100)
      await wheelInside('.sale-virtual-catalog', 1000)
      await expect.poll(async () => Math.round((await tabs.boundingBox())!.y)).toBe(0)
      expect(
        await page.locator('.pos-topbar').evaluate((node) => node.getBoundingClientRect().bottom),
      ).toBeLessThanOrEqual(1)
      await expect.poll(() => catalog.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
      const stickySearch = (await page.locator('.sale-search-area').boundingBox())!
      const panelInset = await page
        .locator('.sale-layout')
        .evaluate((node) => parseFloat(getComputedStyle(node).paddingTop) + 1)
      expect(Math.abs(stickySearch.y - (await tabs.boundingBox())!.height)).toBeLessThanOrEqual(
        panelInset,
      )
      await wheelInside('.sale-virtual-catalog', 600)
      await expect.poll(async () => Math.round((await tabs.boundingBox())!.y)).toBe(0)

      const search = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
      for (let id = 2; id <= 15; id++) {
        await search.fill(`TEST-${id}`)
        await search.press('Enter')
      }
      await tabs.getByRole('tab', { name: /Keranjang/ }).click()
      await page.locator('.sale-cart-body').evaluate((node) => {
        node.scrollTop = 0
      })
      await page.evaluate(() => scrollTo(0, 0))
      expect((await tabs.boundingBox())!.y).toBeGreaterThan(100)
      await wheelInside('.sale-cart-body', 1000)
      await expect.poll(async () => Math.round((await tabs.boundingBox())!.y)).toBe(0)
      await expect
        .poll(() => page.locator('.sale-cart-body').evaluate((node) => node.scrollTop))
        .toBeGreaterThan(0)
      await expect(page.getByRole('button', { name: /Bayar/ })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await page.screenshot({ path: `test-results/mobile-sales-cart-pinned-${width}.png` })
      await tabs.getByRole('tab', { name: 'Produk', exact: true }).click()
      await expect.poll(async () => Math.round((await tabs.boundingBox())!.y)).toBe(0)
      await expect(search).toBeInViewport()
      await page.screenshot({ path: `test-results/mobile-sales-products-pinned-${width}.png` })
    })
  }

  test('satu swipe sentuh menaikkan header lalu melanjutkan scroll produk', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 720 })
    await mockAPI(page, 'PEMILIK', false, '10', 125)
    await page.evaluate(() => scrollTo(0, 0))
    const bounds = (await page.locator('.sale-virtual-catalog').boundingBox())!
    const session = await context.newCDPSession(page)
    const x = Math.round(bounds.x + bounds.width / 2),
      y = Math.min(685, Math.round(bounds.y + 70))
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let distance = 30; distance <= 390; distance += 30) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - distance }],
      })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect
      .poll(async () =>
        Math.round(
          (await page.getByRole('tablist', { name: 'Bagian penjualan' }).boundingBox())!.y,
        ),
      )
      .toBe(0)
    await expect
      .poll(() => page.locator('.sale-virtual-catalog').evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0)
    await session.detach()
  })
})

for (const width of [390, 1440]) {
  test(`hover produk tetap mengikuti mouse setelah klik tanpa sorotan ganda ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockAPI(page, 'PEMILIK', false, '10', 3)
    const cards = page.locator('.sale-product')
    const first = cards.nth(0)
    const second = cards.nth(1)
    const third = cards.nth(2)
    const selected = page.locator('.sale-product[data-highlighted="true"]')
    const expectSelected = async (index: number) => {
      await expect(selected).toHaveCount(1)
      await expect(cards.nth(index)).toHaveAttribute('data-highlighted', 'true')
      const color = await cards
        .nth(index)
        .evaluate((node) => getComputedStyle(node).backgroundColor)
      await expect
        .poll(() =>
          cards.evaluateAll(
            (nodes, color) =>
              nodes.filter((node) => getComputedStyle(node).backgroundColor === color).length,
            color,
          ),
        )
        .toBe(1)
    }
    await first.hover()
    await expectSelected(0)
    await second.hover()
    await expectSelected(1)
    await second.click()
    await expect(page.getByLabel('Jumlah Produk Uji 2', { exact: true })).toHaveValue('1')
    await expectSelected(1)
    await third.hover()
    await expectSelected(2)
    await third.click()
    await expectSelected(2)
    // A stationary mouse must not override keyboard navigation after clicking.
    const search = page.getByLabel('Cari atau scan produk penjualan', { exact: true })
    await expect(search).toBeFocused()
    await search.press('ArrowDown')
    await expectSelected(1)
    await search.press('Enter')
    await expect(page.getByLabel('Jumlah Produk Uji 2', { exact: true })).toHaveValue('2')
    await first.hover()
    await expectSelected(0)
  })
}

test.describe('pilihan produk mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('tap produk di awal daftar hanya menyorot satu kartu', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockAPI(page)
    const base = {
      sku: 'BR-001',
      barcode: null,
      harga_jual: '10000',
      stok_minimum: '0',
      kategori_id: 1,
      satuan_id: 1,
      aktif: true,
    }
    await page.route('http://api.test/api/v1/master-data', (route) =>
      route.fulfill({
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:3007',
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'authorization,content-type',
        },
        json: {
          data: {
            version: '2',
            categories: [{ id: 1, nama: 'Sembako' }],
            units: [{ id: 1, nama: 'pcs' }],
            payments: [
              {
                id: 1,
                nama: 'Tunai',
                jenis: 'CASH',
                aktif: true,
                untuk_penjualan: true,
                tarif_persen: '0',
                tarif_tetap: '0',
                penanggung_biaya: 'TOKO',
              },
            ],
            sources: [],
          },
        },
      }),
    )
    await page.route('http://api.test/api/v1/katalog/produk?**', (route) =>
      route.fulfill({
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:3007',
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'authorization,content-type',
        },
        json: {
          data: catalogFixture(
            [
              { ...base, id: 1, nama: 'Beras Ramos' },
              { ...base, id: 2, sku: 'MG-002', nama: 'Minyak Goreng' },
            ],
            new URL(route.request().url()).searchParams,
            '2',
          ),
        },
      }),
    )
    await page.reload()
    const cards = page.locator('.sale-product')
    await expect(cards).toHaveCount(2)
    const first = cards.nth(0)
    await expect(first).toHaveAttribute('data-highlighted', 'true')
    const selectionColor = await first.evaluate((node) => getComputedStyle(node).backgroundColor)
    const second = page.getByRole('button', {
      name: 'Tambah Minyak Goreng ke keranjang',
      exact: true,
    })
    await page.getByLabel('Cari atau scan produk penjualan').focus()
    await second.tap()
    await expect(page.getByLabel('Jumlah Minyak Goreng', { exact: true })).toHaveValue('1')
    await expect(page.locator('.sale-product[data-highlighted="true"]')).toHaveCount(1)
    // Keep the effect on the tapped card, not on the first keyboard result.
    await expect(second).toHaveAttribute('data-highlighted', 'true')
    await expect(first).toHaveAttribute('data-highlighted', 'false')
    await expect(second).toHaveCSS('background-color', selectionColor)
    await expect(first).not.toHaveCSS('background-color', selectionColor)
    await second.tap()
    await expect(page.getByLabel('Jumlah Minyak Goreng', { exact: true })).toHaveValue('2')
    await expect(page.getByLabel('Jumlah Beras Ramos', { exact: true })).toHaveCount(0)
    await expect(second).toHaveAttribute('data-highlighted', 'true')
    await expect(first).toHaveAttribute('data-highlighted', 'false')
    await expect
      .poll(() =>
        cards.evaluateAll(
          (nodes) => new Set(nodes.map((node) => getComputedStyle(node).backgroundColor)).size,
        ),
      )
      .toBe(2)
    await first.tap()
    await expect(first).toHaveAttribute('data-highlighted', 'true')
    await expect(second).toHaveAttribute('data-highlighted', 'false')
    await second.tap()
    await expect(page.getByLabel('Jumlah Minyak Goreng', { exact: true })).toHaveValue('3')
    await expect(second).toHaveAttribute('data-highlighted', 'true')
    await expect(first).toHaveAttribute('data-highlighted', 'false')
    await page.locator('.sale-catalog').scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'test-results/catalog-selection-mobile.png' })
    const search = page.getByLabel('Cari atau scan produk penjualan')
    await search.focus()
    await search.press('ArrowUp')
    await expect(first).toHaveAttribute('data-highlighted', 'true')
    await expect(second).toHaveAttribute('data-highlighted', 'false')
    await search.press('ArrowDown')
    await expect(second).toHaveAttribute('data-highlighted', 'true')
    await search.press('Enter')
    await expect(page.getByLabel('Jumlah Minyak Goreng', { exact: true })).toHaveValue('4')
  })
})

test('access JWT kedaluwarsa saat bayar otomatis refresh lalu meneruskan transaksi sekali', async ({
  page,
}) => {
  const accepted = await mockAPI(page)
  let refreshes = 0
  await page.route('http://api.test/api/v1/auth/refresh', async (route) => {
    refreshes++
    await route.fulfill({
      headers: {
        'access-control-allow-origin': 'http://127.0.0.1:3007',
        'access-control-allow-credentials': 'true',
      },
      json: {
        data: {
          user: { id: 1, nama: 'Kasir Test', peran: 'PEMILIK' },
          access_token: 'test.jwt.signature',
          expires_at: new Date(Date.now() + 1800000).toISOString(),
          session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
        },
      },
    })
  })
  const attempts: unknown[] = []
  await page.route('http://api.test/api/v1/penjualan', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    attempts.push(route.request().postDataJSON())
    if (attempts.length === 1) {
      await route.fulfill({
        status: 401,
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:3007',
          'access-control-allow-credentials': 'true',
        },
        json: { error: { code: 'ACCESS_TOKEN_EXPIRED', message: 'Access token kedaluwarsa' } },
      })
    } else await route.fallback()
  })
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await page.getByRole('button', { name: /Bayar.*F8/ }).click()
  await page.getByRole('dialog').getByLabel('Print struk setelah pembayaran').uncheck()
  await page.getByLabel('Uang diterima').fill('20000')
  await page.getByRole('button', { name: 'Selesaikan Pembayaran' }).click()
  await expect(page.getByText('BILL-20261028-230000-1', { exact: true })).toBeVisible()
  expect(refreshes).toBe(1)
  expect(attempts).toHaveLength(2)
  expect(attempts[0]).toEqual(attempts[1])
  expect(accepted.filter((call) => call.path === '/penjualan')).toHaveLength(1)
  await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
})

test('reload dengan access token habis memulihkan sesi dan menjaga keranjang', async ({ page }) => {
  await mockAPI(page)
  let refreshes = 0
  await page.route('http://api.test/api/v1/auth/refresh', async (route) => {
    refreshes++
    await route.fulfill({
      headers: {
        'access-control-allow-origin': 'http://127.0.0.1:3007',
        'access-control-allow-credentials': 'true',
      },
      json: {
        data: {
          user: { id: 1, nama: 'Kasir Test', peran: 'PEMILIK' },
          access_token: 'test.jwt.signature',
          expires_at: new Date(Date.now() + 1800000).toISOString(),
          session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
        },
      },
    })
  })
  await page.getByRole('button', { name: 'Tambah Beras Ramos ke keranjang', exact: true }).click()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  await page.evaluate(() => {
    const stored = JSON.parse(sessionStorage.getItem('toko:login')!)
    stored.expires_at = new Date(Date.now() - 1000).toISOString()
    sessionStorage.setItem('toko:login', JSON.stringify(stored))
  })
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
  await expect(page.getByLabel('Jumlah Beras Ramos')).toHaveValue('1')
  expect(refreshes).toBe(1)
})

test('dua tab menserialisasi refresh dan logout berlaku pada keduanya', async ({
  page,
  context,
}) => {
  await mockAPI(page)
  const second = await context.newPage()
  await mockAPI(second, 'PEMILIK', false, '10', 1, false)
  let active = 0,
    maximum = 0,
    refreshes = 0
  for (const tab of [page, second]) {
    await tab.route('http://api.test/api/v1/auth/refresh', async (route) => {
      active++
      refreshes++
      maximum = Math.max(maximum, active)
      await new Promise((resolve) => setTimeout(resolve, 80))
      await route.fulfill({
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:3007',
          'access-control-allow-credentials': 'true',
        },
        json: {
          data: {
            user: { id: 1, nama: 'Kasir Test', peran: 'PEMILIK' },
            access_token: 'test.jwt.signature',
            expires_at: new Date(Date.now() + 1800000).toISOString(),
            session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
          },
        },
      })
      active--
    })
  }
  await second.goto('/')
  await expect(second.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
  refreshes = 0
  maximum = 0
  for (const tab of [page, second]) {
    await tab.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('toko:login')!)
      session.expires_at = new Date(Date.now() - 1000).toISOString()
      sessionStorage.setItem('toko:login', JSON.stringify(session))
    })
  }
  await Promise.all([page.reload(), second.reload()])
  await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
  await expect(second.getByRole('navigation', { name: 'Menu utama' })).toBeVisible()
  expect(refreshes).toBe(2)
  expect(maximum).toBe(1)
  await page.getByLabel('Menu lainnya', { exact: true }).click()
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page.getByLabel('Username', { exact: true })).toBeVisible()
  await expect(second.getByLabel('Username', { exact: true })).toBeVisible()
})
