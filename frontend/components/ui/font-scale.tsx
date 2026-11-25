'use client'

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'

export const fontScales = [1, 1.5, 2, 2.5] as const
type FontScale = (typeof fontScales)[number]
const storageKey = 'toko:font-scale'
const FontScaleContext = createContext({
  scale: 1 as FontScale,
  setScale: (_scale: FontScale) => {},
})

export function FontScaleProvider({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState<FontScale>(1)

  useLayoutEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      setScale(fontScales.find((value) => String(value) === stored) ?? 1)
    } catch {
      // The interface can still use a temporary setting.
    }
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--font-scale', String(scale))
    root.toggleAttribute('data-large-text', scale > 1)
  }, [scale])

  function changeScale(next: FontScale) {
    setScale(next)
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      // Keep the selected scale for the current session.
    }
  }

  return <FontScaleContext value={{ scale, setScale: changeScale }}>{children}</FontScaleContext>
}

export function useFontScale() {
  return useContext(FontScaleContext)
}
