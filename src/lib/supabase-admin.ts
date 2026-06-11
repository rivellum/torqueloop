import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Service-role client for server routes that must write regardless of RLS
// (lp-submit lead capture, spend gate updates). Never import client-side.

let _admin: SupabaseClient<any, 'public', any> | null = null

export function supabaseAdmin() {
  if (!_admin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!url || !key) {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    }
    _admin = createClient(url, key, { auth: { persistSession: false } })
  }
  return _admin
}
