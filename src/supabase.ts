import type { SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const parsedUrl = new URL(value)
    const isHttps = parsedUrl.protocol === 'https:'
    const isLocalDevelopmentUrl =
      !import.meta.env.PROD &&
      parsedUrl.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)

    return isHttps || isLocalDevelopmentUrl
  } catch {
    return false
  }
}

export const isSupabaseConfigured =
  Boolean(url && publishableKey && isAllowedSupabaseUrl(url))

let supabaseClientPromise: Promise<SupabaseClient> | null = null

export function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured || !url || !publishableKey) {
    return Promise.resolve(null)
  }

  supabaseClientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, publishableKey),
  )

  return supabaseClientPromise
}
