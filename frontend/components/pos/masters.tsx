'use client'
import { useProductCatalog } from '@/lib/use-product-catalog'
import { CatalogStatus } from './catalog-status'
import { ProductSelect } from './product-select'
import { ProductLoading } from './product-loading'
import { SearchSelect } from './search-select'
import { UsersMaster } from './users-master'
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BusyButton } from '@/components/ui/busy-button'
import { ResponsivePanel } from '@/components/ui/responsive-panel'
import { api, message } from '@/lib/api'
import { useNotice } from '@/lib/use-notice'
import Decimal from 'decimal.js'
import type { Data, Payment, Source, User } from '@/lib/types'
import { money, validNumber } from '@/lib/pos'
import { ErrorBox, Field, inputClass, Panel, RupiahField } from './common'

type Props = { data: Data; refresh: () => Promise<void> }
export function Masters({
  data,
  refresh,
  currentUserId,
  onProfileUpdated,
}: Props & { currentUserId: number; onProfileUpdated: (profile: User) => void }) {
  const [tab, setTab] = useState('simple')
  return (
    <div className="masters-page mx-auto max-w-6xl space-y-5 p-5">
      <nav className="master-tabs flex flex-wrap gap-2" aria-label="Data master">
        {[
          ['simple', 'Kategori & Satuan'],
          ['sources', 'Tempat Beli / Sales'],
          ['payments', 'Metode Pembayaran'],
          ['users', 'Pengguna'],
        ].map(([key, label]) => (
          <Button
            key={key}
            aria-pressed={tab === key}
            variant={tab === key ? 'default' : 'outline'}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </nav>
      <div key={tab} className="ui-tab-content">
        {tab === 'simple' && (
          <div className="grid gap-5 md:grid-cols-2">
            <SimpleMaster kind="kategori" rows={data.categories} refresh={refresh} />
            <SimpleMaster kind="satuan" rows={data.units} refresh={refresh} />
          </div>
        )}
        {tab === 'sources' && <Sources data={data} refresh={refresh} />}
        {tab === 'payments' && <Payments data={data} refresh={refresh} />}
        {tab === 'users' && (
          <UsersMaster currentUserId={currentUserId} onProfileUpdated={onProfileUpdated} />
        )}
      </div>
    </div>
  )
}
function SimpleMaster({
  kind,
  rows,
  refresh,
}: {
  kind: string
  rows: { id: number; nama: string }[]
  refresh: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useNotice()
  return (
    <Panel title={kind === 'kategori' ? 'Kategori' : 'Satuan'}>
      {notice && (
        <p role="status" className="mb-3 text-sm text-primary">
          {notice}
        </p>
      )}
      <Button
        onClick={() => {
          setName('')
          setError('')
          setOpen(true)
        }}
      >
        <Plus />
        Tambah {kind}
      </Button>
      <ResponsivePanel
        open={open}
        busy={busy}
        title={`Tambah ${kind}`}
        onClose={() => setOpen(false)}
      >
        <ErrorBox>{error}</ErrorBox>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            setBusy(true)
            setError('')
            try {
              await api(`/${kind}`, 'POST', { nama: name })
              await refresh()
              setNotice(`${kind === 'kategori' ? 'Kategori' : 'Satuan'} ditambahkan.`)
              setOpen(false)
            } catch (err) {
              setError(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <Field label={`Nama ${kind}`} value={name} onChange={setName} required />
            <BusyButton type="submit" busy={busy}>
              Tambah {kind}
            </BusyButton>
          </fieldset>
        </form>
      </ResponsivePanel>
      <ul className="mt-4 divide-y">
        {rows.map((row) => (
          <li key={row.id} className="py-3">
            {row.nama}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
function Sources({ data, refresh }: Props) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useNotice()
  const empty = {
    nama: '',
    jenis: 'TOKO',
    nama_toko_perusahaan: '',
    nama_kontak: '',
    nomor_telepon: '',
    alamat: '',
    catatan: '',
    aktif: true,
  }
  const [form, setForm] = useState(empty)
  const [id, setID] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function edit(row: Source) {
    setError('')
    setOpen(true)
    setID(row.id)
    setForm({
      nama: row.nama,
      jenis: row.jenis,
      nama_toko_perusahaan: row.nama_toko_perusahaan ?? '',
      nama_kontak: row.nama_kontak ?? '',
      nomor_telepon: row.nomor_telepon ?? '',
      alamat: row.alamat ?? '',
      catatan: row.catatan ?? '',
      aktif: row.aktif,
    })
  }
  return (
    <div>
      {notice && (
        <p role="status" className="mb-3 text-sm text-primary">
          {notice}
        </p>
      )}
      <div className="master-list-toolbar">
        <Button
          onClick={() => {
            setID(null)
            setForm(empty)
            setError('')
            setOpen(true)
          }}
        >
          <Plus />
          Tambah Tempat Beli / Sales
        </Button>
      </div>
      <Panel title="Daftar Tempat Beli / Sales">
        <div className="divide-y">
          {data.sources.map((row) => (
            <button
              type="button"
              className="master-row-button"
              key={row.id}
              aria-label={`Edit ${row.nama}`}
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => edit(row)}
            >
              <span>
                <strong>{row.nama}</strong>
                <span className="block text-sm text-muted-foreground">
                  {row.jenis} · {row.nomor_telepon} {!row.aktif && '· Nonaktif'}
                </span>
              </span>
              <span className="text-sm text-primary">Edit</span>
            </button>
          ))}
        </div>
      </Panel>
      <ResponsivePanel
        open={open}
        busy={busy}
        title={id ? 'Edit Tempat Beli / Sales' : 'Tambah Tempat Beli / Sales'}
        onClose={() => setOpen(false)}
      >
        <ErrorBox>{error}</ErrorBox>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            setBusy(true)
            setError('')
            try {
              await api(`/sumber-pembelian${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', form)
              await refresh()
              setNotice('Tempat beli / sales tersimpan.')
              setOpen(false)
            } catch (err) {
              setError(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <Field
              label="Nama tempat beli / sales"
              value={form.nama}
              onChange={(nama) => setForm({ ...form, nama })}
              required
            />
            <div className="block text-sm font-semibold">
              <span>Jenis</span>
              <SearchSelect
                className={inputClass}
                value={form.jenis}
                onValueChange={(value) => setForm({ ...form, jenis: value })}
                aria-label="Jenis"
              >
                <option value="TOKO">Toko</option>
                <option value="SALES">Sales datang ke toko</option>
              </SearchSelect>
            </div>
            {(
              ['nama_toko_perusahaan', 'nama_kontak', 'nomor_telepon', 'alamat', 'catatan'] as const
            ).map((key, i) => (
              <Field
                key={key}
                label={['Toko / perusahaan', 'Kontak', 'Telepon', 'Alamat', 'Catatan'][i]}
                value={form[key]}
                onChange={(value) => setForm({ ...form, [key]: value })}
              />
            ))}
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={form.aktif}
                onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
              />
              Aktif
            </label>
            <BusyButton type="submit" busy={busy}>
              Simpan Sumber Pembelian
            </BusyButton>
          </fieldset>
        </form>
      </ResponsivePanel>
    </div>
  )
}
function Payments({ data, refresh }: Props) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useNotice()
  const empty: Omit<Payment, 'id'> = {
    nama: '',
    jenis: 'CASH',
    tarif_persen: '',
    batas_tarif_persen: '',
    tarif_tetap: '',
    penanggung_biaya: 'TOKO',
    untuk_penjualan: true,
    untuk_pembelian: false,
    aktif: true,
  }
  const [form, setForm] = useState(empty)
  const [id, setID] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div>
      {notice && (
        <p role="status" className="mb-3 text-sm text-primary">
          {notice}
        </p>
      )}
      <div className="master-list-toolbar">
        <Button
          onClick={() => {
            setID(null)
            setForm(empty)
            setError('')
            setOpen(true)
          }}
        >
          <Plus />
          Tambah Metode Pembayaran
        </Button>
      </div>
      <Panel title="Daftar Metode Pembayaran">
        <div className="divide-y">
          {data.payments.map((row) => (
            <button
              type="button"
              key={row.id}
              className="master-row-button"
              aria-label={`Edit ${row.nama}`}
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => {
                setOpen(true)
                setError('')
                setID(row.id)
                setForm({
                  nama: row.nama,
                  jenis: row.jenis,
                  tarif_persen: row.tarif_persen,
                  batas_tarif_persen: row.batas_tarif_persen ?? '',
                  tarif_tetap: row.tarif_tetap,
                  penanggung_biaya: row.penanggung_biaya,
                  untuk_penjualan: row.untuk_penjualan,
                  untuk_pembelian: row.untuk_pembelian,
                  aktif: row.aktif,
                })
              }}
            >
              <span>
                <strong>{row.nama}</strong>
                <span className="block text-sm text-muted-foreground">
                  {row.jenis} · {row.tarif_persen}%
                  {new Decimal(row.batas_tarif_persen || 0).gt(0) &&
                    ` di atas ${money(row.batas_tarif_persen)}`}
                  {' + '}
                  {money(row.tarif_tetap)}
                </span>
                <span className="block text-xs">
                  {row.untuk_penjualan ? 'Penjualan ' : ''}
                  {row.untuk_pembelian ? 'Pembelian ' : ''}
                  {!row.untuk_penjualan && !row.untuk_pembelian ? 'Disembunyikan ' : ''}
                  {!row.aktif && '· Nonaktif'}
                </span>
              </span>
              <span className="text-sm text-primary">Edit</span>
            </button>
          ))}
        </div>
      </Panel>
      <ResponsivePanel
        open={open}
        busy={busy}
        title={id ? 'Edit Metode Pembayaran' : 'Tambah Metode Pembayaran'}
        onClose={() => setOpen(false)}
      >
        <ErrorBox>{error}</ErrorBox>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            setBusy(true)
            setError('')
            try {
              await api(`/metode-pembayaran${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', {
                ...form,
                tarif_persen: form.tarif_persen || '0',
                batas_tarif_persen: form.batas_tarif_persen || '0',
                tarif_tetap: form.tarif_tetap || '0',
              })
              await refresh()
              setNotice('Metode pembayaran tersimpan.')
              setOpen(false)
            } catch (err) {
              setError(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <Field
              label="Nama metode"
              value={form.nama}
              onChange={(nama) => setForm({ ...form, nama })}
              required
            />
            <div className="block text-sm font-semibold">
              <span>Jenis</span>
              <SearchSelect
                className={inputClass}
                value={form.jenis}
                onValueChange={(value) => setForm({ ...form, jenis: value as Payment['jenis'] })}
                aria-label="Jenis"
              >
                {['CASH', 'QRIS', 'DEBIT', 'TRANSFER', 'LAINNYA'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </SearchSelect>
            </div>
            <Field
              label="Tarif persen"
              value={form.tarif_persen}
              type="decimal"
              onChange={(tarif_persen) => setForm({ ...form, tarif_persen })}
            />
            <RupiahField
              label="Batas tarif persen (Rp)"
              value={form.batas_tarif_persen ?? ''}
              onChange={(batas_tarif_persen) => setForm({ ...form, batas_tarif_persen })}
            />
            <p className="text-sm text-muted-foreground">
              Tarif persen berlaku jika total setelah diskon melebihi batas ini. Isi 0 atau
              kosongkan untuk memberlakukan tarif persen pada semua nominal.
            </p>
            <RupiahField
              label="Tarif tetap (Rp)"
              value={form.tarif_tetap}
              onChange={(tarif_tetap) => setForm({ ...form, tarif_tetap })}
            />
            <div className="block text-sm font-semibold">
              <span>Biaya penjualan ditanggung</span>
              <SearchSelect
                className={inputClass}
                value={form.penanggung_biaya}
                onValueChange={(value) =>
                  setForm({ ...form, penanggung_biaya: value as Payment['penanggung_biaya'] })
                }
                aria-label="Biaya penjualan ditanggung"
              >
                <option value="TOKO">Toko</option>
                <option value="PELANGGAN">Pelanggan</option>
              </SearchSelect>
            </div>
            {(['untuk_penjualan', 'untuk_pembelian', 'aktif'] as const).map((key, i) => (
              <label key={key} className="flex gap-2">
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => {
                    setForm({ ...form, [key]: e.target.checked })
                    setError('')
                  }}
                />
                {['Muncul di kasir penjualan', 'Muncul di pembelian', 'Metode aktif'][i]}
              </label>
            ))}
            {!form.untuk_penjualan && !form.untuk_pembelian && (
              <p className="text-sm text-muted-foreground" role="status">
                Metode ini disembunyikan dari penjualan dan pembelian.
              </p>
            )}
            <BusyButton type="submit" busy={busy}>
              Simpan Metode
            </BusyButton>
          </fieldset>
        </form>
      </ResponsivePanel>
    </div>
  )
}

export function Inventory({ data, refresh }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useNotice()
  const [open, setOpen] = useState(false)
  const [stockID, setStockID] = useState('')
  const [stockType, setStockType] = useState('AWAL')
  const [change, setChange] = useState('')
  const [reason, setReason] = useState('')
  const [query, setQuery] = useState('')
  const catalog = useProductCatalog({ q: query, aktif: 'all' })
  const visibleProducts = catalog.products
  const stocks = useMemo(() => new Map(data.stocks.map((row) => [row.id, row.stok])), [data.stocks])
  const units = useMemo(() => new Map(data.units.map((row) => [row.id, row.nama])), [data.units])
  return (
    <div className="purchase-inventory mx-auto max-w-7xl space-y-4 p-5">
      {notice && <p role="status">{notice}</p>}
      <ResponsivePanel
        open={open}
        busy={busy}
        title="Stok Awal / Penyesuaian"
        onClose={() => setOpen(false)}
      >
        <ErrorBox>{error}</ErrorBox>
        <p className="mb-3 text-sm text-muted-foreground">
          Pembelian baru dicatat lewat menu Pembelian.
        </p>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            setBusy(true)
            setError('')
            try {
              await api(`/produk/${stockID}/mutasi`, 'POST', {
                jenis: stockType,
                perubahan: change,
                catatan: reason,
              })
              await refresh()
              setChange('')
              setReason('')
              setNotice('Mutasi stok tersimpan.')
              setOpen(false)
            } catch (err) {
              setError(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <div className="block text-sm font-semibold">
              <span>Produk</span>
              <ProductSelect value={stockID} onValueChange={setStockID} required label="Produk" />
            </div>
            <SearchSelect
              className={inputClass}
              aria-label="Jenis mutasi"
              value={stockType}
              onValueChange={(value) => setStockType(value)}
            >
              <option value="AWAL">Stok awal (sekali per produk)</option>
              <option value="PENYESUAIAN">Penyesuaian selisih stok</option>
            </SearchSelect>
            <Field
              label="Perubahan stok (contoh: 10 atau -2)"
              value={change}
              onChange={setChange}
              required
            />
            <Field label="Alasan" value={reason} onChange={setReason} required />
            <BusyButton type="submit" busy={busy}>
              Simpan Mutasi
            </BusyButton>
          </fieldset>
        </form>
      </ResponsivePanel>
      <div className="purchase-stock-list">
        <Button
          className="mb-4"
          onClick={() => {
            setError('')
            setOpen(true)
          }}
        >
          Stok Awal / Penyesuaian
        </Button>
        <Panel
          title="Stok Produk"
          subtitle="Saldo stok terkini, termasuk stok negatif dari penjualan."
        >
          <Field label="Cari stok produk" value={query} onChange={setQuery} />
          <div className="mt-3 divide-y">
            {catalog.loading && <ProductLoading />}
            {visibleProducts.map((product) => (
              <div
                key={product.id}
                className="stock-list-row flex items-center justify-between gap-3 py-3"
              >
                <div>
                  <strong>{product.nama}</strong>
                  <p className="text-sm text-muted-foreground">{product.sku}</p>
                </div>
                <span className="font-semibold">
                  {stocks.get(product.id) ?? '—'} {units.get(product.satuan_id)}
                </span>
              </div>
            ))}
            <CatalogStatus catalog={catalog} />
          </div>
        </Panel>
      </div>
    </div>
  )
}
