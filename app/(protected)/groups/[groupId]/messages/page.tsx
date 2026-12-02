'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Message } from '@/types/database'

export default function MessagesPage({ params }: { params: { groupId: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [userId, setUserId] = useState('')
  const [isDrawn, setIsDrawn] = useState(false)
  const [isRevealed, setIsRevealed] = useState(false)

  // Hilo 1: conversación con la persona a la que le regalo (soy su amigo secreto)
  const [giverThreadMessages, setGiverThreadMessages] = useState<Message[]>([])
  const [receiverId, setReceiverId] = useState('')
  const [receiverName, setReceiverName] = useState('')

  // Hilo 2: conversación con mi amigo secreto (soy quien recibe el regalo)
  const [santaThreadMessages, setSantaThreadMessages] = useState<Message[]>([])
  const [santaName, setSantaName] = useState<string | null>(null)

  const [newMessage, setNewMessage] = useState('')
  const [activeTab, setActiveTab] = useState<'to_receiver' | 'with_santa'>('to_receiver')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    setUserId(user.id)

    const { data: group } = await supabase
      .from('groups')
      .select('is_drawn, is_revealed')
      .eq('id', params.groupId)
      .single()

    if (group) {
      setIsDrawn(group.is_drawn)
      setIsRevealed(group.is_revealed)
    }

    if (!group?.is_drawn) {
      setLoading(false)
      return
    }

    // A quién le regalo
    const { data: myAssignment } = await supabase
      .from('assignments')
      .select('receiver_id')
      .eq('group_id', params.groupId)
      .eq('giver_id', user.id)
      .single()

    const targetReceiverId = myAssignment?.receiver_id || ''
    if (targetReceiverId) {
      setReceiverId(targetReceiverId)
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', targetReceiverId)
        .single()
      if (profile) setReceiverName(profile.display_name)
    }

    // Quién es mi amigo secreto (solo visible cuando se revela el sorteo)
    if (group.is_revealed) {
      const { data: giverAssignment } = await supabase
        .from('assignments')
        .select('giver_id')
        .eq('group_id', params.groupId)
        .eq('receiver_id', user.id)
        .single()

      if (giverAssignment) {
        const { data: giverProfile } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('id', giverAssignment.giver_id)
          .single()
        if (giverProfile) setSantaName(giverProfile.display_name)
      }
    }

    // Cargar todos mis mensajes en este grupo (RLS filtra donde soy sender o receiver)
    const { data: allMessages } = await supabase
      .from('messages')
      .select('*')
      .eq('group_id', params.groupId)
      .order('created_at', { ascending: true })

    if (allMessages) {
      // Hilo 1: yo como amigo secreto <-> mi asignado
      const forMyReceiver = allMessages.filter(
        (m) =>
          (m.sender_id === user.id && m.receiver_id === targetReceiverId && !m.is_from_receiver) ||
          (m.sender_id === targetReceiverId && m.receiver_id === user.id && m.is_from_receiver)
      )
      setGiverThreadMessages(forMyReceiver)

      // Hilo 2: mi amigo secreto <-> yo como receptor
      const withMySanta = allMessages.filter(
        (m) =>
          (m.receiver_id === user.id && !m.is_from_receiver) ||
          (m.sender_id === user.id && m.is_from_receiver)
      )
      setSantaThreadMessages(withMySanta)
    }

    setLoading(false)
  }, [params.groupId, router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Suscripción en tiempo real para recibir mensajes nuevos al instante
  useEffect(() => {
    if (!isDrawn) return

    const channel = supabase
      .channel(`messages:${params.groupId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${params.groupId}`,
        },
        () => {
          loadData()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [isDrawn, params.groupId, loadData, supabase])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [giverThreadMessages, santaThreadMessages, activeTab])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    const content = newMessage.trim()
    if (!content || sending) return
    setError('')
    setSending(true)

    try {
      if (activeTab === 'to_receiver') {
        if (!receiverId) return
        const { error: sendError } = await supabase.from('messages').insert({
          group_id: params.groupId,
          sender_id: userId,
          receiver_id: receiverId,
          content,
          is_anonymous: !isRevealed,
          is_from_receiver: false,
        })
        if (sendError) {
          setError('No se pudo enviar el mensaje: ' + sendError.message)
          return
        }
      } else {
        const { error: replyError } = await supabase.rpc('reply_to_secret_santa', {
          p_group_id: params.groupId,
          p_content: content,
        })
        if (replyError) {
          setError('No se pudo enviar tu respuesta: ' + replyError.message)
          return
        }
      }

      setNewMessage('')
      await loadData()
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="text-5xl animate-bounce-slow">💬</div>
      </div>
    )
  }

  if (!isDrawn) {
    return (
      <div className="card text-center py-16">
        <div className="text-6xl mb-4">🤐</div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">
          Todavía no se realizó el sorteo
        </h2>
        <p className="text-slate-500">
          Los mensajes anónimos se habilitan después del sorteo.
        </p>
      </div>
    )
  }

  const currentMessages =
    activeTab === 'to_receiver' ? giverThreadMessages : santaThreadMessages

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* Selector de conversación */}
      <div className="grid grid-cols-2 gap-1.5 bg-white rounded-xl p-1 shadow-sm border border-slate-100">
        <button
          onClick={() => setActiveTab('to_receiver')}
          className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all truncate ${
            activeTab === 'to_receiver'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          🎁 Para {receiverName.split(' ')[0]} ({giverThreadMessages.length})
        </button>
        <button
          onClick={() => setActiveTab('with_santa')}
          className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all truncate ${
            activeTab === 'with_santa'
              ? 'bg-purple-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          🕵️ Mi amigo secreto ({santaThreadMessages.length})
        </button>
      </div>

      {/* Chat */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          {activeTab === 'to_receiver' ? (
            <h3 className="font-bold text-emerald-800">
              🎁 Chat con {receiverName}
              {!isRevealed && (
                <span className="text-xs sm:text-sm font-normal text-slate-400 ml-2">
                  (tú eres anónimo)
                </span>
              )}
            </h3>
          ) : (
            <h3 className="font-bold text-purple-800">
              🕵️ Chat con {isRevealed && santaName ? santaName : 'tu Amigo Secreto'}
              {!isRevealed && (
                <span className="text-xs sm:text-sm font-normal text-slate-400 ml-2">
                  (identidad oculta)
                </span>
              )}
            </h3>
          )}
          <button
            type="button"
            onClick={() => loadData()}
            className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg hover:bg-slate-100"
            title="Actualizar mensajes"
          >
            🔄
          </button>
        </div>

        <div className="space-y-3 mb-4 h-[48vh] sm:h-96 overflow-y-auto pr-1">
          {currentMessages.length === 0 ? (
            <p className="text-center text-slate-400 py-12 text-sm">
              {activeTab === 'to_receiver'
                ? 'Aún no le enviaste mensajes. ¡Envía una pista o pregúntale qué le gustaría recibir! 🕵️'
                : 'Tu amigo secreto aún no te escribe, pero puedes dejarle un mensaje o pista aquí 👇'}
            </p>
          ) : (
            currentMessages.map((msg) => {
              const isMine = msg.sender_id === userId
              const bubbleClass = isMine
                ? activeTab === 'to_receiver'
                  ? 'bg-emerald-600 text-white rounded-br-sm'
                  : 'bg-purple-600 text-white rounded-br-sm'
                : activeTab === 'to_receiver'
                  ? 'bg-slate-100 text-slate-800 rounded-bl-sm'
                  : 'bg-purple-100 text-purple-900 rounded-bl-sm'
              const timeClass = isMine
                ? 'text-white/75 text-right'
                : activeTab === 'to_receiver'
                  ? 'text-slate-400'
                  : 'text-purple-500'

              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`px-4 py-2.5 rounded-2xl max-w-[85%] sm:max-w-sm ${bubbleClass}`}>
                    <p className="text-sm sm:text-base break-words">{msg.content}</p>
                    <p className={`text-[11px] mt-1 ${timeClass}`}>
                      {new Date(msg.created_at).toLocaleString('es-ES', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </p>
                  </div>
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={
              activeTab === 'to_receiver'
                ? `Escribe una pista para ${receiverName.split(' ')[0]}...`
                : 'Responde o deja una pista a tu amigo secreto...'
            }
            className="input-field flex-1"
          />
          <button
            type="submit"
            disabled={sending || !newMessage.trim()}
            className="btn-primary !px-4 shrink-0"
          >
            {sending ? '⏳' : '📤'}
          </button>
        </form>
      </div>
    </div>
  )
}
