'use client'

import { useEffect, useState } from 'react'
import { Pencil, Plus, RefreshCw, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BusyButton } from '@/components/ui/busy-button'
import { ResponsivePanel } from '@/components/ui/responsive-panel'
import { all, api, logout, message } from '@/lib/api'
import { useNotice } from '@/lib/use-notice'
import type { User } from '@/lib/types'
import { ErrorBox, Field, inputClass, Panel } from './common'

type Account = User & { aktif: boolean }
const empty = {
  nama: '',
  username: '',
  password: '',
  confirmation: '',
  peran: 'KASIR' as User['peran'],
}

export function UsersMaster({
  currentUserId,
  onProfileUpdated,
}: {
  currentUserId: number
  onProfileUpdated: (profile: User) => void
}) {
  const [rows, setRows] = useState<Account[]>([])
  const [form, setForm] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [notice, setNotice] = useNotice()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const ownAccount = editing?.id === currentUserId
  const passwordLabel = editing ? 'Password baru' : 'Password'
  async function load() {
    setLoading(true)
    setListError('')
    try {
      setRows(await all<Account>('/pengguna'))
    } catch (err) {
      setListError(message(err))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  function focusEditor(account: Account | null) {
    setEditing(account)
    setForm(
      account
        ? { ...empty, nama: account.nama, username: account.username ?? '', peran: account.peran }
        : empty,
    )
    setError('')
    setOpen(true)
  }
  const filtered = rows.filter((row) =>
    `${row.nama} ${row.username} ${row.peran}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="users-layout">
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-xl border bg-accent p-3 text-sm text-accent-foreground"
        >
          {notice}
        </p>
      )}
      <ResponsivePanel
        open={open}
        busy={busy}
        title={editing ? 'Edit Pengguna' : 'Tambah Pengguna'}
        onClose={() => setOpen(false)}
      >
        <ErrorBox>{error}</ErrorBox>
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy) return
            setError('')
            setNotice('')
            const nama = form.nama.trim()
            if (!nama || Array.from(nama).length > 100) {
              setError('Nama wajib diisi, maksimal 100 karakter.')
              return
            }
            if (!editing || form.password) {
              const size = new TextEncoder().encode(form.password).length
              if (size < 8 || size > 72) {
                setError('Password harus 8–72 byte.')
                return
              }
            }
            if (form.password !== form.confirmation) {
              setError('Konfirmasi password belum sesuai.')
              return
            }
            setBusy(true)
            try {
              const saved = await api<Account>(
                editing ? `/pengguna/${editing.id}` : '/pengguna',
                editing ? 'PUT' : 'POST',
                {
                  nama,
                  username: form.username.trim(),
                  peran: form.peran,
                  ...(!editing || form.password ? { password: form.password } : {}),
                },
              )
              if (editing) {
                setRows((previous) => previous.map((row) => (row.id === saved.id ? saved : row)))
                setNotice(`Pengguna ${saved.nama} berhasil diperbarui.`)
              } else {
                setRows((previous) => [saved, ...previous])
                setQuery('')
                setNotice(
                  `Pengguna ${saved.nama} berhasil ditambahkan. Akun sudah bisa digunakan untuk masuk.`,
                )
              }
              setForm(empty)
              setOpen(false)
              if (ownAccount) {
                if (form.password) {
                  // The update already revoked the sessions. Logout also clears browser state.
                  await logout().catch(() => {})
                } else {
                  onProfileUpdated(saved)
                }
              }
            } catch (err) {
              setError(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <Field
              label="Nama pengguna"
              value={form.nama}
              onChange={(nama) => setForm({ ...form, nama })}
              required
            />
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Username
              <input
                aria-label="Username"
                className={inputClass}
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                required
                minLength={3}
                maxLength={50}
                pattern="[a-zA-Z0-9_.\-]{3,50}"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
              />
              <span className="text-xs font-normal text-muted-foreground">
                3–50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {passwordLabel}
              <input
                aria-label={passwordLabel}
                className={inputClass}
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required={!editing}
                autoComplete="new-password"
              />
              <span className="text-xs font-normal text-muted-foreground">
                {editing
                  ? 'Kosongkan untuk memakai password lama. Jika diganti, akun harus masuk ulang di semua perangkat.'
                  : 'Password harus 8–72 byte.'}
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Konfirmasi password
              <input
                className={inputClass}
                type="password"
                value={form.confirmation}
                onChange={(event) => setForm({ ...form, confirmation: event.target.value })}
                required={!editing || Boolean(form.password)}
                autoComplete="new-password"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Role
              <select
                aria-label="Role"
                className={inputClass}
                value={form.peran}
                disabled={ownAccount}
                onChange={(event) =>
                  setForm({ ...form, peran: event.target.value as User['peran'] })
                }
                aria-describedby="user-role-description"
              >
                <option value="KASIR">Kasir</option>
                <option value="PEMILIK">Pemilik</option>
              </select>
            </label>
            <p
              id="user-role-description"
              className="rounded-xl bg-muted p-3 text-sm text-muted-foreground"
            >
              {ownAccount
                ? 'Role akun sendiri terkunci.'
                : form.peran === 'PEMILIK'
                  ? 'Pemilik memiliki akses penuh, termasuk mengelola pengguna, data master, dan pembelian.'
                  : 'Kasir dapat melayani penjualan dan melihat riwayat, tanpa mengelola pengguna atau data master.'}
            </p>
            <BusyButton type="submit" className="h-12 w-full" busy={busy}>
              {editing ? <Pencil /> : <Plus />}
              {editing ? 'Simpan Perubahan' : 'Simpan Pengguna'}
            </BusyButton>
          </fieldset>
        </form>
      </ResponsivePanel>
      <div className="master-list">
        <div className="master-list-toolbar">
          <Button onClick={() => focusEditor(null)}>
            <Plus aria-hidden="true" />
            Tambah Pengguna
          </Button>
        </div>
        <Panel title="Daftar Pengguna" subtitle="Akun yang terdaftar di toko.">
          <div className="mb-4 flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field label="Cari pengguna" value={query} onChange={setQuery} />
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-12"
              aria-label="Muat ulang pengguna"
              disabled={loading || busy}
              onClick={() => void load()}
            >
              <RefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
          </div>
          <ErrorBox>{listError}</ErrorBox>
          {loading ? (
            <p role="status" className="py-6 text-center text-sm text-muted-foreground">
              Memuat pengguna…
            </p>
          ) : (
            <div className="divide-y">
              {filtered.map((row) => (
                <div key={row.id} className="master-row user-row flex items-center gap-3 py-4">
                  <div className="user-avatar">
                    <Users aria-hidden="true" />
                  </div>
                  <div className="flex-1">
                    <strong>{row.nama}</strong>
                    <p className="text-sm text-muted-foreground">@{row.username}</p>
                    {!row.aktif && <p className="text-xs text-muted-foreground">Nonaktif</p>}
                  </div>
                  <span className="user-role" data-owner={row.peran === 'PEMILIK'}>
                    {row.peran === 'PEMILIK' ? 'Pemilik' : 'Kasir'}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Edit pengguna @${row.username}`}
                    onClick={() => focusEditor(row)}
                  >
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                </div>
              ))}
              {!filtered.length && !listError && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {query ? 'Pengguna tidak ditemukan.' : 'Belum ada pengguna.'}
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
