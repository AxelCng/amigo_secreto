'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatPrice, normalizeUrl } from '@/lib/utils'
import type { WishlistItem, Profile } from '@/types/database'

const MAX_WISHLIST_ITEMS = 3

export default function WishlistPage({ params }: { params: { groupId: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [userId, setUserId] = useState('')
  const [myItems, setMyItems] = useState<WishlistItem[]>([])
  const [receiverItems, setReceiverItems] = useState<WishlistItem[]>([])
  const [receiverProfile, setReceiverProfile] = useState<Profile | null>(null)
  const [isDrawn, setIsDrawn] = useState(false)
  const [loading, setLoading] = useState(true)

  // Form state
  const [showForm, setShowForm] = useState(false)
  const [itemName, setItemName] = useState('')
  const [itemDescription, setItemDescription] = useState('')
  const [itemUrl, setItemUrl] = useState('')
  const [itemPrice, setItemPrice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    setUserId(user.id)

    // Check group status
    const { data: group } = await supabase
      .from('groups')
      .select('is_drawn')
      .eq('id', params.groupId)
      .single()
    if (group) setIsDrawn(group.is_drawn)

    // Load my wishlist
    const { data: myData } = await supabase
      .from('wishlist_items')
      .select('*')
      .eq('group_id', params.groupId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    if (myData) setMyItems(myData)

    // Load assigned person's wishlist
    if (group?.is_drawn) {
      const { data: assignment } = await supabase
        .from('assignments')
        .select('receiver_id')
        .eq('group_id', params.groupId)
        .eq('giver_id', user.id)
        .single()

      if (assignment) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', assignment.receiver_id)
          .single()
        if (profile) setReceiverProfile(profile)

        const { data: items } = await supabase
          .from('wishlist_items')
          .select('*')
          .eq('group_id', params.groupId)
          .eq('user_id', assignment.receiver_id)
          .order('created_at', { ascending: false })
        if (items) setReceiverItems(items)
      }
    }

    setLoading(false)
  }, [params.groupId, router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!editingId && myItems.length >= MAX_WISHLIST_ITEMS) {
      setError(`Solo puedes agregar hasta ${MAX_WISHLIST_ITEMS} opciones en tu wishlist.`)
      return
    }

    setFormLoading(true)

    const itemData = {
      user_id: userId,
      group_id: params.groupId,
      name: itemName.trim(),
      description: itemDescription.trim() || null,
      url: normalizeUrl(itemUrl),
      price: itemPrice ? parseFloat(itemPrice) : null,
    }

    const { error: saveError } = editingId
      ? await supabase.from('wishlist_items').update(itemData).eq('id', editingId)
      : await supabase.from('wishlist_items').insert(itemData)

    if (saveError) {
      setError('No se pudo guardar el regalo: ' + saveError.message)
      setFormLoading(false)
      return
    }

    resetForm()
    await loadData()
    setFormLoading(false)
  }

  async function handleDelete(id: string) {
    if (!confirm('¿Eliminar este ítem?')) return
    setError('')
    const { error: delError } = await supabase.from('wishlist_items').delete().eq('id', id)
    if (delError) {
      setError('No se pudo eliminar: ' + delError.message)
      return
    }
    await loadData()
  }

  async function handleClaim(itemId: string, isClaimed: boolean) {
    setError('')
    const { error: claimError } = await supabase
      .from('wishlist_items')
      .update({
        is_claimed: !isClaimed,
        claimed_by: !isClaimed ? userId : null,
      })
      .eq('id', itemId)
    if (claimError) {
      setError('No se pudo actualizar: ' + claimError.message)
      return
    }
    await loadData()
  }

  function startEdit(item: WishlistItem) {
    setEditingId(item.id)
    setItemName(item.name)
    setItemDescription(item.description || '')
    setItemUrl(item.url || '')
    setItemPrice(item.price?.toString() || '')
    setShowForm(true)
  }

  function resetForm() {
    setShowForm(false)
    setEditingId(null)
    setItemName('')
    setItemDescription('')
    setItemUrl('')
    setItemPrice('')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="text-5xl animate-bounce-slow">📝</div>
      </div>
    )
  }

  const canAddMore = myItems.length < MAX_WISHLIST_ITEMS

  return (
    <div className="space-y-8">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* My Wishlist */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-800">
              📝 Mi Wishlist ({myItems.length}/{MAX_WISHLIST_ITEMS})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Puedes cargar hasta {MAX_WISHLIST_ITEMS} opciones de regalo (el link es opcional).
            </p>
          </div>
          {(canAddMore || showForm) && (
            <button
              onClick={() => { resetForm(); setShowForm(!showForm) }}
              className="btn-primary text-sm !px-4 !py-2 shrink-0"
            >
              {showForm ? '✕ Cancelar' : '➕ Agregar'}
            </button>
          )}
        </div>

        {/* Add/Edit Form */}
        {showForm && (
          <form onSubmit={handleSaveItem} className="card mb-4 space-y-4 border-2 border-emerald-200">
            <div>
              <label className="label">¿Qué te gustaría recibir? *</label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Ej: Auriculares Bluetooth"
                className="input-field"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Descripción</label>
              <textarea
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                placeholder="Color, modelo, detalles..."
                className="input-field resize-none h-20"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Link / URL (opcional)</label>
                <input
                  type="text"
                  value={itemUrl}
                  onChange={(e) => setItemUrl(e.target.value)}
                  placeholder="https://... o tienda.com/producto"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label">Precio estimado ($)</label>
                <input
                  type="number"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="30"
                  className="input-field"
                  min="0"
                  step="0.01"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={formLoading} className="btn-primary text-sm">
                {formLoading ? '⏳...' : editingId ? '💾 Guardar' : '➕ Agregar'}
              </button>
              <button type="button" onClick={resetForm} className="btn-ghost text-sm">
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* My Items */}
        {myItems.length === 0 ? (
          <div className="card text-center py-8 text-slate-500">
            <p className="text-4xl mb-2">🤔</p>
            <p>No agregaste nada todavía. ¡Cuéntanos qué te gustaría recibir!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {myItems.map((item) => (
              <div key={item.id} className="card flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <h4 className="font-semibold text-slate-800">{item.name}</h4>
                  {item.description && (
                    <p className="text-sm text-slate-500 mt-1">{item.description}</p>
                  )}
                  <div className="flex gap-3 mt-2 text-sm text-slate-400">
                    {item.price && <span>💰 {formatPrice(item.price)}</span>}
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:underline"
                      >
                        🔗 Ver link
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => startEdit(item)} className="btn-ghost text-sm">
                    ✏️ Editar
                  </button>
                  <button onClick={() => handleDelete(item.id)} className="btn-ghost text-sm text-red-500">
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assigned Person's Wishlist */}
      {isDrawn && receiverProfile && (
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 mb-4">
            🎁 Wishlist de {receiverProfile.display_name}
          </h2>

          {receiverItems.length === 0 ? (
            <div className="card text-center py-8 text-slate-500">
              <p className="text-4xl mb-2">😅</p>
              <p>{receiverProfile.display_name} no agregó nada todavía.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {receiverItems.map((item) => (
                <div
                  key={item.id}
                  className={`card flex flex-col sm:flex-row sm:items-center gap-3 ${
                    item.is_claimed ? 'bg-emerald-50 border-emerald-200' : ''
                  }`}
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className={`font-semibold ${item.is_claimed ? 'text-emerald-700' : 'text-slate-800'}`}>
                        {item.name}
                      </h4>
                      {item.is_claimed && (
                        <span className="badge-green text-xs">
                          {item.claimed_by === userId ? '✅ Lo vas a regalar' : '✅ Ya lo eligió alguien'}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-sm text-slate-500 mt-1">{item.description}</p>
                    )}
                    <div className="flex gap-3 mt-2 text-sm text-slate-400">
                      {item.price && <span>💰 {formatPrice(item.price)}</span>}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-600 hover:underline"
                        >
                          🔗 Ver link
                        </a>
                      )}
                    </div>
                  </div>
                  {!item.is_claimed || item.claimed_by === userId ? (
                    <button
                      onClick={() => handleClaim(item.id, item.is_claimed)}
                      className={item.is_claimed ? 'btn-ghost text-sm' : 'btn-secondary text-sm !px-4 !py-2'}
                    >
                      {item.is_claimed ? '↩️ Desmarcar' : '🎁 ¡Voy a regalar esto!'}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
