'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export default function GroupLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: { groupId: string }
}) {
  const pathname = usePathname()
  const basePath = `/groups/${params.groupId}`

  const tabs = [
    { href: basePath, icon: '📋', label: 'General', exact: true },
    { href: `${basePath}/wishlist`, icon: '📝', label: 'Wishlist', exact: false },
    { href: `${basePath}/messages`, icon: '💬', label: 'Mensajes', exact: false },
    { href: `${basePath}/tracking`, icon: '🎁', label: 'Regalo', exact: false },
  ]

  function isActive(tab: { href: string; exact: boolean }) {
    if (tab.exact) return pathname === tab.href
    return pathname.startsWith(tab.href)
  }

  return (
    <div>
      {/* Back link */}
      <div className="mb-4">
        <Link href="/dashboard" className="text-emerald-600 hover:underline text-sm inline-flex items-center py-1">
          ← Volver a mis grupos
        </Link>
      </div>

      {/* Tabs: 4 columnas compactas en móvil, fila normal en desktop */}
      <div className="grid grid-cols-4 sm:flex gap-1 mb-6 bg-white rounded-xl p-1 shadow-sm border border-slate-100">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2 sm:px-4 py-2 sm:py-2.5 rounded-lg text-[11px] sm:text-sm font-medium transition-all text-center',
              isActive(tab)
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <span className="text-base sm:text-sm">{tab.icon}</span>
            <span>{tab.label}</span>
          </Link>
        ))}
      </div>

      {/* Page content */}
      {children}
    </div>
  )
}
