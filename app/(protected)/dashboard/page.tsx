'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { formatDate } from '@/lib/utils'
import type { Group } from '@/types/database'

export default function DashboardPage() {
  const router = useRouter()
  const supabase = createClient()
  const [groups, setGroups] = useState<Group[]>([])
  const [displayName, setDisplayName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      // Load profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .single()
      if (profile) setDisplayName(profile.display_name)

      // Load groups the user belongs to
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)

      if (memberships && memberships.length > 0) {
        const groupIds = memberships.map((m) => m.group_id)
        const { data: groupsData } = await supabase
          .from('groups')
          .select('*')
          .in('id', groupIds)
          .order('created_at', { ascending: false })
        if (groupsData) setGroups(groupsData)
      }

      setLoading(false)
    }
    load()
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="text-5xl animate-bounce-slow mb-4">🎁</div>
          <p className="text-slate-500">Cargando...</p>
        </div>
      </div>
    )
  }

  function getStatusBadge(group: Group) {
    if (group.is_revealed) return <span className="badge-green">🎉 Revelado</span>
    if (group.is_drawn) return <span className="badge-blue">🎲 Sorteado</span>
    return <span className="badge-yellow">⏳ Esperando sorteo</span>
  }

  return (
    <div>
      {/* Welcome */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-slate-800">
          ¡Hola, {displayName.split(' ')[0]}! 🎄
        </h1>
        <p className="text-slate-500 mt-1">
          Estos son tus grupos de Amigo Secreto
        </p>
      </div>

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <Link href="/groups/create" className="btn-primary w-full sm:w-auto">
          ➕ Crear Grupo
        </Link>
        <Link href="/groups/join" className="btn-secondary w-full sm:w-auto">
          🔗 Unirse a Grupo
        </Link>
      </div>

      {/* Groups Grid */}
      {groups.length === 0 ? (
        <div className="card text-center py-16">
          <div className="text-6xl mb-4">🎄</div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">
            No estás en ningún grupo todavía
          </h2>
          <p className="text-slate-500 mb-6">
            Crea un grupo nuevo o únete a uno existente con un código de invitación.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/groups/create" className="btn-primary">
              ➕ Crear mi primer grupo
            </Link>
            <Link href="/groups/join" className="btn-secondary">
              🔗 Tengo un código
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map((group) => (
            <Link
              key={group.id}
              href={`/groups/${group.id}`}
              className="card-hover group cursor-pointer"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-lg font-bold text-slate-800 group-hover:text-emerald-700 transition-colors">
                  {group.name}
                </h3>
                {getStatusBadge(group)}
              </div>

              {group.description && (
                <p className="text-sm text-slate-500 mb-3 line-clamp-2">
                  {group.description}
                </p>
              )}

              <div className="flex flex-wrap gap-3 text-sm text-slate-500">
                {group.budget && (
                  <span>💰 ${group.budget}</span>
                )}
                {group.event_date && (
                  <span>📅 {formatDate(group.event_date)}</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
