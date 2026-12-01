'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { generateInviteCode } from '@/lib/utils'

export default function CreateGroupPage() {
  const router = useRouter()
  const supabase = createClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [budget, setBudget] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const inviteCode = generateInviteCode()

      // Create the group
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
          name: name.trim(),
          description: description.trim() || null,
          budget: budget ? parseFloat(budget) : null,
          event_date: eventDate || null,
          invite_code: inviteCode,
          admin_id: user.id,
        })
        .select()
        .single()

      if (groupError) {
        setError('Error al crear el grupo: ' + groupError.message)
        return
      }

      // Add creator as a member
      const { error: memberError } = await supabase.from('group_members').insert({
        group_id: group.id,
        user_id: user.id,
      })

      if (memberError) {
        setError('Grupo creado, pero hubo un error al agregarte como miembro: ' + memberError.message)
        return
      }

      router.push(`/groups/${group.id}`)
    } catch {
      setError('Error inesperado. Intentá de nuevo.')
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
        <div className="text-5xl mb-3">🎄</div>
        <h1 className="text-3xl font-extrabold text-slate-800">
          Crear Grupo
        </h1>
        <p className="text-slate-500 mt-2">
          Configurá tu grupo de Amigo Secreto
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            ⚠️ {error}
          </div>
        )}

        <div>
          <label htmlFor="name" className="label">
            Nombre del grupo *
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Amigo Secreto Marketing 2026"
            className="input-field"
            required
            autoFocus
          />
        </div>

        <div>
          <label htmlFor="description" className="label">
            Descripción
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalles del intercambio..."
            className="input-field resize-none h-24"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="budget" className="label">
              Presupuesto máximo ($)
            </label>
            <input
              id="budget"
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="50"
              className="input-field"
              min="0"
              step="0.01"
            />
          </div>
          <div>
            <label htmlFor="eventDate" className="label">
              Fecha del evento
            </label>
            <input
              id="eventDate"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full"
        >
          {loading ? '⏳ Creando...' : '🎉 Crear Grupo'}
        </button>
      </form>
    </div>
  )
}
