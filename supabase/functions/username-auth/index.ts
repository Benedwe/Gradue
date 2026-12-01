import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const publishableKey = Deno.env.get('SUPABASE_ANON_KEY')
const appOrigin = Deno.env.get('APP_ORIGIN')

if (!supabaseUrl || !serviceRoleKey || !publishableKey || !appOrigin) {
  throw new Error('Username auth function is missing required environment configuration.')
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const publicClient = createClient(supabaseUrl, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
})

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Origin': appOrigin,
  'Cache-Control': 'no-store',
  'Vary': 'Origin',
}

function respond(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders })
}

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function validUsername(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{2,29}$/.test(value)
}

function validEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed.' }, 405)

  const origin = request.headers.get('origin')
  if (origin && origin !== appOrigin) return respond({ error: 'Origin not allowed.' }, 403)

  let body: Record<string, unknown>
  try {
    body = await request.json() as Record<string, unknown>
  } catch {
    return respond({ error: 'Invalid request.' }, 400)
  }

  const action = body.action
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
  if (!validUsername(username) || !['sign_up', 'sign_in', 'password_reset'].includes(String(action))) {
    return respond({ error: 'Enter a valid user name and try again.' }, 400)
  }

  const forwardedIp = request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ??
    'unknown'
  const ipHash = await hash(forwardedIp)
  const usernameHash = await hash(username)
  const { data: allowed, error: rateLimitError } = await adminClient.rpc('consume_username_auth_rate_limit', {
    request_ip_hash: ipHash,
    request_action: action,
    request_username_hash: usernameHash,
  })
  if (rateLimitError) {
    console.error('Username authentication rate-limit check failed.', rateLimitError)
    return respond({ error: 'Sign-in is temporarily unavailable. Please try again later.' }, 503)
  }
  if (!allowed) return respond({ error: 'Too many attempts. Please wait before trying again.' }, 429)

  if (action === 'sign_up') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = body.password
    if (!validEmail(email) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return respond({ error: 'Use a valid recovery email and a password between 12 and 128 characters.' }, 400)
    }

    const { data: signup, error: signupError } = await publicClient.auth.signUp({
      email,
      password,
      options: {
        data: { username },
        emailRedirectTo: `${appOrigin}/create`,
      },
    })
    if (signupError || !signup.user) {
      if (signupError) console.error('Username account signup failed.', signupError)
      return respond({ error: 'We could not create that account. Check the details or try signing in.' }, 400)
    }
    if (!signup.user.identities?.length) {
      return respond({ error: 'We could not create that account. Check the details or try signing in.' }, 400)
    }

    const { error: usernameError } = await adminClient.from('auth_usernames').insert({
      user_id: signup.user.id,
      username,
    })
    if (usernameError) {
      console.error('Username registry insert failed.', usernameError)
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(signup.user.id)
      if (cleanupError) console.error('Could not roll back incomplete username signup.', cleanupError)
      return respond({ error: 'That user name could not be registered. Choose another and try again.' }, 409)
    }

    return respond({
      ok: true,
      verificationRequired: !signup.session,
      session: signup.session,
    }, 201)
  }

  const { data: usernameRecord, error: lookupError } = await adminClient
    .from('auth_usernames')
    .select('user_id')
    .eq('username', username)
    .maybeSingle()
  if (lookupError) {
    console.error('Username lookup failed.', lookupError)
    return respond({ error: 'Sign-in is temporarily unavailable. Please try again later.' }, 503)
  }
  if (!usernameRecord) {
    if (action === 'password_reset') return respond({ ok: true })
    return respond({ error: 'Invalid user name or password.' }, 401)
  }

  const { data: authUser, error: userError } = await adminClient.auth.admin.getUserById(usernameRecord.user_id)
  if (userError || !authUser.user?.email) {
    if (userError) console.error('Username account lookup failed.', userError)
    return respond({ error: 'Sign-in is temporarily unavailable. Please try again later.' }, 503)
  }

  if (action === 'password_reset') {
    const { error: resetError } = await publicClient.auth.resetPasswordForEmail(authUser.user.email, {
      redirectTo: `${appOrigin}/create?reset-password=1`,
    })
    if (resetError) {
      console.error('Password recovery request failed.', resetError)
      return respond({ error: 'We could not send a recovery email. Please try again later.' }, 503)
    }
    return respond({ ok: true })
  }

  if (typeof body.password !== 'string' || body.password.length < 1 || body.password.length > 128) {
    return respond({ error: 'Invalid user name or password.' }, 401)
  }
  const { data: signIn, error: signInError } = await publicClient.auth.signInWithPassword({
    email: authUser.user.email,
    password: body.password,
  })
  if (signInError || !signIn.session) {
    return respond({ error: 'Invalid user name or password.' }, 401)
  }

  return respond({ ok: true, session: signIn.session })
})
