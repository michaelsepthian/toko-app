'use client'

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

export function DropdownLayer({
  children,
  className,
  anchorRef,
}: {
  children: ReactNode
  className: string
  anchorRef?: RefObject<HTMLElement | null>
}) {
  const popupRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const popup = popupRef.current
    // shortcut: older browsers use inline positioning, add a polyfill if legacy support is required.
    if (!popup?.showPopover) return
    const details = popup.parentElement instanceof HTMLDetailsElement ? popup.parentElement : null
    const anchor = anchorRef?.current ?? details?.querySelector('summary')
    if (!anchor) return

    const viewport = window.visualViewport
    const position = () => {
      const bounds = anchor.getBoundingClientRect()
      const left = (viewport?.offsetLeft ?? 0) + 8
      const top = (viewport?.offsetTop ?? 0) + 8
      const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16
      const bottom = top + (viewport?.height ?? window.innerHeight) - 16
      const below = Math.max(top, bounds.bottom + 6)
      const above = Math.min(bottom, bounds.top - 6)
      const spaceBelow = bottom - below
      const spaceAbove = above - top

      if (!details) popup.style.width = `${bounds.width}px`
      popup.style.maxWidth = `${right - left}px`
      const width = popup.offsetWidth
      const flip = spaceBelow < popup.scrollHeight && spaceAbove > spaceBelow
      const preferredLeft = details ? bounds.right - width : bounds.left
      popup.style.left = `${Math.max(left, Math.min(preferredLeft, right - width))}px`
      popup.style.top = flip ? 'auto' : `${below}px`
      popup.style.bottom = flip ? `${window.innerHeight - above}px` : 'auto'
      popup.style.setProperty(
        '--dropdown-space',
        `${Math.max(0, flip ? spaceAbove : spaceBelow)}px`,
      )
    }

    const resizeObserver = new ResizeObserver(position)
    function dismiss() {
      if (details) details.open = false
    }
    function stopPositioning() {
      resizeObserver.disconnect()
      window.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      window.removeEventListener('toko-close-popovers', dismiss)
    }
    const sync = () => {
      if (details && !details.open) {
        popup.hidePopover()
        stopPositioning()
        return
      }
      popup.showPopover()
      position()
      resizeObserver.observe(anchor)
      resizeObserver.observe(popup)
      window.addEventListener('scroll', position, true)
      window.addEventListener('resize', position)
      viewport?.addEventListener('resize', position)
      viewport?.addEventListener('scroll', position)
      if (details) window.addEventListener('toko-close-popovers', dismiss)
    }

    sync()
    details?.addEventListener('toggle', sync)
    return () => {
      details?.removeEventListener('toggle', sync)
      stopPositioning()
      popup.hidePopover()
    }
  }, [anchorRef])

  return (
    <div ref={popupRef} className={`dropdown-layer ${className}`} popover="manual">
      {children}
    </div>
  )
}
