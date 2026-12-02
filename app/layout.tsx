import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Amigo Secreto 🎁',
  description: 'Organiza el amigo secreto con tu equipo de trabajo',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50 text-slate-800 antialiased">
        {children}
      </body>
    </html>
  )
}
