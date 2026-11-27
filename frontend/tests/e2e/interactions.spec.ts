import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  const user = { id: 1, nama: 'Pemilik', username: 'pemilik', peran: 'PEMILIK' }
  const sources = [{ id: 1, nama: 'Toko Makmur', jenis: 'TOKO', aktif: true }]
  const calls: { path: string; body: Record<string, unknown> }[] = []
  let release = () => {}
  let gate: Promise<void> | null = null
  let fail = false
  const cors = {
    'access-control-allow-origin': 'http://127.0.0.1:3007',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  }
  await page.route('http://api.test/api/v1/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace('/api/v1', '')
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
    let data: unknown = []
    if (path.startsWith('/sumber-pembelian') && request.method() !== 'GET') {
      const body = request.postDataJSON()
      calls.push({ path, body })
      await gate
      if (fail) {
        fail = false
        await route.fulfill({
          status: 500,
          headers: cors,
          json: { error: { message: 'Gagal menyimpan, coba lagi.' } },
        })
        return
      }
      if (request.method() === 'POST') sources.push({ id: sources.length + 1, ...body })
      else Object.assign(sources[0], body)
      data = sources.at(-1)
    } else if (path === '/setup') data = { initialized: true, registration_open: false }
    else if (path === '/auth/login')
      data = {
        user,
        access_token: 'test.jwt.signature',
        expires_at: new Date(Date.now() + 1800000).toISOString(),
        session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
      }
    else if (path === '/me') data = user
    else if (path === '/master-data')
      data = { version: String(calls.length + 1), categories: [], units: [], payments: [], sources }
    else if (path === '/katalog/produk')
      data = { items: [], has_next: false, next_cursor: null, version: String(calls.length + 1) }
    else if (path === '/master-data/version') data = { version: String(calls.length + 1) }
    await route.fulfill({ headers: cors, json: { data } })
  })
  await page.goto('/?toko=1#source-editor')
  await page.getByLabel('Username', { exact: true }).fill('pemilik')
  await page.getByLabel('Password', { exact: true }).fill('password')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.getByLabel('Menu lainnya', { exact: true }).click()
  await page.getByRole('button', { name: 'Data Master', exact: true }).click()
  await page.getByRole('button', { name: 'Tempat Beli / Sales', exact: true }).click()
  return {
    calls,
    hold: () => {
      gate = new Promise<void>((resolve) => {
        release = resolve
      })
      return () => release()
    },
    failNext: () => {
      fail = true
    },
  }
}

for (const width of [390, 1440]) {
  test(`panel sumber responsif, URL bersih, dropdown dan loading ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const api = await setup(page)
    await expect(page).toHaveURL(/\?toko=1$/)
    await page
      .getByRole('button', { name: 'Edit Toko Makmur', exact: true })
      .getByText('Toko Makmur', { exact: true })
      .click()
    const panel = page.getByRole('dialog', { name: 'Edit Tempat Beli / Sales', exact: true })
    await expect(panel).toBeVisible()
    await expect
      .poll(() => panel.evaluate((node) => Math.round(node.getBoundingClientRect().bottom)))
      .toBeLessThanOrEqual(844)
    if (width < 768) {
      await expect
        .poll(() => panel.evaluate((node) => Math.round(node.getBoundingClientRect().bottom)))
        .toBe(844)
      expect((await panel.boundingBox())!.x).toBe(0)
      expect(await panel.evaluate((node) => getComputedStyle(node).animationName)).toBe(
        'ui-sheet-in',
      )
    } else {
      expect((await panel.boundingBox())!.width).toBeLessThan(800)
      expect(await panel.evaluate((node) => getComputedStyle(node).animationName)).toBe(
        'ui-modal-in',
      )
    }
    const trigger = panel.getByRole('button', { name: 'Jenis', exact: true })
    await trigger.click()
    await expect(panel.getByRole('listbox')).toBeVisible()
    await panel.getByRole('heading').click()
    await expect(panel.getByRole('listbox')).toHaveCount(0)
    await expect(trigger).not.toBeFocused()
    await trigger.click()
    await panel.getByRole('option', { name: 'Sales datang ke toko', exact: true }).click()
    await expect(trigger).not.toBeFocused()
    await panel.getByLabel('Nama tempat beli / sales', { exact: true }).fill('Sales Baru')
    const release = api.hold()
    try {
      await panel.getByRole('button', { name: 'Simpan Sumber Pembelian', exact: true }).click()
      const saving = panel.getByRole('button', { name: 'Menyimpan…', exact: true })
      await expect(saving).toBeDisabled()
      await expect(saving).toHaveAttribute('aria-busy', 'true')
      await expect(saving.locator('.ui-spinner')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel).toBeVisible()
      expect(api.calls).toHaveLength(1)
    } finally {
      release()
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('tersimpan')
    await expect(page.getByRole('button', { name: 'Edit Sales Baru', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Tambah Tempat Beli / Sales', exact: true }).click()
    await expect(page.getByLabel('Nama tempat beli / sales', { exact: true })).toHaveValue('')
    await page.mouse.click(4, 4)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const add = page.getByRole('button', { name: 'Tambah Tempat Beli / Sales', exact: true })
    await expect(add).toBeFocused()
    await page.getByRole('heading', { name: 'Daftar Tempat Beli / Sales', exact: true }).click()
    await expect(add).not.toBeFocused()
    await expect(page).toHaveURL(/\?toko=1$/)
  })
}

test('panel mempertahankan isian saat error dan konfirmasi tutup, mendukung reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const api = await setup(page)
  await page.getByRole('button', { name: 'Tambah Tempat Beli / Sales', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Tambah Tempat Beli / Sales' })
  expect(await panel.evaluate((node) => getComputedStyle(node).animationName)).toBe('none')
  await panel.getByLabel('Nama tempat beli / sales', { exact: true }).fill('Draft Supplier')
  api.failNext()
  await panel.getByRole('button', { name: 'Simpan Sumber Pembelian', exact: true }).click()
  await expect(panel.getByRole('alert')).toContainText('Gagal menyimpan')
  await expect(panel.getByLabel('Nama tempat beli / sales', { exact: true })).toHaveValue(
    'Draft Supplier',
  )
  const confirmation = page.getByRole('dialog', { name: 'Tutup panel?' })
  await page.keyboard.press('Escape')
  await expect(confirmation.locator('.ui-dialog-actions')).toHaveCSS('justify-content', 'flex-end')
  await expect(confirmation.getByRole('button', { name: 'Batal', exact: true })).toBeFocused()
  await confirmation.getByRole('button', { name: 'Batal', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await confirmation.getByRole('button', { name: 'Buang isian' }).click()
  await expect(panel).toHaveCount(0)
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
})

for (const width of [390, 1440]) {
  test(`tab utama tetap dapat digunakan saat halaman digulir ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await setup(page)
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    const bar = nav.locator('.pos-primary-nav')
    const brand = page.locator('.pos-brand')
    const controls = nav.locator('.pos-operating-session')
    const tabs = ['Produk', 'Riwayat', 'Rencana Belanja', 'Penjualan']
    const originalLeft = (await bar.boundingBox())!.x
    // Give the fixture enough content to scroll even when the lists are empty.
    await page.locator('.pos-view-content').evaluate((node) => {
      node.style.minHeight = '1600px'
    })
    for (const title of tabs.slice(0, -1)) {
      await nav.getByRole('button', { name: title, exact: true }).click()
      await page.evaluate(() => scrollTo(0, 500))
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
      await expect(bar).toHaveCSS('position', 'fixed')
      await expect(bar).toHaveCSS('top', '8px')
      await expect(brand).not.toBeInViewport()
      await expect(controls).not.toBeInViewport()
      if (width < 1024) {
        await expect(bar).toHaveCSS('animation-name', 'none')
        expect((await bar.boundingBox())!.x).toBeCloseTo(originalLeft)
      } else {
        await expect(bar).toHaveCSS('animation-name', 'pos-center-navigation')
        await expect
          .poll(async () => {
            const bounds = (await bar.boundingBox())!
            return Math.abs(bounds.x + bounds.width / 2 - width / 2)
          })
          .toBeLessThan(1)
      }
      await expect(nav.getByRole('button', { name: title, exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      )
      for (const tab of tabs) {
        const button = nav.getByRole('button', { name: tab, exact: true })
        await expect(button).toBeInViewport({ ratio: 1 })
        await button.click({ trial: true })
      }
    }
    if (width >= 1024) {
      const wide = (await bar.boundingBox())!.width
      await page.setViewportSize({ width: 1100, height: 700 })
      await expect.poll(async () => (await bar.boundingBox())!.width).toBeLessThan(wide)
      await expect
        .poll(async () => {
          const bounds = (await bar.boundingBox())!
          return Math.abs(bounds.x + bounds.width / 2 - 550)
        })
        .toBeLessThan(1)
    }
    await page.evaluate(() => scrollTo(0, 0))
    await expect(bar).toHaveCSS('position', 'static')
    await expect(brand).toBeInViewport()
    await page.evaluate(() => scrollTo(0, 500))
    await expect(bar).toHaveCSS('position', 'fixed')
    await nav.getByRole('button', { name: 'Penjualan', exact: true }).click()
    await expect(nav.getByRole('button', { name: 'Penjualan', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
}

for (const scale of [1, 1.5, 2, 2.5]) {
  test(`label tab utama tetap utuh saat digulir pada skala ${scale}×`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.addInitScript(
      (value) => localStorage.setItem('toko:font-scale', String(value)),
      scale,
    )
    await setup(page)
    await page.locator('.pos-view-content').evaluate((node) => {
      node.style.minHeight = '1600px'
    })
    const nav = page.getByRole('navigation', { name: 'Menu utama' })
    const bar = nav.locator('.pos-primary-nav')
    const tabs = ['Penjualan', 'Produk', 'Riwayat', 'Rencana Belanja'].map((name) =>
      nav.getByRole('button', { name, exact: true }),
    )
    await tabs[1].click()
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await expect(bar).toHaveCSS('position', 'fixed')

    for (const width of [320, 390, 1440, 1920]) {
      await page.setViewportSize({ width, height: 720 })
      await expect(bar).toHaveCSS('position', 'fixed')
      await expect
        .poll(async () => {
          const bounds = (await bar.boundingBox())!
          const slot = (await nav.locator('.pos-primary-nav-slot').boundingBox())!
          return Math.abs(bounds.width - slot.width)
        })
        .toBeLessThan(1)
      for (const tab of tabs) {
        await expect(tab).toBeInViewport({ ratio: 1 })
        expect(
          await tab.evaluate((button) => {
            const label = button.querySelector<HTMLElement>('.pos-primary-nav-label')!
            const textBounds = label.getBoundingClientRect()
            const buttonBounds = button.getBoundingClientRect()
            return (
              getComputedStyle(label).whiteSpace === 'nowrap' &&
              textBounds.left >= buttonBounds.left &&
              textBounds.right <= buttonBounds.right &&
              label.scrollWidth <= label.clientWidth + 1
            )
          }),
        ).toBe(true)
      }
      const compact = await bar.evaluate(
        (element) =>
          element.querySelector('.pos-primary-nav-links')!.getBoundingClientRect().width <
          25 * parseFloat(getComputedStyle(element).fontSize),
      )
      const rows = await Promise.all(tabs.map(async (tab) => (await tab.boundingBox())!.y))
      expect(rows[1]).toBeCloseTo(rows[0])
      expect(rows[3]).toBeCloseTo(rows[2])
      if (scale > 1 && compact) expect(rows[2]).toBeGreaterThan(rows[0])
      else expect(rows[2]).toBeCloseTo(rows[0])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      const bounds = (await bar.boundingBox())!
      const bottom = bounds.y + bounds.height
      await expect
        .poll(() =>
          page
            .locator('.product-search-bar')
            .evaluate((toolbar) => parseFloat(getComputedStyle(toolbar).top)),
        )
        .toBeGreaterThanOrEqual(bottom + 8)
    }

    await tabs[0].focus()
    await page.keyboard.press('Tab')
    await expect(tabs[1]).toBeFocused()
    for (const tab of tabs.slice(2)) {
      await tab.click()
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      await expect(tab).toHaveAttribute('aria-current', 'page')
      await expect(bar).toHaveCSS('position', 'fixed')
    }
  })
}

for (const width of [390, 1440]) {
  test(`pengaturan perangkat diedit melalui panel dan tersimpan lokal ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await setup(page)
    await page.getByLabel('Menu lainnya', { exact: true }).click()
    await page.getByRole('button', { name: 'Perangkat', exact: true }).click()
    await page.getByRole('button', { name: 'Edit identitas struk', exact: true }).click()
    const panel = page.getByRole('dialog', { name: 'Edit identitas struk', exact: true })
    await panel.getByLabel('Nama toko', { exact: true }).fill('Toko Baru')
    await panel.getByRole('button', { name: 'Simpan pengaturan', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Toko Baru', exact: true })).toBeVisible()
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('toko:devices')!).storeName),
    ).toBe('Toko Baru')
    await page.getByRole('button', { name: 'Edit perangkat', exact: true }).click()
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Cara cetak', exact: true }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}

test('notifikasi yang sama memulai ulang durasi 5 detik dari pemberitahuan terbaru', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setup(page)
  await page.getByLabel('Menu lainnya', { exact: true }).click()
  await page.getByRole('button', { name: 'Perangkat', exact: true }).click()
  await page.clock.install({ time: new Date('2026-11-10T03:00:00Z') })
  await page.clock.pauseAt(new Date('2026-11-10T03:00:01Z'))
  await page.getByRole('button', { name: 'Edit perangkat', exact: true }).click()
  await page.getByRole('button', { name: 'Simpan pengaturan', exact: true }).click()
  await page.clock.runFor(0)
  const notice = page.getByRole('status').filter({ hasText: 'Pengaturan perangkat tersimpan.' })
  await expect(notice).toBeVisible()
  await page.clock.runFor(4000)
  await page.getByRole('button', { name: 'Edit perangkat', exact: true }).click()
  await page.getByRole('button', { name: 'Simpan pengaturan', exact: true }).click()
  await page.clock.runFor(0)
  await page.clock.runFor(4999)
  await expect(notice).toBeVisible()
  await page.clock.runFor(1)
  await expect(notice).toHaveCount(0)
})
