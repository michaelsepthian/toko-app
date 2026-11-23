import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, role = 'PEMILIK') {
  const calls: Record<string, unknown>[] = []
  const user = { id: 1, nama: 'Pemilik Toko', username: 'pemilik', peran: role, aktif: true }
  const users = [user]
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
    if (path === '/pengguna' && request.method() === 'POST') {
      const body = request.postDataJSON()
      calls.push(body)
      if (users.some((user) => user.username === body.username)) {
        await route.fulfill({
          status: 409,
          headers: cors,
          json: { error: { message: 'Username sudah digunakan' } },
        })
        return
      }
      const created = {
        id: users.length + 1,
        nama: body.nama,
        username: body.username,
        peran: body.peran,
        aktif: true,
      }
      users.push(created)
      await route.fulfill({ status: 201, headers: cors, json: { data: created } })
      return
    }
    const targetId = /^\/pengguna\/(\d+)$/.exec(path)?.[1]
    if (targetId && request.method() === 'PUT') {
      const body = request.postDataJSON()
      const username = body.username.toLowerCase()
      calls.push({ id: Number(targetId), ...body })
      const account = users.find((user) => user.id === Number(targetId))
      if (!account) {
        await route.fulfill({ status: 404, headers: cors, json: { error: {} } })
        return
      }
      if (users.some((user) => user.id !== account.id && user.username === username)) {
        await route.fulfill({
          status: 409,
          headers: cors,
          json: { error: { message: 'Username sudah digunakan' } },
        })
        return
      }
      account.nama = body.nama
      account.username = username
      account.peran = body.peran
      await route.fulfill({ headers: cors, json: { data: account } })
      return
    }
    const data =
      path === '/setup'
        ? { initialized: true, registration_open: false }
        : path === '/auth/login'
          ? {
              user,
              access_token: 'test.jwt.signature',
              expires_at: new Date(Date.now() + 1800000).toISOString(),
              session_expires_at: new Date(Date.now() + 17 * 3600000).toISOString(),
            }
          : path === '/me'
            ? user
            : path === '/master-data'
              ? { version: '1', categories: [], units: [], payments: [], sources: [] }
              : path === '/katalog/produk'
                ? { items: [], has_next: false, next_cursor: null, version: '1' }
                : path === '/master-data/version'
                  ? { version: '1' }
                  : path === '/pengguna'
                    ? users
                    : []
    await route.fulfill({ headers: cors, json: { data } })
  })
  await page.goto('/')
  await page.getByLabel('Username', { exact: true }).fill('pemilik')
  await page.getByLabel('Password', { exact: true }).fill('password-test')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.locator('.pos-more > summary').click()
  return calls
}

for (const mobile of [false, true]) {
  test(`pengguna: create roles, validation, themes ${mobile ? 'mobile' : 'desktop'}`, async ({
    page,
  }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 })
    const calls = await setup(page)
    await page.getByRole('button', { name: 'Data Master', exact: true }).click()
    await page.getByRole('button', { name: 'Pengguna', exact: true }).click()
    await expect(page.getByText('@pemilik', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Tambah Pengguna', exact: true }).click()
    await expect(page.getByLabel('Role', { exact: true })).toHaveValue('KASIR')
    await page.getByLabel('Nama pengguna', { exact: true }).fill('Rina Kasir')
    await page.getByLabel('Username', { exact: true }).fill('rina.kasir')
    await page.getByLabel('Password', { exact: true }).fill('password-test')
    await page.getByLabel('Konfirmasi password', { exact: true }).fill('different')
    await page.getByRole('button', { name: 'Simpan Pengguna', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Konfirmasi password' })).toBeVisible()
    expect(calls).toHaveLength(0)
    await page.getByLabel('Konfirmasi password', { exact: true }).fill('password-test')
    await page.getByRole('button', { name: 'Simpan Pengguna', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('berhasil ditambahkan')
    expect(calls[0]).toEqual({
      nama: 'Rina Kasir',
      username: 'rina.kasir',
      password: 'password-test',
      peran: 'KASIR',
    })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Tambah Pengguna', exact: true }).click()
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
    await page.getByLabel('Nama pengguna', { exact: true }).fill('Dewi Pemilik')
    await page.getByLabel('Username', { exact: true }).fill('pemilik')
    await page.getByLabel('Password', { exact: true }).fill('password-test')
    await page.getByLabel('Konfirmasi password', { exact: true }).fill('password-test')
    await page.getByLabel('Role', { exact: true }).selectOption('PEMILIK')
    await page.getByRole('button', { name: 'Simpan Pengguna', exact: true }).click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'Username sudah digunakan' }),
    ).toBeVisible()
    await expect(page.getByLabel('Nama pengguna', { exact: true })).toHaveValue('Dewi Pemilik')
    await page.getByLabel('Username', { exact: true }).fill('dewi.pemilik')
    await page.getByRole('button', { name: 'Simpan Pengguna', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('Dewi Pemilik')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(calls[2].peran).toBe('PEMILIK')
    await page.getByLabel('Cari pengguna', { exact: true }).fill('rina')
    await expect(page.getByText('@rina.kasir', { exact: true })).toBeVisible()
    await expect(page.getByText('@dewi.pemilik', { exact: true })).toHaveCount(0)
    await page.getByLabel('Cari pengguna', { exact: true }).fill('')
    await page.getByRole('button', { name: 'Edit pengguna @rina.kasir', exact: true }).click()
    const editor = page.getByRole('dialog', { name: 'Edit Pengguna' })
    await expect(editor.getByLabel('Nama pengguna')).toHaveValue('Rina Kasir')
    await expect(editor.getByLabel('Username', { exact: true })).toHaveValue('rina.kasir')
    await expect(editor.getByLabel('Role', { exact: true })).toHaveValue('KASIR')
    await expect(editor.getByLabel('Password baru', { exact: true })).toHaveValue('')
    await editor.getByLabel('Nama pengguna').fill('Rina Pemilik')
    await editor.getByLabel('Username', { exact: true }).fill('dewi.pemilik')
    await editor.getByLabel('Role', { exact: true }).selectOption('PEMILIK')
    await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
    await expect(editor.getByRole('alert')).toContainText('Username sudah digunakan')
    await expect(editor.getByLabel('Nama pengguna')).toHaveValue('Rina Pemilik')
    await editor.getByLabel('Username', { exact: true }).fill('rina.pemilik')
    await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
    await expect(page.getByRole('status')).toContainText('Rina Pemilik berhasil diperbarui')
    expect(calls.at(-1)).toEqual({
      id: 2,
      nama: 'Rina Pemilik',
      username: 'rina.pemilik',
      peran: 'PEMILIK',
    })
    await expect(page.getByText('@rina.pemilik', { exact: true })).toBeVisible()
    await expect(editor).toHaveCount(0)

    await page.getByRole('button', { name: 'Edit pengguna @rina.pemilik', exact: true }).click()
    await editor.getByLabel('Password baru', { exact: true }).fill('changed-password')
    await editor.getByLabel('Konfirmasi password').fill('wrong-password')
    const savedCount = calls.length
    await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
    await expect(editor.getByRole('alert')).toContainText('Konfirmasi password')
    expect(calls).toHaveLength(savedCount)
    await editor.getByLabel('Konfirmasi password').fill('changed-password')
    await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
    await expect(page.getByRole('status')).toContainText('Rina Pemilik berhasil diperbarui')
    expect(calls.at(-1)).toMatchObject({ id: 2, password: 'changed-password' })
    await expect(editor).toHaveCount(0)
    for (const theme of ['light', 'dark']) {
      await page.evaluate((theme) => {
        document.documentElement.classList.toggle('dark', theme === 'dark')
        localStorage.setItem('toko:theme', theme)
      }, theme)
      await page
        .getByRole('heading', { name: 'Daftar Pengguna', exact: true })
        .scrollIntoViewIfNeeded()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true)
      await page.screenshot({
        path: `test-results/users-${mobile ? 'mobile' : 'desktop'}-${theme}.png`,
        fullPage: true,
      })
    }
  })
}

test('pemilik dapat memperbarui profil sendiri dan masuk ulang setelah mengganti password', async ({
  page,
}) => {
  const calls = await setup(page)
  await page.getByRole('button', { name: 'Data Master', exact: true }).click()
  await page.getByRole('button', { name: 'Pengguna', exact: true }).click()
  await page.getByRole('button', { name: 'Edit pengguna @pemilik', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit Pengguna' })
  await expect(editor.getByLabel('Role', { exact: true })).toBeDisabled()
  await expect(editor.getByLabel('Role', { exact: true })).toHaveValue('PEMILIK')
  await editor.getByLabel('Nama pengguna').fill('   ')
  await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
  await expect(editor.getByRole('alert')).toContainText('Nama wajib diisi')
  expect(calls).toHaveLength(0)
  await editor.getByLabel('Nama pengguna').fill('Pemilik Baru')
  await editor.getByLabel('Username', { exact: true }).fill('Pemilik.Baru')
  await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
  await expect(page.getByText('@pemilik.baru', { exact: true })).toBeVisible()
  expect(calls[0]).toEqual({
    id: 1,
    nama: 'Pemilik Baru',
    username: 'Pemilik.Baru',
    peran: 'PEMILIK',
  })
  const menu = page.getByLabel('Menu lainnya', { exact: true })
  await menu.click()
  await expect(page.getByText('pemilik.baru · Pemilik', { exact: true })).toBeVisible()
  await menu.click()

  await page.getByRole('button', { name: 'Edit pengguna @pemilik.baru', exact: true }).click()
  await editor.getByLabel('Password baru', { exact: true }).fill('owner-new-password')
  await editor.getByLabel('Konfirmasi password').fill('owner-new-password')
  await editor.getByRole('button', { name: 'Simpan Perubahan' }).click()
  await expect(page.getByRole('heading', { name: 'Masuk', exact: true })).toBeVisible()
  expect(calls.at(-1)).toMatchObject({ id: 1, peran: 'PEMILIK', password: 'owner-new-password' })
})

test('kasir tidak melihat menu data master', async ({ page }) => {
  await setup(page, 'KASIR')
  await expect(page.getByRole('button', { name: 'Data Master', exact: true })).toHaveCount(0)
})
