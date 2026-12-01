'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Message, Profile } from '@/types/database'

export default function MessagesPage({ params }: { params: { groupId: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [userId, setUserId] = useState('')
  const [isDrawn, setIsDrawn] = useState(false)
  const [isRevealed, setIsRevealed] = useState(false)

  // Messages I sent (to my assigned person)
  const [sentMessages, setSentMessages] = useState<Message[]>([])
  const [receiverId, setReceiverId] = useState('')
  const [receiverName, setReceiverName] = useState('')

  // Messages I received (from my amigo secreto)
  const [receivedMessages, setReceivedMessages] = useState<Message[]>([])
  const [senderName, setSenderName] = useState<string | null>(null)

  const [newMessage, setNewMessage] = useState('')
  const [sendingTo, setSendingTo] = useState<'receiver' | 'sender'>('receiver')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Find who assigned to give to me (my secret santa)
  const [myGiverId, setMyGiverId] = useState('')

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

    if (!group?.is_drawn) { setLoading(false); return }

    // My assignment (I give to this person)
    const { data: myAssignment } = await supabase
      .from('assignments')
      .select('receiver_id')
      .eq('group_id', params.groupId)
      .eq('giver_id', user.id)
      .single()

    if (myAssignment) {
      setReceiverId(myAssignment.receiver_id)
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', myAssignment.receiver_id)
        .single()
      if (profile) setReceiverName(profile.display_name)
    }

    // Who is giving to me? (only visible once revealed)
    if (group.is_revealed) {
      const { data: giverAssignment } = await supabase
        .from('assignments')
        .select('giver_id')
        .eq('group_id', params.groupId)
        .eq('receiver_id', user.id)
        .single()
      if (giverAssignment) {
        setMyGiverId(giverAssignment.giver_id)
        const { data: giverProfile } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('id', giverAssignment.giver_id)
          .single()
        if (giverProfile) setSenderName(giverProfile.display_name)
      }
    }

    // Messages I sent to my person
    const { data: sent } = await supabase
      .from('messages')
      .select('*')
      .eq('group_id', params.groupId)
      .eq('sender_id', user.id)
      .eq('receiver_id', myAssignment?.receiver_id || '')
      .order('created_at')
    if (sent) setSentMessages(sent)

    // Messages I received from my amigo secreto
    const { data: received } = await supabase
      .from('messages')
      .select('*')
      .eq('group_id', params.groupId)
      .eq('receiver_id', user.id)
      .order('created_at')
    if (received) setReceivedMessages(received)

    setLoading(false)
  }, [params.groupId, router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [sentMessages, receivedMessages])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    const targetId = sendingTo === 'receiver' ? receiverId : myGiverId
    if (!newMessage.trim() || !targetId) return
    setSending(true)

    const { error: sendError } = await supabase.from('messages').insert({
      group_id: params.groupId,
      sender_id: userId,
      receiver_id: targetId,
      content: newMessage.trim(),
      is_anonymous: !isRevealed,
    })

    if (!sendError) {
      setNewMessage('')
      await loadData()
    }
    setSending(false)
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
          Todavía no se hizo el sorteo
        </h2>
        <p className="text-slate-500">
          Los mensajes anónimos se habilitan después del sorteo.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Tab: Send to my person / View from my secret santa */}
      <div className="grid grid-cols-2 gap-1.5 bg-white rounded-xl p-1 shadow-sm border border-slate-100">
        <button
          onClick={() => setSendingTo('receiver')}
          className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all truncate ${
            sendingTo === 'receiver'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          ✉️ A {receiverName.split(' ')[0]}
        </button>
        <button
          onClick={() => setSendingTo('sender')}
          className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all truncate ${
            sendingTo === 'sender'
              ? 'bg-purple-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          📨 De mi amigo ({receivedMessages.length})
        </button>
      </div>

      {/* Messages: To my assigned person */}
      {sendingTo === 'receiver' && (
        <div className="card">
          <h3 className="font-bold text-emerald-800 mb-4">
            ✉️ Mensajes a {receiverName}
            {!isRevealed && <span className="text-sm font-normal text-slate-400 ml-2">(anónimos)</span>}
          </h3>

          <div className="space-y-3 mb-4 max-h-96 overflow-y-auto">
            {sentMessages.length === 0 ? (
              <p className="text-center text-slate-400 py-8">
                No le enviaste mensajes todavía. ¡Mandá una pista! 🕵️
              </p>
            ) : (
              sentMessages.map((msg) => (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-emerald-100 text-emerald-800 px-4 py-2 rounded-2xl rounded-br-sm max-w-sm">
                    <p>{msg.content}</p>
                    <p className="text-xs text-emerald-500 mt-1 text-right">
                      {new Date(msg.created_at).toLocaleString('es-ES', {
                        hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short'
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Escribí un mensaje o pista anónima..."
              className="input-field flex-1"
              autoFocus
            />
            <button type="submit" disabled={sending || !newMessage.trim()} className="btn-primary !px-4">
              {sending ? '⏳' : '📤'}
            </button>
          </form>
        </div>
      )}

      {/* Messages: From my secret santa */}
      {sendingTo === 'sender' && (
        <div className="card">
          <h3 className="font-bold text-purple-800 mb-4">
            📨 Mensajes de {isRevealed && senderName ? senderName : 'tu Amigo Secreto 🤫'}
          </h3>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {receivedMessages.length === 0 ? (
              <p className="text-center text-slate-400 py-8">
                Tu amigo secreto no te envió mensajes todavía 😶
              </p>
            ) : (
              receivedMessages.map((msg) => (
                <div key={msg.id} className="flex justify-start">
                  <div className="bg-purple-100 text-purple-800 px-4 py-2 rounded-2xl rounded-bl-sm max-w-sm">
                    <p>{msg.content}</p>
                    <p className="text-xs text-purple-500 mt-1">
                      {new Date(msg.created_at).toLocaleString('es-ES', {
                        hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short'
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
