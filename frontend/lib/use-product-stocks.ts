'use client'

import { useEffect, useRef, useState } from 'react'
import { api, message } from './api'
import type { Product, ProductStock } from './types'

export function useProductStocks(products: Product[]) {
  const loaded = useRef(new Map<number, ProductStock>())
  const [rows, setRows] = useState(loaded.current)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const ids = products.map(({ id }) => id).join(',')

  useEffect(() => {
    if (!ids) return
    const missing = ids
      .split(',')
      .map(Number)
      .filter((id) => !loaded.current.has(id))
    if (!missing.length) {
      setError('')
      return
    }
    let current = true
    setError('')
    async function load() {
      const requests: Promise<ProductStock[]>[] = []
      for (let offset = 0; offset < missing.length; offset += 50) {
        const params = new URLSearchParams()
        for (const id of missing.slice(offset, offset + 50)) params.append('produk_id', String(id))
        requests.push(
          api<ProductStock[]>(`/stok/produk?${params}`).then((rows) => {
            if (!Array.isArray(rows)) throw new Error('Respons stok produk tidak valid.')
            return rows
          }),
        )
      }
      const results = await Promise.allSettled(requests)
      if (!current) return
      const next = new Map(loaded.current)
      for (const result of results) {
        if (result.status === 'fulfilled') {
          for (const row of result.value) next.set(row.id, row)
        } else {
          setError(message(result.reason))
        }
      }
      loaded.current = next
      setRows(next)
    }
    void load()
    return () => {
      current = false
    }
  }, [ids, revision])

  return {
    rows,
    error,
    retry: () => setRevision((previous) => previous + 1),
    refresh: () => {
      loaded.current = new Map()
      setRows(loaded.current)
      setRevision((previous) => previous + 1)
    },
  }
}
