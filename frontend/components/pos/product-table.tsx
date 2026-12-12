'use client'

import { Columns2, GripVertical } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'

const minNameWidth = 128
const maxNameWidth = 480
const defaults = { nameWidth: 176, showBarcode: true, showStock: true }

export function useProductTablePreferences(userId: number) {
  const storageKey = `toko:product-columns:${userId}`
  const [preferences, setPreferences] = useState(defaults)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (stored && typeof stored === 'object') {
        setPreferences({
          nameWidth: Number.isFinite(stored.nameWidth)
            ? clampWidth(Math.round(stored.nameWidth), maxNameWidth)
            : defaults.nameWidth,
          showBarcode: stored.showBarcode !== false,
          showStock: stored.showStock !== false,
        })
      }
    } catch {
      /* Column controls are still available when storage is unavailable. */
    }
    setLoaded(true)
  }, [storageKey])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences))
    } catch {
      /* Keep the current preferences in memory. */
    }
  }, [loaded, preferences, storageKey])

  return { preferences, setPreferences }
}

export function ProductColumnOptions({
  preferences,
  onChange,
}: {
  preferences: typeof defaults
  onChange: (preferences: typeof defaults) => void
}) {
  return (
    <fieldset className="product-column-options">
      <legend>
        <Columns2 aria-hidden="true" />
        Kolom
      </legend>
      <label>
        <input
          type="checkbox"
          checked={preferences.showStock}
          onChange={(event) => onChange({ ...preferences, showStock: event.target.checked })}
        />
        Stok
      </label>
      <label>
        <input
          type="checkbox"
          checked={preferences.showBarcode}
          onChange={(event) => onChange({ ...preferences, showBarcode: event.target.checked })}
        />
        Barcode
      </label>
    </fieldset>
  )
}

export function ProductTable({
  label,
  owner,
  preferences,
  onNameWidth,
  scrollRef,
  rows,
  footer,
}: {
  label: string
  owner: boolean
  preferences: typeof defaults
  onNameWidth: (width: number) => void
  scrollRef?: RefObject<HTMLDivElement | null>
  rows: ReactNode
  footer?: ReactNode
}) {
  const drag = useRef<{ x: number; width: number; max: number } | null>(null)

  return (
    <div
      ref={scrollRef}
      className="product-table-scroll"
      role="region"
      aria-label={label}
      tabIndex={0}
      style={{ '--product-name-width': `${preferences.nameWidth}px` } as CSSProperties}
    >
      <table className="product-table" role="table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">
              Nama Produk
              <span
                role="separator"
                tabIndex={0}
                aria-label="Lebar kolom Nama Produk"
                aria-orientation="vertical"
                aria-valuemin={minNameWidth}
                aria-valuemax={maxNameWidth}
                aria-valuenow={preferences.nameWidth}
                className="product-name-resize"
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0) return
                  const width = event.currentTarget.parentElement?.getBoundingClientRect().width
                  drag.current = {
                    x: event.clientX,
                    width: width ?? preferences.nameWidth,
                    max: availableNameWidth(event.currentTarget),
                  }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId) || !drag.current)
                    return
                  const { x, width, max } = drag.current
                  onNameWidth(clampWidth(Math.round(width + event.clientX - x), max))
                }}
                onLostPointerCapture={() => {
                  drag.current = null
                }}
                onKeyDown={(event) => {
                  const max = availableNameWidth(event.currentTarget)
                  const width = Math.min(preferences.nameWidth, max)
                  let next
                  switch (event.key) {
                    case 'ArrowLeft':
                      next = width - 16
                      break
                    case 'ArrowRight':
                      next = width + 16
                      break
                    case 'Home':
                      next = minNameWidth
                      break
                    case 'End':
                      next = max
                      break
                    default:
                      return
                  }
                  event.preventDefault()
                  onNameWidth(clampWidth(next, max))
                }}
              >
                <GripVertical aria-hidden="true" />
              </span>
            </th>
            {preferences.showBarcode && <th scope="col">Barcode</th>}
            {preferences.showStock && <th scope="col">Stok</th>}
            {owner && <th scope="col">Harga Beli</th>}
            <th scope="col">Harga Jual</th>
            {owner && <th scope="col">Catatan</th>}
            {owner && (
              <th scope="col" className="text-center">
                Aksi
              </th>
            )}
          </tr>
        </thead>
        <tbody role="rowgroup">{rows}</tbody>
      </table>
      {footer}
    </div>
  )
}

function clampWidth(value: number, max: number) {
  return Math.max(minNameWidth, Math.min(max, value))
}

function availableNameWidth(handle: HTMLElement) {
  const container = handle.closest('.product-table-scroll')
  return clampWidth(Math.floor((container?.clientWidth ?? maxNameWidth) * 0.7), maxNameWidth)
}
