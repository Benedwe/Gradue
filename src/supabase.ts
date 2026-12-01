import type { Session, SupabaseClient } from '@supabase/supabase-js'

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

export type UsernameAuthAction = 'sign_up' | 'sign_in' | 'password_reset'

export type UsernameAuthResponse = {
  ok?: boolean
  verificationRequired?: boolean
  session?: Pick<Session, 'access_token' | 'refresh_token'> | null
}

export async function authenticateUsername(
  action: UsernameAuthAction,
  values: { username: string; email?: string; password?: string },
): Promise<UsernameAuthResponse> {
  const supabase = await getSupabaseClient()
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data, error } = await supabase.functions.invoke<UsernameAuthResponse>('username-auth', {
    body: { action, ...values },
  })
  if (error) throw error
  if (!data) throw new Error('The account service returned an empty response.')
  return data
}

export async function uploadGraduationPhoto(
  photo: Blob,
  path: string,
  onProgress: (progress: number) => void,
): Promise<string> {
  if (!url || !publishableKey || !isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }
  if (!/^(graduates\/[0-9a-f-]{36}\/[0-9a-f-]{36}|memories\/[0-9a-f-]{36}|congratulations\/[0-9a-f-]{36})\.webp$/.test(path)) {
    throw new Error('Invalid graduation photo path.')
  }

  const supabase = await getSupabaseClient()
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data: { session }, error } = await supabase.auth.getSession()
  if (error) throw error

  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  const photoUrl = `${url.replace(/\/$/, '')}/storage/v1/object/graduation-media/${encodedPath}`
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', photoUrl)
    request.timeout = 120_000
    request.setRequestHeader('apikey', publishableKey)
    request.setRequestHeader('Authorization', `Bearer ${session?.access_token ?? publishableKey}`)
    request.setRequestHeader('Cache-Control', 'max-age=3600')
    request.setRequestHeader('Content-Type', 'image/webp')
    request.setRequestHeader('x-upsert', 'false')
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100))
    })
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) {
        resolve()
        return
      }

      let message = `Photo upload failed (${request.status}).`
      try {
        const response = JSON.parse(request.responseText) as { message?: string; error?: string }
        message = response.message ?? response.error ?? message
      } catch {
        // Keep the status-based message for non-JSON storage errors.
      }
      reject(new Error(message))
    })
    request.addEventListener('error', () => reject(new Error('Photo upload failed. Check your connection and try again.')))
    request.addEventListener('abort', () => reject(new Error('Photo upload was cancelled.')))
    request.addEventListener('timeout', () => reject(new Error('Photo upload timed out. Check your connection and try again.')))
    request.send(photo)
  })

  return supabase.storage.from('graduation-media').getPublicUrl(path).data.publicUrl
}
