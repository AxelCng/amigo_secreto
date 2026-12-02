export type Profile = {
  id: string
  username: string
  display_name: string
  created_at: string
}

export type Group = {
  id: string
  name: string
  description: string | null
  budget: number | null
  event_date: string | null
  invite_code: string
  admin_id: string
  is_drawn: boolean
  is_revealed: boolean
  created_at: string
  admin?: Profile
}

export type GroupMember = {
  id: string
  group_id: string
  user_id: string
  joined_at: string
  profiles?: Profile
}

export type Assignment = {
  id: string
  group_id: string
  giver_id: string
  receiver_id: string
  created_at: string
  receiver?: Profile
  giver?: Profile
}

export type WishlistItem = {
  id: string
  user_id: string
  group_id: string
  name: string
  description: string | null
  url: string | null
  price: number | null
  is_claimed: boolean
  claimed_by: string | null
  created_at: string
}

export type GiftTracking = {
  id: string
  assignment_id: string
  gift_description: string | null
  status: 'planning' | 'bought' | 'wrapped' | 'delivered'
  notes: string | null
  updated_at: string
}

export type Message = {
  id: string
  group_id: string
  sender_id: string
  receiver_id: string
  content: string
  is_anonymous: boolean
  is_from_receiver?: boolean
  created_at: string
  sender?: Profile
}
