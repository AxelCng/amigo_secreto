'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { GiftTracking, Profile } from '@/types/database'

const STATUS_OPTIONS: {
  value: GiftTracking['status']
  label: string
  emoji: string
  description: string
}[] = [
  {
    value: 'planning',
    label: 'Planeando',
    emoji: '🤔',
    description: 'Todavía viendo qué regalar',
  },
  {
    value: 'bought',
    label: 'Comprado',
    emoji: '🛍️',
    description: 'Ya tengo el regalo',
  },
  {
    value: 'wrapped',
    label: 'Envuelto',
    emoji: '🎀',
    description: 'Listo con papel y moño',
  },
  {
    value: 'delivered',
    label: 'Entregado',
    emoji: '🎁',
    description: 'Ya lo entregué',
  },
]

export default function TrackingPage({ params }: { params: { groupId: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [isDrawn, setIsDrawn] = useState(false)
  const [assignmentId, setAssignmentId] = useState<string | null>(null)
  const [receiverProfile, setReceiverProfile] = useState<Profile | null>(null)
  const [trackingId, setTrackingId] = useState<string | null>(null)
  const [giftDescription, setGiftDescription] = useState('')
  const [status, setStatus] = useState<GiftTracking['status']>('planning')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState(false)

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const { data: group } = await supabase
      .from('groups')
      .select('is_drawn')
      .eq('id', params.groupId)
      .single()

    if (!group?.is_drawn) {
      setIsDrawn(false)
      setLoading(false)
      return
    }
    setIsDrawn(true)

    const { data: assignment } = await supabase
      .from('assignments')
      .select('id, receiver_id')
      .eq('group_id', params.groupId)
      .eq('giver_id', user.id)
      .single()

    if (assignment) {
      setAssignmentId(assignment.id)

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', assignment.receiver_id)
        .single()
      if (profile) setReceiverProfile(profile)

      const { data: tracking } = await supabase
        .from('gift_tracking')
        .select('*')
        .eq('assignment_id', assignment.id)
        .single()

      if (tracking) {
        setTrackingId(tracking.id)
        setGiftDescription(tracking.gift_description || '')
        setStatus(tracking.status)
        setNotes(tracking.notes || '')
      }
    }

    setLoading(false)
  }, [params.groupId, router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!assignmentId) return
    setSaving(true)
    setSavedMsg(false)

    const payload = {
      assignment_id: assignmentId,
      gift_description: giftDescription.trim() || null,
      status,
      notes: notes.trim() || null,
      updated_at: new Date().toISOString(),
    }

    if (trackingId) {
      await supabase
        .from('gift_tracking')
        .update(payload)
        .eq('id', trackingId)
    } else {
      const { data } = await supabase
        .from('gift_tracking')
        .insert(payload)
        .select('id')
        .single()
      if (data) setTrackingId(data.id)
    }

    setSaving(false)
    setSavedMsg(true)
    setTimeout(() => setSavedMsg(false), 3000)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="text-5xl animate-bounce-slow">🎁</div>
      </div>
    )
  }

  if (!isDrawn) {
    return (
      <div className="card text-center py-16">
        <div className="text-6xl mb-4">⏳</div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">
          Todavía no se hizo el sorteo
        </h2>
        <p className="text-slate-500">
          Acá vas a poder llevar el seguimiento del regalo para tu amigo secreto.
        </p>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="card bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200">
        <h2 className="text-xl font-extrabold text-emerald-900">
          🎁 Seguimiento del regalo para {receiverProfile?.display_name}
        </h2>
        <p className="text-sm text-emerald-700 mt-1">
          Esta información es 100% privada, solo vos la podés ver.
        </p>
      </div>

      <form onSubmit={handleSave} className="card space-y-6">
        {/* Status selector */}
        <div>
          <label className="label">Estado del regalo</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={`p-3 rounded-xl border-2 text-left transition-all ${
                  status === opt.value
                    ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="text-2xl mb-1">{opt.emoji}</div>
                <div className="font-semibold text-sm text-slate-800">
                  {opt.label}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {opt.description}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Gift description */}
        <div>
          <label htmlFor="giftDescription" className="label">
            ¿Qué le vas a regalar?
          </label>
          <input
            id="giftDescription"
            type="text"
            value={giftDescription}
            onChange={(e) => setGiftDescription(e.target.value)}
            placeholder="Ej: Taza térmica + café de especialidad"
            className="input-field"
          />
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="label">
            Notas privadas
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Dónde comprarlo, talle, presupuesto, ideas..."
            className="input-field resize-none h-28"
          />
        </div>

        <div className="flex items-center gap-4">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? '⏳ Guardando...' : '💾 Guardar progreso'}
          </button>
          {savedMsg && (
            <span className="text-sm font-semibold text-emerald-600">
              ✅ ¡Guardado!
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
