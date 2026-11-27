'use client'

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { GripHorizontal } from 'lucide-react'

const minimumHeight = 32
const initialHeight = 72
const heightLimit = 240

export function SaleTotal({ userId, amount }: { userId: number; amount: string }) {
  const storageKey = `toko:sale-total-height:${userId}`
  const [height, setHeight] = useState(initialHeight)
  const [maximum, setMaximum] = useState(heightLimit)
  const drag = useRef<{ y: number; height: number } | null>(null)
  const amountHeight = Math.min(height, maximum)

  useLayoutEffect(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey))
      setHeight(
        Number.isInteger(saved) && saved >= minimumHeight && saved <= heightLimit
          ? saved
          : initialHeight,
      )
    } catch {
      /* Ukuran tetap bisa disesuaikan saat penyimpanan browser tidak tersedia. */
    }
  }, [storageKey])

  useLayoutEffect(() => {
    const measure = () =>
      setMaximum(Math.max(initialHeight, Math.min(heightLimit, Math.floor(innerHeight * 0.26))))
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  function resize(next: number) {
    const value = Math.max(minimumHeight, Math.min(maximum, Math.round(next)))
    setHeight(value)
    try {
      localStorage.setItem(storageKey, String(value))
    } catch {
      /* Penyimpanan opsional. */
    }
  }

  return (
    <div
      className="sale-total"
      style={
        {
          '--sale-total-height': `${amountHeight}px`,
          '--sale-total-characters': amount.length,
        } as CSSProperties
      }
    >
      <div
        className="sale-total-divider"
        role="separator"
        tabIndex={0}
        aria-label="Atur tinggi total belanja"
        aria-orientation="horizontal"
        aria-controls="sale-total-amount"
        aria-valuemin={minimumHeight}
        aria-valuemax={maximum}
        aria-valuenow={amountHeight}
        title="Tarik ke atas atau ke bawah untuk mengatur tinggi total belanja"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          event.currentTarget.focus({ preventScroll: true })
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { y: event.clientY, height: amountHeight }
        }}
        onPointerMove={(event) => {
          if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
            resize(drag.current.height + drag.current.y - event.clientY)
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onDoubleClick={() => resize(initialHeight)}
        onKeyDown={(event) => {
          const next =
            event.key === 'ArrowUp'
              ? amountHeight + 12
              : event.key === 'ArrowDown'
                ? amountHeight - 12
                : event.key === 'Home'
                  ? minimumHeight
                  : event.key === 'End'
                    ? maximum
                    : null
          if (next === null) return
          event.preventDefault()
          resize(next)
        }}
      >
        <GripHorizontal aria-hidden="true" />
      </div>
      <span>Total Belanja</span>
      <div className="sale-total-amount">
        <strong id="sale-total-amount">{amount}</strong>
      </div>
    </div>
  )
}
