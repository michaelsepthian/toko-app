'use client'

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { ClipboardCheck, Plus } from 'lucide-react'
import { api, message } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { ResponsivePanel } from '@/components/ui/responsive-panel'
import { invalidateProducts } from '@/lib/product-cache'
import { defaultMarkup, formatMarkup, validMarkup } from '@/lib/product-pricing'
import { useNotice } from '@/lib/use-notice'
import { useProductCatalog } from '@/lib/use-product-catalog'
import { useProductStocks } from '@/lib/use-product-stocks'
import type { Data, Product, ProductStock } from '@/lib/types'
import { CatalogStatus } from './catalog-status'
import { Field, Panel } from './common'
import { MarkupField, ProductEditor } from './product-editor'
import { ProductLoading } from './product-loading'
import { getPriceUpdate, ProductRow, type PriceDraft, type PriceUpdate } from './product-row'
import { ProductColumnOptions, ProductTable, useProductTablePreferences } from './product-table'

type ProductPanel =
  | { kind: 'add' }
  | { kind: 'edit'; product: Product; location: ProductTableLocation }
type DraftEntry = { product: Product; stock?: ProductStock; draft: PriceDraft; update: PriceUpdate }
export type ProductReviews = Map<number, { product: Product; checked: boolean }>
export type ProductDraftStatus = { count: number; saving: boolean }
type ProductTableLocation = 'catalog' | 'review'
const markupDefaults = { catalog: defaultMarkup, review: defaultMarkup }

export function Products({
  data,
  refresh,
  owner,
  userID,
  reviews,
  setReviews,
  onDraftStatus,
  loading = false,
}: {
  data: Data
  refresh: () => Promise<void>
  owner: boolean
  userID: number
  reviews: ProductReviews
  setReviews: Dispatch<SetStateAction<ProductReviews>>
  onDraftStatus: (status: ProductDraftStatus) => void
  loading?: boolean
}) {
  const [query, setQuery] = useState('')
  const [markup, setMarkup] = useState(markupDefaults)
  const [markupInput, setMarkupInput] = useState(markupDefaults)
  const [panel, setPanel] = useState<ProductPanel>({ kind: 'add' })
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pendingRemoval, setPendingRemoval] = useState<Product | null>(null)
  const [notice, setNotice] = useNotice()
  const toolbar = useRef<HTMLDivElement>(null)
  const tableScroll = useRef<HTMLDivElement>(null)
  const [drafts, setDrafts] = useState(new Map<number, DraftEntry>())
  const [editing, setEditing] = useState<{ id: number; location: ProductTableLocation }>()
  const savingPrices = useRef(new Set<number>())
  const catalog = useProductCatalog({ q: query, aktif: 'all', sort: 'newest' }, true, tableScroll)
  const { preferences, setPreferences } = useProductTablePreferences(userID)
  const reviewing = new Map<number, Product>()
  const catalogProducts = new Map(catalog.products.map((product) => [product.id, product]))
  let dirtyCount = 0
  let priceSaving = false
  if (owner) {
    for (const [id, review] of reviews) reviewing.set(id, catalogProducts.get(id) ?? review.product)
    for (const [id, entry] of drafts) {
      const dirty = Object.keys(entry.update).length > 0
      if (dirty) dirtyCount++
      if (entry.draft.saving) priceSaving = true
      if (!reviewing.has(id) && (dirty || (editing?.id === id && editing.location === 'review')))
        reviewing.set(id, catalogProducts.get(id) ?? entry.product)
    }
    if (editing?.location === 'catalog' && catalogProducts.has(editing.id))
      reviewing.delete(editing.id)
  }
  const stocks = useProductStocks([...new Map([...catalogProducts, ...reviewing]).values()])
  const canFinishReview = [...reviewing.keys()].every((id) => reviews.get(id)?.checked)
  loading = loading || catalog.loading
  const storageKey = `toko:product-markup:${userID}`
  const reviewStorageKey = `toko:product-review-markup:${userID}`

  useLayoutEffect(() => {
    onDraftStatus({ count: dirtyCount, saving: priceSaving })
  }, [dirtyCount, onDraftStatus, priceSaving])

  useEffect(() => {
    if (!owner) return
    try {
      const catalog = localStorage.getItem(storageKey)
      const review = localStorage.getItem(reviewStorageKey)
      const values = {
        catalog: catalog && validMarkup(catalog) ? catalog : defaultMarkup,
        review: review && validMarkup(review) ? review : defaultMarkup,
      }
      setMarkup(values)
      setMarkupInput(values)
    } catch {
      /* The table can use the default when storage is unavailable. */
    }
  }, [owner, reviewStorageKey, storageKey])

  function applyMarkup(location: ProductTableLocation) {
    const value = markupInput[location]
    if (!validMarkup(value)) return
    setMarkup((current) => ({ ...current, [location]: value }))
    const scope = location === 'catalog' ? 'daftar produk' : 'daftar pemeriksaan'
    setNotice(`Acuan ${formatMarkup(value)} diterapkan pada ${scope}.`)
    try {
      localStorage.setItem(location === 'catalog' ? storageKey : reviewStorageKey, value)
    } catch {
      /* The current page still uses the applied value. */
    }
  }

  function renderMarkupControls(location: ProductTableLocation) {
    const isCatalog = location === 'catalog'
    const value = markupInput[location]
    return (
      <form
        className={isCatalog ? 'product-markup-controls' : 'product-markup-controls mb-3'}
        onSubmit={(event) => {
          event.preventDefault()
          applyMarkup(location)
        }}
      >
        <MarkupField
          label={isCatalog ? 'Acuan markup semua produk (%)' : 'Acuan markup pemeriksaan (%)'}
          value={value}
          onChange={(value) => setMarkupInput((current) => ({ ...current, [location]: value }))}
        />
        <Button type="submit" disabled={!validMarkup(value)}>
          {isCatalog ? 'Terapkan ke Daftar Produk' : 'Terapkan ke Pemeriksaan'}
        </Button>
      </form>
    )
  }

  const selected = panel.kind === 'add' ? undefined : panel.product
  const selectedStock = selected ? stocks.rows.get(selected.id) : undefined
  const selectedDraft = selected ? drafts.get(selected.id) : undefined

  function setReview(product: Product, checked: boolean) {
    setReviews((current) => new Map(current).set(product.id, { product, checked }))
  }

  function removeDraft(id: number) {
    setDrafts((current) => {
      if (!current.has(id)) return current
      const next = new Map(current)
      next.delete(id)
      return next
    })
  }

  function removeFromReview(id: number) {
    if (savingPrices.current.has(id)) return
    setReviews((current) => {
      if (!current.has(id)) return current
      const next = new Map(current)
      next.delete(id)
      return next
    })
    removeDraft(id)
    setEditing((current) => (current?.id === id ? undefined : current))
  }

  function changeDraft(product: Product, stock: ProductStock | undefined, draft: PriceDraft) {
    setDrafts((current) => {
      const previous = current.get(product.id)
      const baseline = previous?.product ?? product
      const baselineStock = previous?.stock ?? stock
      const update = getPriceUpdate(baseline, baselineStock, draft)
      const next = new Map(current)
      if (Object.keys(update).length || editing?.id === product.id) {
        next.set(product.id, { product: baseline, stock: baselineStock, draft, update })
      } else {
        next.delete(product.id)
      }
      return next
    })
  }

  function endEditing(id: number) {
    setEditing((current) => (current?.id === id ? undefined : current))
    setDrafts((current) => {
      const entry = current.get(id)
      if (!entry || Object.keys(entry.update).length) return current
      const next = new Map(current)
      next.delete(id)
      return next
    })
  }

  async function savePrices(product: Product, entry: DraftEntry) {
    const id = product.id
    if (savingPrices.current.has(id)) return
    savingPrices.current.add(id)
    setDrafts((current) =>
      new Map(current).set(id, {
        ...entry,
        draft: { ...entry.draft, saving: true, error: '' },
      }),
    )
    try {
      const saved = await api<Product>(`/produk/${id}/harga`, 'PUT', entry.update)
      setReview(saved, true)
      removeDraft(id)
      setEditing((current) => (current?.id === id ? undefined : current))
      setNotice(`Harga ${saved.nama} tersimpan.`)
      stocks.refresh()
      invalidateProducts()
    } catch (error) {
      setDrafts((current) =>
        new Map(current).set(id, {
          ...entry,
          draft: { ...entry.draft, saving: false, error: message(error) },
        }),
      )
    } finally {
      savingPrices.current.delete(id)
    }
  }

  function renderRow(product: Product, location: ProductTableLocation) {
    const entry = drafts.get(product.id)
    const dirty = !!entry && Object.keys(entry.update).length > 0
    const stock = stocks.rows.get(product.id) ?? entry?.stock
    return (
      <ProductRow
        key={product.id}
        product={product}
        stock={stock}
        stockError={!!stocks.error}
        unit={data.units.find((item) => item.id === product.satuan_id)?.nama}
        owner={owner}
        markup={markup[location]}
        draft={entry?.draft}
        dirty={dirty}
        showStock={preferences.showStock}
        showBarcode={preferences.showBarcode}
        reviewing={location === 'review'}
        checked={reviews.get(product.id)?.checked ?? false}
        onReview={() => setReview(product, false)}
        onChecked={(checked) => setReview(product, checked)}
        onRemove={() => {
          if (dirty) setPendingRemoval(product)
          else removeFromReview(product.id)
        }}
        onEditing={(active) => {
          if (active) setEditing({ id: product.id, location })
          else endEditing(product.id)
        }}
        onDraft={(draft) => changeDraft(product, stock, draft)}
        onSave={() => {
          if (entry) void savePrices(product, entry)
        }}
        onEdit={() => {
          setPanel({ kind: 'edit', product, location })
          setOpen(true)
        }}
      />
    )
  }

  function setNameWidth(width: number) {
    setPreferences((current) => ({ ...current, nameWidth: width }))
  }

  const catalogRows = catalog.products.filter((product) => !reviewing.has(product.id))

  return (
    <div className="products-page mx-auto max-w-6xl p-5">
      <ResponsivePanel
        open={pendingRemoval !== null}
        onClose={() => setPendingRemoval(null)}
        title="Keluarkan produk dari daftar periksa?"
      >
        <p>Perubahan harga {pendingRemoval?.nama} yang belum disimpan akan dibuang.</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            data-autofocus
            onClick={() => setPendingRemoval(null)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              if (!pendingRemoval) return
              removeFromReview(pendingRemoval.id)
              setPendingRemoval(null)
            }}
          >
            Keluarkan
          </Button>
        </div>
      </ResponsivePanel>
      <ResponsivePanel
        key={panel.kind}
        open={open}
        busy={busy}
        closeLabel="Tutup form produk"
        onClose={() => setOpen(false)}
        title={panel.kind === 'add' ? 'Tambah Produk' : 'Edit Produk'}
      >
        <ProductEditor
          key={selected?.id ?? 'new'}
          product={selected}
          stock={selectedStock ?? selectedDraft?.stock}
          priceUpdate={selectedDraft?.update}
          data={data}
          markup={markup[panel.kind === 'edit' ? panel.location : 'catalog']}
          busy={busy}
          setBusy={setBusy}
          onSaved={(result) => {
            setOpen(false)
            setNotice('Produk tersimpan.')
            stocks.refresh()
            if (!result.created) {
              const { product, priceChanged } = result
              const review = reviews.get(product.id)
              if (priceChanged || review) setReview(product, priceChanged || !!review?.checked)
              removeDraft(product.id)
              setEditing((current) => (current?.id === product.id ? undefined : current))
              void refresh()
            } else {
              invalidateProducts()
            }
          }}
        />
      </ResponsivePanel>
      <div className="product-list min-w-0">
        {notice && (
          <p role="status" className="mb-3 rounded-xl border bg-card p-3 text-sm text-primary">
            {notice}
          </p>
        )}
        <div className="product-list-toolbar">
          <h1>Produk</h1>
          {owner && (
            <Button
              disabled={busy}
              onClick={() => {
                setPanel({ kind: 'add' })
                setOpen(true)
              }}
            >
              <Plus />
              Tambah Produk
            </Button>
          )}
        </div>
        <div className="product-display-options">
          <ProductColumnOptions preferences={preferences} onChange={setPreferences} />
          {owner && renderMarkupControls('catalog')}
        </div>
        {!!reviewing.size && (
          <div className="mb-4">
            <Panel
              title="Produk untuk Diperiksa"
              subtitle={`${[...reviewing.keys()].filter((id) => reviews.get(id)?.checked).length} dari ${reviewing.size} produk diperiksa${dirtyCount ? ` · ${dirtyCount} perubahan harga belum disimpan` : ''}`}
            >
              {renderMarkupControls('review')}
              <ProductTable
                label="Tabel produk untuk diperiksa"
                owner={owner}
                preferences={preferences}
                onNameWidth={setNameWidth}
                rows={[...reviewing.values()].map((product) => renderRow(product, 'review'))}
              />
              <Button
                type="button"
                className="mt-3"
                disabled={!canFinishReview || dirtyCount > 0 || priceSaving}
                onClick={() => {
                  setReviews(new Map())
                  setEditing(undefined)
                  toolbar.current?.querySelector('input')?.focus()
                }}
              >
                <ClipboardCheck aria-hidden="true" />
                Sudah Cek Semua
              </Button>
            </Panel>
          </div>
        )}
        <Panel
          title="Daftar Produk"
          subtitle={
            loading
              ? 'Memuat produk…'
              : `${catalogRows.length} produk ditampilkan${catalog.hasNext ? ' · gulir untuk lainnya' : ''}`
          }
        >
          <div ref={toolbar} className="product-search-bar product-table-toolbar">
            <Field
              label="Cari daftar produk"
              value={query}
              onChange={(value) => {
                setQuery(value)
                toolbar.current?.scrollIntoView({ block: 'start' })
              }}
            />
          </div>
          {stocks.error && (
            <div role="alert" className="px-3 py-2 text-sm text-destructive">
              Gagal memuat stok{owner ? ' dan harga beli' : ''} {stocks.error}
              <Button variant="ghost" onClick={stocks.retry}>
                Coba lagi
              </Button>
            </div>
          )}
          <div aria-busy={loading}>
            {loading && <ProductLoading />}
            {!loading && !!catalog.products.length && (
              <ProductTable
                label="Tabel daftar produk"
                owner={owner}
                preferences={preferences}
                onNameWidth={setNameWidth}
                scrollRef={tableScroll}
                rows={catalogRows.map((product) => renderRow(product, 'catalog'))}
                footer={<CatalogStatus catalog={catalog} />}
              />
            )}
            {!loading && !catalog.error && !!catalog.products.length && !catalogRows.length && (
              <p className="py-4 text-muted-foreground">
                Produk yang ditampilkan ada di tabel pemeriksaan.
              </p>
            )}
            {!catalog.products.length && <CatalogStatus catalog={catalog} />}
            {!loading && !catalog.error && !catalog.products.length && (
              <p className="py-8 text-muted-foreground">
                {query ? 'Produk tidak ditemukan.' : 'Belum ada produk.'}
              </p>
            )}
          </div>
        </Panel>
      </div>
    </div>
  )
}
