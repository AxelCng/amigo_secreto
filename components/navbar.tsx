'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useEffect, useState } from 'react'
import type { Profile } from '@/types/database'

export default function Navbar() {
  const router = useRouter()
  const supabase = createClient()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()
        if (data) setProfile(data)
      }
    }
    loadProfile()
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <nav className="bg-white/80 backdrop-blur-md border-b border-slate-100 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-xl">
            <span>🎁</span>
            <span className="text-emerald-700 hidden sm:inline">Amigo Secreto</span>
          </Link>

          {/* Nav Links */}
          <div className="hidden md:flex items-center gap-6">
            <Link
              href="/dashboard"
              className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
            >
              Mis Grupos
            </Link>
            <Link
              href="/groups/create"
              className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
            >
              Crear Grupo
            </Link>
            <Link
              href="/groups/join"
              className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
            >
              Unirse
            </Link>
          </div>

          {/* User Menu */}
          <div className="flex items-center gap-4">
            {profile && (
              <div className="relative">
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-2 btn-ghost"
                >
                  <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-sm">
                    {profile.display_name.charAt(0).toUpperCase()}
                  </div>
                  <span className="hidden sm:inline text-sm font-medium">
                    {profile.display_name}
                  </span>
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-12 bg-white rounded-xl shadow-xl border border-slate-100 py-2 w-48 z-20">
                      <div className="px-4 py-2 border-b border-slate-100">
                        <p className="text-sm font-semibold text-slate-800">
                          {profile.display_name}
                        </p>
                        <p className="text-xs text-slate-400">
                          @{profile.username}
                        </p>
                      </div>
                      <div className="md:hidden">
                        <Link
                          href="/dashboard"
                          className="block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                          onClick={() => setMenuOpen(false)}
                        >
                          📋 Mis Grupos
                        </Link>
                        <Link
                          href="/groups/create"
                          className="block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                          onClick={() => setMenuOpen(false)}
                        >
                          ➕ Crear Grupo
                        </Link>
                        <Link
                          href="/groups/join"
                          className="block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                          onClick={() => setMenuOpen(false)}
                        >
                          🔗 Unirse
                        </Link>
                      </div>
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                      >
                        🚪 Cerrar sesión
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
