import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase env vars are missing. Copy .env.example to .env and fill in your project values.'
  )
}

/**
 * Frontend Supabase client — used ONLY for Auth session management
 * (login/register/logout/session refresh) per the architecture in the
 * Project Bible. All data reads/writes (subjects, materials, chats) go
 * through the backend API, never directly from the client.
 */
export const supabase = createClient(supabaseUrl ?? '', supabaseAnonKey ?? '')
