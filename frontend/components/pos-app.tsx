'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmationProvider, ResponsivePanel } from '@/components/ui/responsive-panel'
import { message, logout } from '@/lib/api'
import type { Transaction, User } from '@/lib/types'
import {
  defaultDevices,
  openDrawer,
  printReceipt,
  readDevices,
  type DeviceSettings,
} from '@/lib/hardware'
import { AuthGate } from './pos/auth-gate'
import { Checkout } from './pos/checkout'
import { SaleCheckout } from './pos/sale-checkout'
import { Masters, Inventory } from './pos/masters'
import { Products, type ProductDraftStatus, type ProductReviews } from './pos/products'
import { History } from './pos/history'
import { Devices } from './pos/devices'
import { ErrorBox } from './pos/common'
import { ShoppingPlan } from './pos/shopping-plan'
import { clearActionHash, useContentMotion, useDismissInteractions } from '@/lib/ui-interactions'
import { useNotice } from '@/lib/use-notice'
import { useWorkspaceData } from '@/lib/use-workspace-data'
import { WorkspaceHeader, type View } from './pos/workspace-header'

export function PosApp() {
  return (
    <AuthGate>
      {(user, onProfileUpdated) => (
        <ConfirmationProvider key={user.id}>
          <Workspace user={user} onProfileUpdated={onProfileUpdated} />
        </ConfirmationProvider>
      )}
    </AuthGate>
  )
}

function Workspace({
  user,
  onProfileUpdated,
}: {
  user: User
  onProfileUpdated: (profile: User) => void
}) {
  const owner = user.peran === 'PEMILIK'
  const [view, setView] = useState<View>('cashier')
  const [productReviews, setProductReviews] = useState<ProductReviews>(new Map())
  const [productDraftStatus, setProductDraftStatus] = useState<ProductDraftStatus>({
    count: 0,
    saving: false,
  })
  const [pendingView, setPendingView] = useState<View | null>(null)
  const { data, loading, error, setError, refresh, refreshStocks } = useWorkspaceData(
    owner,
    view === 'purchases',
  )
  const [notice, setNotice] = useNotice()
  const [devices, setDevices] = useState<DeviceSettings>(defaultDevices)
  const [lastSale, setLastSale] = useState<Transaction | null>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const navigationRef = useRef<HTMLDivElement>(null)
  const pinNavigation = view === 'products' || view === 'history' || view === 'shopping'
  const drawerBusy = useRef(false)
  const contentRef = useRef<HTMLDivElement>(null)
  useContentMotion(contentRef, view)
  useDismissInteractions()
  useEffect(() => {
    clearActionHash()
  }, [])
  useLayoutEffect(() => {
    const slot = navigationRef.current
    const nav = slot?.firstElementChild
    if (!pinNavigation || !slot || !(nav instanceof HTMLElement)) return
    const root = document.documentElement
    const top = 8
    const update = () =>
      slot.toggleAttribute('data-pinned', slot.getBoundingClientRect().top <= top)
    const measure = () => {
      const { left, width } = slot.getBoundingClientRect()
      const height = Math.ceil(nav.getBoundingClientRect().height)
      slot.style.setProperty('--pos-nav-left', `${left}px`)
      slot.style.setProperty('--pos-nav-width', `${width}px`)
      slot.style.setProperty('--pos-nav-height', `${height}px`)
      slot.style.setProperty('--pos-nav-shift', `${left + (width - root.clientWidth) / 2}px`)
      root.style.setProperty('--pos-nav-clearance', `${height + top * 2}px`)
      update()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    observer.observe(slot)
    if (headerRef.current) observer.observe(headerRef.current)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', update, { passive: true })
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', update)
      slot.removeAttribute('data-pinned')
      root.style.removeProperty('--pos-nav-clearance')
    }
  }, [pinNavigation])
  const [operationalDateHost, setOperationalDateHost] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    setDevices(readDevices())
  }, [])
  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const measure = () =>
      document.documentElement.style.setProperty(
        '--pos-header-height',
        `${header.getBoundingClientRect().height}px`,
      )
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    measure()
    return () => observer.disconnect()
  }, [])
  function navigate(next: View) {
    document
      .querySelectorAll<HTMLDetailsElement>(
        '.pos-more[open], .shopping-item-menu[open], .sale-shortcuts[open], .sale-product-options[open]',
      )
      .forEach((menu) => {
        menu.open = false
      })
    window.dispatchEvent(new Event('toko-close-popovers'))
    clearActionHash()
    setView(next)
  }

  async function drawer() {
    if (drawerBusy.current) return
    drawerBusy.current = true
    setError('')
    try {
      setNotice(await openDrawer(devices))
    } catch (err) {
      setNotice(`Buka laci belum berhasil: ${message(err)}`)
    } finally {
      drawerBusy.current = false
    }
  }
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        (event.target instanceof Element && event.target.closest('.confirmation-panel')) ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key !== 'F10'
      )
        return
      event.preventDefault()
      if (!event.repeat) void drawer()
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  async function print(sale: Transaction) {
    try {
      setNotice(await printReceipt(sale, data.payments, devices))
    } catch (err) {
      setError(`Transaksi tersimpan; cetak belum berhasil: ${message(err)}`)
    }
  }
  async function saved(record: Transaction, purchase: boolean, shouldPrint: boolean) {
    setNotice(purchase ? `${record.nomor} tersimpan.` : '')
    setError('')
    if (!purchase) setLastSale(record)
    if (purchase) await refreshStocks()
    if (!purchase && shouldPrint) await print(record)
    const method = data.payments.find((p) => p.id === record.metode_pembayaran_id)
    if (
      !purchase &&
      record.status === 'SELESAI' &&
      devices.autoDrawer &&
      method?.jenis === 'CASH'
    ) {
      try {
        setNotice(await openDrawer(devices))
      } catch (err) {
        setError(`Transaksi tersimpan; perintah laci gagal: ${message(err)}`)
      }
    }
  }
  return (
    <main className="pos-app min-h-screen bg-background text-foreground" data-view={view}>
      <div ref={headerRef} className="pos-header-shell">
        <WorkspaceHeader
          user={user}
          view={view}
          devices={devices}
          loading={loading}
          canPrintLastSale={lastSale !== null}
          navigationRef={navigationRef}
          operationalDateRef={setOperationalDateHost}
          onNavigate={(next) => {
            if (view === 'products' && next !== view && productDraftStatus.count) {
              const menu = headerRef.current?.querySelector<HTMLDetailsElement>('.pos-more[open]')
              if (menu) {
                menu.open = false
                menu.querySelector('summary')?.focus()
              }
              setPendingView(next)
              return
            }
            navigate(next)
          }}
          onDrawer={() => void drawer()}
          onRefresh={() => {
            void refresh(false, true)
            if (view === 'purchases') void refreshStocks()
          }}
          onPrintLastSale={() => {
            if (lastSale) void print(lastSale)
          }}
          onLogout={async () => {
            try {
              await logout()
            } catch (err) {
              setError(message(err))
            }
          }}
        />
        {error && (
          <div className="pos-error-banner flex items-center gap-2">
            <div className="flex-1">
              <ErrorBox>{error}</ErrorBox>
            </div>
            <Button variant="ghost" aria-label="Tutup pesan kesalahan" onClick={() => setError('')}>
              <X />
            </Button>
          </div>
        )}
      </div>
      {notice && (
        <div role="status" className="pos-toast">
          <span>{notice}</span>
          <button aria-label="Tutup pemberitahuan" onClick={() => setNotice('')}>
            <X className="size-4" />
          </button>
        </div>
      )}
      {view === 'products' && (
        <ResponsivePanel
          open={pendingView !== null}
          onClose={() => setPendingView(null)}
          title="Ada produk yang belum disimpan"
        >
          <p aria-live="polite">
            {productDraftStatus.saving
              ? 'Tunggu sampai penyimpanan harga selesai.'
              : productDraftStatus.count
                ? `Perubahan harga pada ${productDraftStatus.count} produk akan dibuang jika Anda meninggalkan menu ini.`
                : 'Semua perubahan harga sudah disimpan.'}
          </p>
          <div className="ui-dialog-actions">
            <Button
              type="button"
              variant="outline"
              data-autofocus
              onClick={() => setPendingView(null)}
            >
              Tetap di Produk
            </Button>
            <Button
              type="button"
              variant={productDraftStatus.count ? 'destructive' : 'default'}
              disabled={productDraftStatus.saving}
              onClick={() => {
                if (pendingView === null) return
                setPendingView(null)
                setProductDraftStatus({ count: 0, saving: false })
                navigate(pendingView)
              }}
            >
              Tinggalkan
            </Button>
          </div>
        </ResponsivePanel>
      )}
      <div ref={contentRef} className="pos-view-content">
        <SaleCheckout
          loading={loading}
          user={user}
          data={data}
          active={view === 'cashier'}
          operationalDateHost={operationalDateHost}
          onSaved={saved}
          onReprint={print}
        />
        {owner && (
          <Checkout
            loading={loading}
            user={user}
            data={data}
            purchase
            active={view === 'purchases'}
            onSaved={saved}
          />
        )}
        {view === 'purchases' && owner && <Inventory data={data} refresh={refreshStocks} />}
        {view === 'products' && (
          <Products
            loading={loading}
            data={data}
            refresh={refresh}
            owner={owner}
            userID={user.id}
            reviews={productReviews}
            setReviews={setProductReviews}
            onDraftStatus={setProductDraftStatus}
          />
        )}
        <ShoppingPlan
          active={view === 'shopping'}
          owner={owner}
          data={data}
          masterLoading={loading}
        />
        {view === 'history' && (
          <History
            data={data}
            owner={owner}
            refresh={refresh}
            print={print}
            storeName={devices.storeName}
            userID={user.id}
          />
        )}
        {view === 'masters' && owner && (
          <Masters
            data={data}
            refresh={refresh}
            currentUserId={user.id}
            onProfileUpdated={onProfileUpdated}
          />
        )}
        {view === 'devices' && <Devices owner={owner} settings={devices} onChange={setDevices} />}
      </div>
    </main>
  )
}
