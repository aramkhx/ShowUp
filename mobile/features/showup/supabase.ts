// Read-only Supabase client for event details and names (the anon key, like the web app).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { showup } from '@/constants/showup'

let client: SupabaseClient | null | undefined
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  client =
    showup.supabaseUrl && showup.supabaseAnonKey
      ? createClient(showup.supabaseUrl, showup.supabaseAnonKey, { auth: { persistSession: false } })
      : null
  return client
}

export type PosterColor = 'blue' | 'gold' | 'night'

export type EventDetailsRow = {
  event_pda: string
  title: string
  place: string
  place_detail: string
  banner_url: string | null
  poster_color: PosterColor
}

export const DETAIL_COLS = 'event_pda,title,place,place_detail,banner_url,poster_color'

/** The name a wallet saved in the web app, or null. */
export async function displayName(wallet: string): Promise<string | null> {
  const sb = getSupabase()
  if (!sb) return null
  const { data } = await sb.from('profiles').select('display_name').eq('wallet', wallet).maybeSingle()
  return (data?.display_name as string | undefined) ?? null
}
