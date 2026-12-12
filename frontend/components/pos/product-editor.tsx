'use client'

import { useRef, useState, type FormEvent } from 'react'
import { Sparkles } from 'lucide-react'
import { BusyButton } from '@/components/ui/busy-button'
import { Button } from '@/components/ui/button'
import { api, message } from '@/lib/api'
import { money, validNumber } from '@/lib/pos'
import { productPricing, validMarkup, validProductPrice } from '@/lib/product-pricing'
import type { Data, Product, ProductStock } from '@/lib/types'
import { createUUID } from '@/lib/uuid'
import { ErrorBox, Field, inputClass, RupiahField } from './common'
import { samePrice, type PriceUpdate } from './product-row'
import { SearchSelect } from './search-select'

export function ProductEditor({
  data,
  product,
  stock,
  priceUpdate,
  markup,
  busy,
  setBusy,
  onSaved,
}: {
  data: Data
  product?: Product
  stock?: ProductStock
  priceUpdate?: PriceUpdate
  markup: string
  busy: boolean
  setBusy: (busy: boolean) => void
  onSaved: (
    result: { created: true } | { created: false; product: Product; priceChanged: boolean },
  ) => void
}) {
  const [name, setName] = useState(product?.nama ?? '')
  const [barcode, setBarcode] = useState(product?.barcode ?? '')
  const [category, setCategory] = useState(product ? String(product.kategori_id) : '')
  const [unit, setUnit] = useState(product ? String(product.satuan_id) : '')
  const [sku, setSKU] = useState(product?.sku ?? '')
  const [initialStock, setInitialStock] = useState('')
  const [minimum, setMinimum] = useState(product?.stok_minimum ?? '0')
  const savedSale = product && product.harga_jual_terisi !== false ? product.harga_jual : ''
  const [sale, setSale] = useState(
    priceUpdate?.harga_jual === undefined ? savedSale : (priceUpdate.harga_jual ?? ''),
  )
  const [manualCost, setManualCost] = useState(
    priceUpdate?.harga_beli_acuan === null ? '' : priceUpdate?.harga_beli_acuan,
  )
  const [active, setActive] = useState(product?.aktif ?? true)
  const [favorite, setFavorite] = useState(product?.is_favorit ?? false)
  const [target, setTarget] = useState(markup)
  const [error, setError] = useState('')
  const quickRequest = useRef<{ payload: string; key: string } | null>(null)

  const costInput = manualCost ?? stock?.harga_beli_acuan ?? ''
  const costValid = !costInput || validProductPrice(costInput)
  const cost = costInput || stock?.harga_beli_terakhir || null
  const recommendation = costValid ? productPricing(cost, null, target).recommendation : null

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (!name.trim() || !category || !unit || (!product && !barcode.trim())) {
        throw new Error('Isi nama, barcode, kategori, dan satuan produk.')
      }
      if (!costValid) throw new Error('Harga beli tidak valid.')
      const common = {
        nama: name.trim(),
        barcode: barcode.trim() || null,
        kategori_id: Number(category),
        satuan_id: Number(unit),
      }
      if (product) {
        if ((sale && !validProductPrice(sale)) || !validNumber(minimum, 3, true)) {
          throw new Error('Harga jual atau stok minimum tidak valid.')
        }
        const updated = await api<Product>(`/produk/${product.id}`, 'PUT', {
          ...common,
          sku: sku.trim(),
          harga_jual: sale || '0',
          harga_jual_terisi: sale !== '',
          stok_minimum: minimum,
          aktif: active,
          is_favorit: favorite,
          ...(manualCost === undefined ? {} : { harga_beli_acuan: manualCost || null }),
        })
        const priceChanged =
          !samePrice(sale || null, savedSale || null) ||
          (manualCost !== undefined &&
            !samePrice(manualCost || null, stock?.harga_beli_acuan ?? null))
        onSaved({ created: false, product: updated, priceChanged })
      } else {
        if (initialStock && !validNumber(initialStock, 3, true)) {
          throw new Error('Stok awal harus nol atau positif dengan maksimal 3 desimal.')
        }
        const payload = {
          ...common,
          harga_beli_acuan: costInput || null,
          stok_awal: initialStock || '0',
        }
        const fingerprint = JSON.stringify(payload)
        if (quickRequest.current?.payload !== fingerprint) {
          quickRequest.current = { payload: fingerprint, key: createUUID() }
        }
        await api('/produk/cepat', 'POST', {
          ...payload,
          idempotency_key: quickRequest.current.key,
        })
        onSaved({ created: true })
      }
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <ErrorBox>{error}</ErrorBox>
      {(!data.categories.length || !data.units.length) && (
        <p className="text-sm text-muted-foreground">
          Tambahkan kategori dan satuan dari menu Data Master.
        </p>
      )}
      <fieldset disabled={busy} className="space-y-3">
        <Field label="Nama produk" value={name} onChange={setName} required />
        <Field label="Barcode" value={barcode} onChange={setBarcode} required={!product} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="block text-sm font-semibold">
            <span>Kategori</span>
            <SearchSelect
              className={inputClass}
              required
              value={category}
              onValueChange={setCategory}
              aria-label="Kategori"
            >
              <option value="">Pilih kategori</option>
              {data.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nama}
                </option>
              ))}
            </SearchSelect>
          </div>
          <div className="block text-sm font-semibold">
            <span>Satuan</span>
            <SearchSelect
              className={inputClass}
              required
              value={unit}
              onValueChange={setUnit}
              aria-label="Satuan"
            >
              <option value="">Pilih satuan</option>
              {data.units.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nama}
                </option>
              ))}
            </SearchSelect>
          </div>
        </div>
        <RupiahField label="Harga beli (opsional)" value={costInput} onChange={setManualCost} />
        {product ? (
          <>
            {!costInput && stock?.harga_beli_terakhir != null && (
              <p className="text-sm text-muted-foreground">
                Pembelian terakhir {money(stock.harga_beli_terakhir)}
              </p>
            )}
            <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
              <MarkupField value={target} onChange={setTarget} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div aria-live="polite">
                  <p className="text-sm font-medium text-muted-foreground">
                    Rekomendasi harga jual
                  </p>
                  <p className="font-semibold whitespace-nowrap tabular-nums">
                    {recommendation ? money(recommendation) : '—'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="product-recommendation"
                  disabled={!recommendation}
                  onClick={(event) => {
                    if (!recommendation || sale === recommendation) return
                    setSale(recommendation)
                    event.currentTarget.dispatchEvent(
                      new Event('toko-field-change', { bubbles: true }),
                    )
                  }}
                >
                  <Sparkles aria-hidden="true" />
                  Rekomendasi
                </Button>
              </div>
            </div>
            <RupiahField label="Harga jual" value={sale} onChange={setSale} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="SKU" value={sku} onChange={setSKU} required />
              <ProductDecimalField
                label="Stok minimum"
                value={minimum}
                onChange={setMinimum}
                places={3}
                required
              />
            </div>
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />
              Produk aktif
            </label>
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={favorite}
                onChange={(event) => setFavorite(event.target.checked)}
              />
              Favorit toko (semua pengguna)
            </label>
          </>
        ) : (
          <ProductDecimalField
            label="Stok awal (opsional)"
            value={initialStock}
            onChange={setInitialStock}
            places={3}
          />
        )}
        <div className="ui-form-actions">
          <BusyButton type="submit" className="h-12 w-full" busy={busy}>
            Simpan Produk
          </BusyButton>
        </div>
      </fieldset>
    </form>
  )
}

export function MarkupField({
  label = 'Acuan markup (%)',
  value,
  onChange,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <ProductDecimalField
      label={label}
      value={value}
      onChange={onChange}
      places={2}
      invalid={value !== '' && !validMarkup(value)}
    />
  )
}

function ProductDecimalField({
  label,
  value,
  onChange,
  places,
  invalid,
  required,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  places: 2 | 3
  invalid?: boolean
  required?: boolean
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
      {label}
      <input
        className={inputClass}
        inputMode="decimal"
        aria-invalid={invalid}
        required={required}
        value={value}
        onChange={(event) => {
          const value = event.target.value.replace(',', '.')
          if (new RegExp(`^\\d{0,15}(?:\\.\\d{0,${places}})?$`).test(value)) onChange(value)
        }}
      />
    </label>
  )
}
