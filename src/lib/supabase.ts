import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Configuration Supabase manquante. Vérifiez le fichier .env.local.')
}

export const supabase = createClient(supabaseUrl, supabaseKey)

// Le catalogue utilise les mêmes permissions publiques, même si un admin
// dispose déjà d’une session dans cet onglet.
export const publicSupabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storageKey: 'sime-public-catalogue',
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})
