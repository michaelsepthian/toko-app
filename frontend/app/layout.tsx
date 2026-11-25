import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { FontScaleProvider } from '@/components/ui/font-scale'
import './globals.css'

export const metadata: Metadata = {
  title: 'Toko Suhartini — Kasir',
  description: 'Aplikasi kasir toko kelontong yang sederhana dan mudah digunakan.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f3ed' },
    { media: '(prefers-color-scheme: dark)', color: '#191d1b' },
  ],
  userScalable: true,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="antialiased">
        <FontScaleProvider>{children}</FontScaleProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
