'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function JoinGroupPage() {
  const router = useRouter()
  const supabase = createClient()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const normalizedCode = code.trim().toUpperCase()

      // Find the group by invite code
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .select('id, name, is_drawn')
        .eq('invite_code', normalizedCode)
        .single()

      if (groupError || !group) {
        setError('Código de invitación inválido. Verifica que esté bien escrito.')
        return
      }

      // Check if already a member
      const { data: existing } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', group.id)
        .eq('user_id', user.id)
        .single()

      if (existing) {
        // Already a member, just go to the group
        router.push(`/groups/${group.id}`)
        return
      }

      // Check if sorteo already happened
      if (group.is_drawn) {
        setError('El sorteo de este grupo ya se realizó. No se pueden agregar más participantes.')
        return
      }

      // Join the group
      const { error: joinError } = await supabase
        .from('group_members')
        .insert({
          group_id: group.id,
          user_id: user.id,
        })

      if (joinError) {
        setError('Error al unirse al grupo: ' + joinError.message)
        return
      }

      router.push(`/groups/${group.id}`)
    } catch {
      setError('Error inesperado. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-lg mx-auto">
      <div className="mb-6">
        <Link href="/dashboard" className="text-emerald-600 hover:underline text-sm">
          ← Volver al dashboard
        </Link>
      </div>

      <div className="text-center mb-8">
        <div className="text-5xl mb-3">🔗</div>
        <h1 className="text-3xl font-extrabold text-slate-800">
          Unirse a un Grupo
        </h1>
        <p className="text-slate-500 mt-2">
          Ingresa el código de invitación que te compartieron
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            ⚠️ {error}
          </div>
        )}

        <div>
          <label htmlFor="code" className="label">
            Código de invitación
          </label>
          <input
            id="code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Ej: ABC123"
            className="input-field text-center text-2xl tracking-[0.3em] font-mono uppercase"
            required
            autoFocus
            maxLength={6}
          />
          <p className="text-xs text-slate-400 mt-2 text-center">
            6 caracteres, lo encuentras en la página del grupo
          </p>
        </div>

        <button
          type="submit"
          disabled={loading || code.length < 6}
          className="btn-primary w-full"
        >
          {loading ? '⏳ Buscando grupo...' : '🎉 Unirse al Grupo'}
        </button>
      </form>
    </div>
  )
}
