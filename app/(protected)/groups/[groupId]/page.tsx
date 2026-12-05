'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { realizarSorteo } from '@/lib/sorteo'
import { formatDate } from '@/lib/utils'
import type { Group, GroupMember, Assignment, Profile } from '@/types/database'

export default function GroupPage({ params }: { params: { groupId: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [group, setGroup] = useState<Group | null>(null)
  const [members, setMembers] = useState<GroupMember[]>([])
  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [receiverProfile, setReceiverProfile] = useState<Profile | null>(null)
  const [userId, setUserId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [sorteoLoading, setSorteoLoading] = useState(false)
  const [undoLoading, setUndoLoading] = useState(false)
  const [revealLoading, setRevealLoading] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    setUserId(user.id)

    // Load group
    const { data: groupData } = await supabase
      .from('groups')
      .select('*')
      .eq('id', params.groupId)
      .single()
    if (!groupData) { router.push('/dashboard'); return }
    setGroup(groupData)

    // Load members with profiles
    const { data: membersData } = await supabase
      .from('group_members')
      .select('*, profiles(*)')
      .eq('group_id', params.groupId)
      .order('joined_at')
    if (membersData) {
      const isMember = membersData.some((m) => m.user_id === user.id)
      if (!isMember) {
        router.push('/dashboard')
        return
      }
      setMembers(membersData)
    }

    // Load my assignment (if sorteo done)
    if (groupData.is_drawn) {
      const { data: assignmentData } = await supabase
        .from('assignments')
        .select('*')
        .eq('group_id', params.groupId)
        .eq('giver_id', user.id)
        .single()

      if (assignmentData) {
        setAssignment(assignmentData)
        // Load receiver profile
        const { data: receiverData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', assignmentData.receiver_id)
          .single()
        if (receiverData) setReceiverProfile(receiverData)
      }
    } else {
      setAssignment(null)
      setReceiverProfile(null)
    }

    setLoading(false)
  }, [params.groupId, router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSorteo() {
    if (!group || sorteoLoading) return
    setError('')

    try {
      // Consultar estado y miembros frescos desde Supabase para no omitir a nadie recién unido
      const { data: freshGroup, error: groupErr } = await supabase
        .from('groups')
        .select('is_drawn')
        .eq('id', group.id)
        .single()

      if (groupErr || !freshGroup) {
        setError('No se pudo verificar el estado del grupo.')
        return
      }

      if (freshGroup.is_drawn) {
        await loadData()
        return
      }

      const { data: freshMembers, error: membersErr } = await supabase
        .from('group_members')
        .select('user_id')
        .eq('group_id', group.id)

      if (membersErr || !freshMembers) {
        setError('No se pudieron cargar los participantes actuales.')
        return
      }

      if (freshMembers.length < 3) {
        setError(`Se necesitan al menos 3 participantes. Hay ${freshMembers.length} actualmente.`)
        await loadData()
        return
      }

      const confirmed = window.confirm(
        `¿Confirmas realizar el sorteo ahora con los ${freshMembers.length} participantes actuales? Una vez sorteado no se podrán unir más personas.`
      )
      if (!confirmed) return

      setSorteoLoading(true)

      const memberIds = freshMembers.map((m) => m.user_id)
      const assignments = realizarSorteo(memberIds)

      // Insert all assignments
      const { error: insertError } = await supabase
        .from('assignments')
        .insert(
          assignments.map((a) => ({
            group_id: group.id,
            giver_id: a.giver_id,
            receiver_id: a.receiver_id,
          }))
        )

      if (insertError) {
        setError('Error al guardar el sorteo: ' + insertError.message)
        return
      }

      // Update group status
      const { error: updateError } = await supabase
        .from('groups')
        .update({ is_drawn: true })
        .eq('id', group.id)

      if (updateError) {
        setError('Error al actualizar el estado del grupo: ' + updateError.message)
        return
      }

      // Reload data
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error en el sorteo')
    } finally {
      setSorteoLoading(false)
    }
  }

  async function handleReveal() {
    if (!group || revealLoading) return
    const confirmed = window.confirm(
      '¿Seguro que quieres revelar todos los amigos secretos? Todos los participantes podrán ver quién les regaló.'
    )
    if (!confirmed) return

    setRevealLoading(true)
    setError('')
    try {
      const { error: revealError } = await supabase
        .from('groups')
        .update({ is_revealed: true })
        .eq('id', group.id)
      if (revealError) {
        setError('Error al revelar: ' + revealError.message)
        return
      }
      await loadData()
    } finally {
      setRevealLoading(false)
    }
  }

  async function handleUndoDraw() {
    if (!group || undoLoading) return

    const revealedWarning = group.is_revealed
      ? '\n\nEl sorteo ya fue revelado y no será posible ocultar la información que ya vieron los participantes.'
      : ''
    const confirmed = window.confirm(
      `¿Deshacer el sorteo de "${group.name}"? Se borrarán las asignaciones, el seguimiento de regalos y los mensajes del grupo. También se liberarán los regalos marcados.${revealedWarning}`
    )
    if (!confirmed) return

    setUndoLoading(true)
    setError('')
    try {
      const { error: undoError } = await supabase.rpc('undo_group_draw', {
        p_group_id: group.id,
      })

      if (undoError) {
        setError('No se pudo deshacer el sorteo: ' + undoError.message)
        return
      }

      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado al deshacer el sorteo.')
    } finally {
      setUndoLoading(false)
    }
  }

  async function handleDeleteGroup() {
    if (!group || deleteLoading) return
    const confirmed = window.confirm(
      `¿Seguro que quieres eliminar el grupo "${group.name}"? Se borrarán únicamente este grupo, sus wishlists y mensajes. Tus demás grupos y usuarios no se verán afectados.`
    )
    if (!confirmed) return

    setDeleteLoading(true)
    setError('')
    try {
      const { error: deleteError } = await supabase
        .from('groups')
        .delete()
        .eq('id', group.id)

      if (deleteError) {
        setError('No se pudo eliminar el grupo: ' + deleteError.message)
        return
      }

      router.push('/dashboard')
      router.refresh()
    } finally {
      setDeleteLoading(false)
    }
  }

  function copyInviteCode() {
    if (!group) return
    navigator.clipboard.writeText(group.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading || !group) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="text-center">
          <div className="text-5xl animate-bounce-slow mb-4">🎁</div>
          <p className="text-slate-500">Cargando grupo...</p>
        </div>
      </div>
    )
  }

  const isAdmin = userId === group.admin_id

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* Group Header */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-800">{group.name}</h1>
            {group.description && (
              <p className="text-slate-500 mt-1">{group.description}</p>
            )}
            <div className="flex flex-wrap gap-4 mt-3 text-sm text-slate-500">
              {group.budget && <span>💰 Presupuesto: ${group.budget}</span>}
              {group.event_date && <span>📅 Fecha: {formatDate(group.event_date)}</span>}
              <span>👥 {members.length} participantes</span>
            </div>
          </div>
          <div>
            {group.is_revealed ? (
              <span className="badge-green text-sm">🎉 Revelado</span>
            ) : group.is_drawn ? (
              <span className="badge-blue text-sm">🎲 Sorteado</span>
            ) : (
              <span className="badge-yellow text-sm">⏳ Esperando sorteo</span>
            )}
          </div>
        </div>
      </div>

      {/* Invite Code */}
      {!group.is_drawn && (
        <div className="card bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200">
          <h3 className="font-bold text-emerald-800 mb-2">🔗 Código de invitación</h3>
          <div className="flex flex-wrap items-center gap-3">
            <code className="text-2xl sm:text-3xl font-mono font-bold tracking-[0.2em] sm:tracking-[0.3em] text-emerald-700 bg-white px-4 py-2 rounded-xl border-2 border-emerald-200">
              {group.invite_code}
            </code>
            <button
              onClick={copyInviteCode}
              className="btn-secondary !py-2 !px-4 text-sm flex-1 sm:flex-none"
            >
              {copied ? '✅ Copiado' : '📋 Copiar'}
            </button>
          </div>
          <p className="text-sm text-emerald-600 mt-2">
            Comparte este código con tus compañeros para que se unan al grupo.
          </p>
        </div>
      )}

      {/* Assignment Card (after sorteo) */}
      {group.is_drawn && assignment && receiverProfile && (
        <div className="card bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200">
          <h3 className="font-bold text-amber-800 mb-3">🎁 Tu amigo secreto es...</h3>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-amber-200 flex items-center justify-center text-2xl font-bold text-amber-800">
              {receiverProfile.display_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-2xl font-extrabold text-amber-900">
                {receiverProfile.display_name}
              </p>
              <p className="text-amber-600 text-sm">
                ¡No se lo cuentes a nadie! 🤫
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Revealed Assignments */}
      {group.is_revealed && (
        <div className="card bg-gradient-to-r from-purple-50 to-pink-50 border-purple-200">
          <h3 className="font-bold text-purple-800 mb-4 text-xl">
            🎉 ¡Amigos secretos revelados!
          </h3>
          <p className="text-purple-600 mb-4">
            ¡El misterio terminó! Estos fueron los amigos secretos:
          </p>
          <RevealedAssignments groupId={params.groupId} />
        </div>
      )}

      {/* Admin: Sorteo Button */}
      {isAdmin && !group.is_drawn && (
        <div className="card border-2 border-dashed border-emerald-300 bg-emerald-50/50">
          <h3 className="font-bold text-emerald-800 mb-2">🎲 Realizar Sorteo</h3>
          <p className="text-sm text-emerald-600 mb-4">
            {members.length < 3
              ? `Se necesitan al menos 3 participantes. Hay ${members.length} actualmente.`
              : `Hay ${members.length} participantes listos. ¿Lanzamos el sorteo?`}
          </p>
          <button
            onClick={handleSorteo}
            disabled={sorteoLoading || members.length < 3}
            className="btn-primary"
          >
            {sorteoLoading ? '⏳ Sorteando...' : '🎲 ¡Sortear ahora!'}
          </button>
        </div>
      )}

      {/* Admin: Reveal Button */}
      {isAdmin && group.is_drawn && !group.is_revealed && (
        <div className="card border-2 border-dashed border-purple-300 bg-purple-50/50">
          <h3 className="font-bold text-purple-800 mb-2">🎉 Revelar Amigos Secretos</h3>
          <p className="text-sm text-purple-600 mb-4">
            Al revelar, todos podrán ver quién era su amigo secreto.
          </p>
          <button
            onClick={handleReveal}
            disabled={revealLoading}
            className="bg-purple-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-purple-700 transition-all shadow-md"
          >
            {revealLoading ? '⏳ Revelando...' : '🎉 Revelar a todos'}
          </button>
        </div>
      )}

      {/* Admin: Undo Draw */}
      {isAdmin && group.is_drawn && (
        <div className="card border border-amber-200 bg-amber-50/50">
          <h3 className="font-bold text-amber-800 mb-2">↩️ Deshacer el sorteo</h3>
          <p className="text-sm text-amber-700 mb-4">
            Vuelve a habilitar el código de invitación para que se una alguien más y puedas sortear de nuevo.
          </p>
          <button
            onClick={handleUndoDraw}
            disabled={undoLoading}
            className="bg-amber-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-amber-700 transition-all shadow-md disabled:opacity-50"
          >
            {undoLoading ? '⏳ Deshaciendo...' : '↩️ Deshacer sorteo'}
          </button>
        </div>
      )}

      {/* Members List */}
      <div className="card">
        <h3 className="font-bold text-slate-800 mb-4">👥 Participantes ({members.length})</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {members.map((member) => {
            const profile = member.profiles as unknown as Profile
            if (!profile) return null
            return (
              <div
                key={member.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold">
                  {profile.display_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-slate-800">{profile.display_name}</p>
                  {member.user_id === group.admin_id && (
                    <span className="text-xs text-amber-600 font-semibold">👑 Admin</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Admin: Delete Group */}
      {isAdmin && (
        <div className="card border border-red-200 bg-red-50/40">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="font-bold text-red-800">🗑️ Eliminar este grupo</h3>
              <p className="text-sm text-red-600 mt-0.5">
                Solo elimina este grupo y su contenido; no afecta a tus demás grupos ni usuarios.
              </p>
            </div>
            <button
              onClick={handleDeleteGroup}
              disabled={deleteLoading}
              className="btn-danger w-full sm:w-auto shrink-0"
            >
              {deleteLoading ? '⏳ Eliminando...' : '🗑️ Eliminar grupo'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function RevealedAssignments({ groupId }: { groupId: string }) {
  const supabase = createClient()
  const [pairs, setPairs] = useState<{ giver: string; receiver: string }[]>([])

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('assignments')
        .select(`
          giver_id,
          receiver_id,
          giver:profiles!assignments_giver_id_fkey(display_name),
          receiver:profiles!assignments_receiver_id_fkey(display_name)
        `)
        .eq('group_id', groupId)

      if (data) {
        setPairs(
          data.map((d: Record<string, unknown>) => ({
            giver: (d.giver as Record<string, string>)?.display_name || '?',
            receiver: (d.receiver as Record<string, string>)?.display_name || '?',
          }))
        )
      }
    }
    load()
  }, [groupId])

  return (
    <div className="space-y-2">
      {pairs.map((pair, i) => (
        <div key={i} className="flex items-center gap-3 p-3 bg-white rounded-xl">
          <span className="font-semibold text-purple-800">{pair.giver}</span>
          <span className="text-purple-400">→</span>
          <span className="font-semibold text-pink-700">{pair.receiver}</span>
          <span>🎁</span>
        </div>
      ))}
    </div>
  )
}
