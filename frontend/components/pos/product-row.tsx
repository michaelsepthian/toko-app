'use client'

import Decimal from 'decimal.js'
import { Check, ClipboardCheck, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { productPricing, purchaseCost, validProductPrice } from '@/lib/product-pricing'
import { formatRupiahInput } from '@/lib/rupiah-input'
import type { Product, ProductStock } from '@/lib/types'
import { RupiahField } from './common'

export type PriceUpdate = {
  harga_beli_acuan?: string | null
  harga_jual?: string | null
}

export type PriceDraft = {
  cost?: string
  sale?: string
  autoSale?: boolean
  saving?: boolean
  error?: string
}

export function samePrice(left: string | null, right: string | null) {
  if (left === right) return true
  return left !== null && right !== null && validProductPrice(left) && new Decimal(left).eq(right)
}

export function getPriceUpdate(
  product: Product,
  stock: ProductStock | undefined,
  draft: PriceDraft,
) {
  const update: PriceUpdate = {}
  if (draft.cost !== undefined) {
    const original = draft.cost === '' ? (stock?.harga_beli_acuan ?? null) : purchaseCost(stock)
    if (!samePrice(draft.cost || null, original)) update.harga_beli_acuan = draft.cost || null
  }
  const savedSale = product.harga_jual_terisi === false ? null : product.harga_jual
  if (draft.sale !== undefined && !samePrice(draft.sale || null, savedSale))
    update.harga_jual = draft.sale || null
  return update
}

export function ProductRow({
  product,
  stock,
  stockError,
  unit,
  owner,
  markup,
  draft,
  dirty,
  showBarcode,
  showStock,
  reviewing,
  checked,
  onReview,
  onChecked,
  onRemove,
  onEditing,
  onDraft,
  onSave,
  onEdit,
}: {
  product: Product
  stock?: ProductStock
  stockError: boolean
  unit?: string
  owner: boolean
  markup: string
  draft?: PriceDraft
  dirty: boolean
  showBarcode: boolean
  showStock: boolean
  reviewing: boolean
  checked: boolean
  onReview: () => void
  onChecked: (checked: boolean) => void
  onRemove: () => void
  onEditing: (editing: boolean) => void
  onDraft: (draft: PriceDraft) => void
  onSave: () => void
  onEdit: () => void
}) {
  const savedCost = owner ? purchaseCost(stock) : null
  const savedSale = product.harga_jual_terisi === false ? null : product.harga_jual
  const cost =
    draft?.cost === undefined ? savedCost : draft.cost || stock?.harga_beli_terakhir || null
  const sale = draft?.sale === undefined ? savedSale : draft.sale || null
  const costInvalid = cost !== null && !validProductPrice(cost)
  const saleInvalid = sale !== null && !validProductPrice(sale)
  const costKnown = !!stock || !!draft?.cost
  const costMissing = costKnown && !costInvalid && (cost === null || new Decimal(cost).isZero())
  const barcodeMissing = !product.barcode?.trim()
  const pricing = productPricing(costInvalid ? null : cost, saleInvalid ? null : sale, markup)
  const recommendation = sale === null || pricing.below ? pricing.recommendation : null
  const saving = !!draft?.saving
  const okay =
    costKnown &&
    !costMissing &&
    !costInvalid &&
    sale !== null &&
    !saleInvalid &&
    !pricing.below &&
    !barcodeMissing

  function changeCost(value: string) {
    const next: PriceDraft = { ...draft, cost: value, error: '' }
    if (sale === null || draft?.autoSale) {
      const nextCost = value || stock?.harga_beli_terakhir || null
      const generated =
        nextCost && validProductPrice(nextCost)
          ? productPricing(nextCost, null, markup).recommendation
          : null
      if (generated || draft?.autoSale) {
        next.sale = generated ?? ''
        next.autoSale = !!generated
      }
    }
    onDraft(next)
  }

  return (
    <tr
      className="product-table-row"
      role="row"
      data-product-row={product.id}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onEditing(false)
      }}
    >
      <th scope="row" role="rowheader">
        <span className="product-table-name">{product.nama}</span>
        {product.is_favorit && (
          <span className="ml-1 text-amber-600" title="Favorit toko">
            ★
          </span>
        )}
        {!product.aktif && <span className="ml-1 text-xs text-muted-foreground">Nonaktif</span>}
      </th>
      {showBarcode && (
        <td className="product-row-barcode" role="cell">
          <span className="product-mobile-label">Barcode</span>
          {barcodeMissing ? '—' : product.barcode}
        </td>
      )}
      {showStock && (
        <td className="product-row-stock" role="cell">
          <span className="product-mobile-label">Stok</span>
          {stock ? [stock.stok, unit].filter(Boolean).join(' ') : '—'}
        </td>
      )}
      {owner && (
        <td className="product-row-cost" role="cell">
          <span className="product-mobile-label">Harga beli</span>
          <EditablePrice
            productId={product.id}
            field="cost"
            label={`Harga beli ${product.nama}`}
            display={cost}
            value={draft?.cost ?? savedCost ?? ''}
            empty="—"
            disabled={saving}
            onChange={changeCost}
            onEditing={onEditing}
          />
        </td>
      )}
      <td className="product-row-sale font-semibold" role="cell">
        <span className="product-mobile-label">Harga jual</span>
        {owner ? (
          <EditablePrice
            productId={product.id}
            field="sale"
            label={`Harga jual ${product.nama}`}
            display={sale}
            value={sale ?? ''}
            empty="Belum diisi"
            disabled={saving}
            onChange={(value) => onDraft({ ...draft, sale: value, autoSale: false, error: '' })}
            onEditing={onEditing}
          />
        ) : sale === null ? (
          'Belum diisi'
        ) : (
          rupiah(sale)
        )}
      </td>
      {owner && (
        <>
          <td className="product-row-note" role="cell">
            <div className="product-price-note" aria-live="polite">
              {!costKnown && (
                <span className="text-muted-foreground">
                  {stockError ? 'Harga beli gagal dimuat' : 'Memuat harga beli…'}
                </span>
              )}
              {costInvalid && <span className="text-destructive">Harga beli tidak valid</span>}
              {costMissing && <span className="product-note-warning">Set harga beli</span>}
              {saleInvalid && <span className="text-destructive">Harga jual tidak valid</span>}
              {sale === null && <span className="text-destructive">Harga jual belum ada</span>}
              {pricing.below && <span className="text-destructive">Perlu check</span>}
              {recommendation && (
                <Button
                  type="button"
                  variant="outline"
                  className="product-recommendation justify-self-start"
                  disabled={saving}
                  onClick={() => {
                    onDraft({ ...draft, sale: recommendation, autoSale: false, error: '' })
                    onEditing(false)
                    focusProductControl(product.id, '[data-price-field="sale"]')
                  }}
                >
                  <Sparkles aria-hidden="true" />
                  <span>
                    Rekomendasi <span className="whitespace-nowrap">{rupiah(recommendation)}</span>
                  </span>
                </Button>
              )}
              {barcodeMissing && <span className="product-note-warning">Barcode belum ada</span>}
              {okay && <span className="product-note-ok">Oke</span>}
              {draft?.error && (
                <span role="alert" className="text-destructive">
                  {draft.error}
                </span>
              )}
            </div>
          </td>
          <td className="product-row-action-cell" role="cell">
            <div className="product-row-actions">
              {reviewing ? (
                <input
                  type="checkbox"
                  data-product-review-check
                  aria-label={`Sudah diperiksa ${product.nama}`}
                  checked={checked}
                  title="Sudah diperiksa"
                  disabled={saving}
                  onChange={(event) => onChecked(event.target.checked)}
                />
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  data-product-review-action
                  aria-label={`Periksa ${product.nama}`}
                  title="Periksa"
                  onClick={(event) => {
                    const row = event.currentTarget.closest('tr')
                    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling
                    const continuation =
                      neighbor?.querySelector<HTMLElement>('[data-product-review-action]') ??
                      row?.closest<HTMLElement>('.product-table-scroll')

                    onReview()
                    onEditing(false)
                    if (!continuation) return
                    continuation.focus({ preventScroll: true })
                    requestAnimationFrame(() => {
                      if (document.activeElement === continuation) {
                        continuation.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                      }
                    })
                  }}
                >
                  <ClipboardCheck aria-hidden="true" />
                  <span>Periksa</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Edit produk ${product.nama}`}
                aria-haspopup="dialog"
                disabled={saving}
                onClick={onEdit}
              >
                <Pencil aria-hidden="true" />
              </Button>
              {reviewing && (
                <Button
                  type="button"
                  size="icon"
                  variant="destructive"
                  aria-label={`Keluarkan ${product.nama} dari daftar periksa`}
                  title="Keluarkan dari daftar periksa"
                  disabled={saving}
                  onClick={onRemove}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
              {dirty && (
                <Button
                  type="button"
                  size="icon"
                  className="product-price-save"
                  aria-label={`Simpan harga ${product.nama}`}
                  aria-busy={saving}
                  disabled={saving || costInvalid || saleInvalid}
                  onClick={onSave}
                >
                  <Check aria-hidden="true" />
                </Button>
              )}
            </div>
          </td>
        </>
      )}
    </tr>
  )
}

function focusProductControl(productId: number, selector: string) {
  const previous = document.activeElement
  requestAnimationFrame(() => {
    // The row can move, but focus may already have advanced to another control.
    if (document.activeElement !== previous && document.activeElement !== document.body) return
    document.querySelector<HTMLElement>(`[data-product-row="${productId}"] ${selector}`)?.focus()
  })
}

function rupiah(value: string) {
  const amount = validProductPrice(value) ? new Decimal(value).toFixed() : value
  return `Rp ${formatRupiahInput(amount)}`
}

function EditablePrice({
  productId,
  field,
  label,
  display,
  value,
  empty,
  disabled,
  onChange,
  onEditing,
}: {
  productId: number
  field: 'cost' | 'sale'
  label: string
  display: string | null
  value: string
  empty: string
  disabled: boolean
  onChange: (value: string) => void
  onEditing: (editing: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  const editor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (editing) editor.current?.querySelector('input')?.focus()
  }, [editing])

  function startEditing() {
    onEditing(true)
    setEditing(true)
  }

  return editing ? (
    <div
      ref={editor}
      className="product-price-editor"
      onBlur={() => setEditing(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        setEditing(false)
        onEditing(false)
        focusProductControl(productId, `[data-price-field="${field}"]`)
      }}
    >
      <RupiahField label={label} value={value} disabled={disabled} onChange={onChange} />
    </div>
  ) : (
    <button
      type="button"
      data-price-field={field}
      className="product-price-trigger"
      aria-label={`Ubah ${label.toLowerCase()}`}
      aria-description={display === null ? 'Belum diisi' : rupiah(display)}
      disabled={disabled}
      onDoubleClick={startEditing}
      onClick={(event) => {
        if (event.detail === 0 || window.matchMedia('(pointer: coarse)').matches) startEditing()
      }}
    >
      {display === null ? empty : rupiah(display)}
    </button>
  )
}
