import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { ArrowDown, ArrowRight, Menu, Search, Share2, Upload, X } from 'lucide-react'
import PortraitDisplay from './PortraitDisplay'
import type { Graduate } from './data'
import { authenticateUsername, getSupabaseClient, isSupabaseConfigured, uploadGraduationPhoto } from './supabase'
import './styles.css'

const navItems = [['Home','/'],['Create profile','/create'],['Graduates universe','/graduates'],['Hologram wall','/hologram-wall'],['Class memories','/memories'],['Congratulations','/congratulations'],['About','/about']] as const
const graduationTarget = Date.parse('2026-12-10T21:00:00.000Z') // Midnight on 11 December in Africa/Dar_es_Salaam.
const memoryPhotos = Array.from({ length: 27 }, (_, index) => `/memories/memory-${String(index + 1).padStart(2, '0')}.webp`)
const congratulationsPhotoPathPattern = /^congratulations\/(?:[0-9a-f-]{36}\/)?[0-9a-f-]{36}\.webp$/
const programmeGroups = [
  {
    institution: 'SJUCET',
    programmes: [
      'Bachelor of Science in Mechanical Engineering',
      'Bachelor of Science in Mechatronics Engineering',
      'Bachelor of Science in Electrical and Electronic Engineering (EEE)',
      'Bachelor of Science in Electronics and Computer Engineering',
      'Bachelor of Science in Electronics and Telecommunication Engineering (ETE)',
      'Bachelor of Science in Information Systems and Network Engineering (ISNE)',
      'Bachelor of Science in Civil Engineering (CE)',
      'Bachelor of Science in Quantity Surveying',
      'Bachelor of Science in Computer Engineering and Information Technology (CEIT)',
      'Bachelor of Science in Artificial Intelligence and Machine Learning',
      'Bachelor of Science in Computer Science',
      'Ordinary Diploma in Civil Engineering (CE)',
      'Ordinary Diploma in Electrical and Electronics Engineering (EEE)',
      'Ordinary Diploma in Electronics and Telecommunication Engineering (ECE)',
      'Ordinary Diploma in Mechanical Engineering (ME)',
      'Ordinary Diploma in Mechatronics Engineering',
      'Ordinary Diploma in Industrial Engineering and Manufacturing Systems',
      'Ordinary Diploma in Computer Engineering and Information Technology (CEIT)',
      'Ordinary Diploma in Information Technology (IT)',
    ],
  },
  {
    institution: 'SJCHS',
    programmes: [
      'Doctor of Medicine (MD)',
      'Diploma in Nursing and Midwifery',
      'Diploma in Pharmaceutical Sciences',
      'Diploma in Clinical Medicine',
    ],
  },
] as const
const catalogueProgrammes = programmeGroups.flatMap(({ programmes }) => programmes)

type CongratulationsMessage = {
  id: string
  sender_name: string
  message: string
  photo_path: string | null
  created_at: string
}

async function compressPhoto(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP photo.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a photo that is 5 MB or smaller.')
  }

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your photo could not be processed. Please try another image.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const compressed = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Your photo could not be processed. Please try another image.'))
      }, 'image/webp', 0.84)
    })

    if (compressed.size > 5 * 1024 * 1024) {
      throw new Error('The compressed photo is still too large. Choose a smaller image.')
    }
    return compressed
  } finally {
    bitmap.close()
  }
}

function useGraduateData() {
  const [graduates, setGraduates] = useState<Graduate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    let unsubscribeChannel: (() => void) | undefined
    async function loadGraduates() {
      try {
        const { graduates: seedGraduates } = await import('./data')
        const graduatesBySlug = new Map(isSupabaseConfigured ? [] : seedGraduates.map((graduate) => [graduate.slug, graduate]))
        let errorMessage = ''

        if (isSupabaseConfigured) {
          try {
            const supabase = await getSupabaseClient()
            if (!supabase) throw new Error('Supabase is not configured.')

            const databaseGraduates = new Map<string, Graduate>()
            const pageSize = 500
            for (let from = 0; ; from += pageSize) {
              const { data, error } = await supabase
                .from('graduates')
                .select('id, full_name, slug, registration_number, programme, graduation_year, photo_url, personal_message, entry_year, study_years, is_featured, owner_id, photo_storage_path')
                .eq('approval_status', 'approved')
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .range(from, from + pageSize - 1)

              if (error) throw error
              data?.forEach((graduate) => databaseGraduates.set(graduate.slug, {
                ...graduate,
                photo_url: graduate.photo_storage_path
                  ? supabase.storage.from('graduation-media').getPublicUrl(graduate.photo_storage_path).data.publicUrl
                  : graduate.photo_url,
                registration_number: graduate.registration_number ?? '',
              }))
              if (!data || data.length < pageSize) break
            }
            graduatesBySlug.clear()
            databaseGraduates.forEach((graduate, slug) => graduatesBySlug.set(slug, graduate))
          } catch {
            errorMessage = 'Some graduate profiles could not be loaded. Please refresh to try again.'
          }
        }

        if (!cancelled) {
          setGraduates(Array.from(graduatesBySlug.values()))
          setLoadError(errorMessage)
        }
      } catch {
        if (!cancelled) {
          setGraduates([])
          setLoadError('Graduate profiles could not be loaded. Please refresh to try again.')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    async function initialize() {
      await loadGraduates()
      if (cancelled || !isSupabaseConfigured) return

      const supabase = await getSupabaseClient()
      if (!supabase) return
      const channel = supabase
        .channel('public-graduate-profiles')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'graduates' }, () => {
          void loadGraduates()
        })
        .subscribe()
      unsubscribeChannel = () => { void supabase.removeChannel(channel) }
    }

    void initialize()

    return () => {
      cancelled = true
      unsubscribeChannel?.()
    }
  }, [])

  return { graduates, isLoading, loadError }
}

function useCurrentUser() {
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState('')
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    async function applySession(
      supabase: NonNullable<Awaited<ReturnType<typeof getSupabaseClient>>>,
      session: { user: { id: string } } | null,
    ) {
      if (!active) return
      setUserId(session?.user.id ?? '')
      if (!session) {
        setRole('')
        setIsLoading(false)
        return
      }
      const { data, error: roleError } = await supabase.rpc('current_user_role')
      if (roleError) throw roleError
      if (active) {
        setRole(typeof data === 'string' ? data : '')
        setIsLoading(false)
      }
    }

    if (!isSupabaseConfigured) {
      return
    }
    void getSupabaseClient().then(async (supabase) => {
      if (!supabase || !active) return
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      await applySession(supabase, session)
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        void applySession(supabase, nextSession).catch((cause: unknown) => {
          if (active) {
            setError(cause instanceof Error ? cause.message : 'Account permissions could not be checked.')
            setIsLoading(false)
          }
        })
      })
      unsubscribe = () => subscription.unsubscribe()
    }).catch((cause: unknown) => {
      if (active) {
        setError(cause instanceof Error ? cause.message : 'Account status could not be loaded.')
        setIsLoading(false)
      }
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  return { userId, role, isLoading, error }
}

type EventSettings = { event_title: string; ceremony_at: string; hologram_wall_enabled: boolean }
const defaultEventSettings: EventSettings = {
  event_title: '19th Graduation Ceremony',
  ceremony_at: '2026-12-10T21:00:00.000Z',
  hologram_wall_enabled: true,
}

function useEventSettings() {
  const [settings, setSettings] = useState(defaultEventSettings)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    let unsubscribe: (() => void) | undefined
    void getSupabaseClient().then((supabase) => {
      if (!supabase || !active) return
      const loadSettings = async () => {
        const { data, error: settingsError } = await supabase
          .from('event_settings')
          .select('event_title, ceremony_at, hologram_wall_enabled')
          .eq('setting_key', 'ceremony')
          .single()
        if (settingsError) throw settingsError
        if (active && data) setSettings(data)
      }
      void loadSettings().catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Event settings could not be loaded.')
      })
      const channel = supabase
        .channel('public-event-settings')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'event_settings' }, () => {
          void loadSettings().catch((cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : 'Event settings could not be refreshed.')
          })
        })
        .subscribe()
      unsubscribe = () => { void supabase.removeChannel(channel) }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Event settings could not be loaded.')
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  return { settings, error }
}

function Countdown() {
  const [remaining, setRemaining] = useState(0)
  const { settings } = useEventSettings()
  useEffect(() => {
    const target = Date.parse(settings.ceremony_at) || graduationTarget
    const updateRemaining = () => setRemaining(Math.max(0, target - Date.now()))
    updateRemaining()
    const timer = setInterval(updateRemaining, 1000)
    return () => clearInterval(timer)
  }, [settings.ceremony_at])
  if (remaining <= 0) return <div className="countdown complete" role="timer" aria-label={`${settings.event_title} is underway`}>THE FUTURE STARTS NOW</div>
  const seconds = Math.floor(remaining / 1000)
  const values = [Math.floor(seconds / 86400), Math.floor(seconds % 86400 / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
  const eventDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Dar_es_Salaam' }).format(Date.parse(settings.ceremony_at))
  return <div className="countdown" role="timer" aria-label={`Countdown to ${settings.event_title} on ${eventDate}: ${values[0]} days, ${values[1]} hours, ${values[2]} minutes and ${values[3]} seconds`}>{values.map((value, i) => <div className="count-unit" key={i}><strong>{String(value).padStart(2,'0')}</strong><span>{['DAYS','HOURS','MINUTES','SECONDS'][i]}</span></div>)}</div>
}

function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="app-shell"><a className="skip-link" href="#main-content">Skip to content</a><header className="topbar"><Link className="brand" to="/" aria-label="SJUIT: Into the Future — Beyond the Stars"><img className="brand-badge" src="/sjuit-badge.webp" alt="St. Joseph University in Tanzania official badge"/><span><b>SJUIT: INTO THE FUTURE</b><small>BEYOND THE STARS</small></span></Link><nav id="primary-navigation" className={open ? 'nav open' : 'nav'} aria-label="Primary navigation">{navItems.map(([label,path]) => <NavLink key={path} to={path} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav><button type="button" className="menu-button" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={open} aria-controls="primary-navigation">{open ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}</button></header><main id="main-content">{children}</main></div>
}

function Home() {
  const { settings } = useEventSettings()
  const eventDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Africa/Dar_es_Salaam' }).formatToParts(Date.parse(settings.ceremony_at))
  const eventDateParts = Object.fromEntries(eventDate.map(({ type, value }) => [type, value]))
  return <><section className="hero-section" aria-labelledby="home-title"><div className="hero-visual"><img className="hero-class-photo" src="/memories/memory-01.webp" alt="St. Joseph University Class of 2026 graduates together" width="1200" height="900" fetchPriority="high" decoding="async"/></div><div className="hero-grid" aria-hidden="true"/><div className="hero-copy"><p className="eyebrow hero-enter hero-enter-one">SJUIT: INTO THE FUTURE · 19TH GRADUATION CEREMONY</p><h1 id="home-title" className="hero-enter hero-enter-two">BEYOND THE<br/><em>STARS</em></h1><p className="tagline hero-enter hero-enter-three">Years of hard work, friendships and big dreams.<br/>Here’s to everything still ahead.</p><Countdown/><div className="hero-actions hero-enter hero-enter-four"><Link className="button primary" to="/create">CREATE YOUR PROFILE <ArrowRight size={17}/></Link><Link className="button ghost" to="/graduates">MEET THE CLASS <ArrowDown size={17}/></Link></div><p className="event-date"><time dateTime={settings.ceremony_at}><span>{eventDateParts.day}</span> {eventDateParts.month?.toUpperCase()} {eventDateParts.year}</time></p></div></section><section className="hologram-invitation" aria-labelledby="hologram-invitation-title"><div><p className="eyebrow">YOUR GRADUATION · YOUR STORY</p><h2 id="hologram-invitation-title">YOUR MOMENT.<br/>YOUR LEGACY.<br/><em>YOUR UNIVERSE.</em></h2>  <p>Add your photo and see it shine as a hologram in the SJUIT universe.</p><Link className="button primary" to="/create">CREATE YOUR HOLOGRAM <ArrowRight size={17}/></Link></div><div className="hologram-invitation-visual" aria-hidden="true"><div className="hologram-invitation-ring"/><img src="/sjuit-badge.webp" alt="" width="160" height="160" loading="lazy" decoding="async"/></div></section></>
}

function Studio() {
  const photoInputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [accountMode, setAccountMode] = useState<'sign_up' | 'sign_in'>('sign_up')
  const [accountUsername, setAccountUsername] = useState('')
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [accountPassword, setAccountPassword] = useState('')
  const [accountUserId, setAccountUserId] = useState('')
  const [ownedProfileSlug, setOwnedProfileSlug] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  const [accountMessage, setAccountMessage] = useState('')
  const [accountError, setAccountError] = useState('')
  const [recoverySession, setRecoverySession] = useState(() => new URLSearchParams(window.location.search).has('reset-password'))
  const [newPassword, setNewPassword] = useState('')
  const [photoConsent, setPhotoConsent] = useState(false)
  const [fullName, setFullName] = useState('')
  const [programme, setProgramme] = useState('')
  const [message, setMessage] = useState('')
  const [handle, setHandle] = useState('')
  const [imageUrl, setImageUrl] = useState<string>()
  const [photoBlob, setPhotoBlob] = useState<Blob>()
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [photoProgress, setPhotoProgress] = useState(0)
  const [profileSlug, setProfileSlug] = useState('')

  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl) }, [imageUrl])

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    void getSupabaseClient().then(async (supabase) => {
      if (!supabase || !active) return
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) {
        setAccountError('Your account session could not be checked. Please refresh and sign in again.')
        return
      }
      if (active) {
        setAccountUserId(session?.user.id ?? '')
        setAccountUsername(String(session?.user.user_metadata.username ?? ''))
      }
      const loadOwnedProfile = async (ownerId: string) => {
        if (!ownerId) {
          setOwnedProfileSlug('')
          return
        }
        const { data, error: profileError } = await supabase
          .from('graduates')
          .select('slug')
          .eq('owner_id', ownerId)
          .maybeSingle()
        if (profileError) {
          if (active) setAccountError('Your graduate profile could not be checked. Please refresh and try again.')
          return
        }
        if (active) setOwnedProfileSlug(data?.slug ?? '')
      }
      await loadOwnedProfile(session?.user.id ?? '')
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (!active) return
        if (event === 'PASSWORD_RECOVERY') setRecoverySession(true)
        setAccountUserId(nextSession?.user.id ?? '')
        setAccountUsername(String(nextSession?.user.user_metadata.username ?? ''))
        void loadOwnedProfile(nextSession?.user.id ?? '')
      })
      unsubscribe = () => subscription.unsubscribe()
    }).catch((cause: unknown) => {
      if (active) setAccountError(cause instanceof Error ? cause.message : 'Account status could not be loaded.')
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  const submitAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAccountError('')
    setAccountMessage('')
    if (accountMode === 'sign_up' && (!recoveryEmail.trim() || accountPassword.length < 12)) {
      setAccountError('Add a valid recovery email and use a password with at least 12 characters.')
      return
    }
    if (!accountPassword) {
      setAccountError('Enter your password.')
      return
    }

    setAccountBusy(true)
    try {
      const result = await authenticateUsername(accountMode, {
        username: accountUsername.trim(),
        ...(accountMode === 'sign_up' ? { email: recoveryEmail.trim(), password: accountPassword } : { password: accountPassword }),
      })
      if (result.session) {
        const supabase = await getSupabaseClient()
        if (!supabase) throw new Error('Supabase is not configured.')
        const { data, error: sessionError } = await supabase.auth.setSession(result.session)
        if (sessionError) throw sessionError
        setAccountUserId(data.user?.id ?? '')
        setAccountUsername(String(data.user?.user_metadata.username ?? accountUsername.trim()))
        setAccountPassword('')
        setAccountMessage(accountMode === 'sign_up' ? 'Your account is ready. Complete your graduate profile below.' : 'You are signed in. Complete or edit your graduate profile below.')
      } else if (result.verificationRequired) {
        setAccountMessage('Check your private recovery email and verify your account, then return here to sign in and publish your profile.')
        setAccountPassword('')
      } else {
        setAccountMessage('If the account exists, password recovery instructions have been sent to its private recovery email.')
      }
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : 'Account request failed. Please try again.')
    } finally {
      setAccountBusy(false)
    }
  }

  const requestPasswordReset = async () => {
    setAccountError('')
    setAccountMessage('')
    setAccountBusy(true)
    try {
      await authenticateUsername('password_reset', { username: accountUsername.trim() })
      setAccountMessage('If the account exists, password recovery instructions have been sent to its private recovery email.')
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : 'Password recovery could not be requested.')
    } finally {
      setAccountBusy(false)
    }
  }

  const updateRecoveredPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAccountError('')
    setAccountBusy(true)
    try {
      if (newPassword.length < 12) throw new Error('Use a password with at least 12 characters.')
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setRecoverySession(false)
      setNewPassword('')
      setAccountMessage('Your password has been updated.')
      window.history.replaceState({}, '', '/create')
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : 'Your password could not be updated.')
    } finally {
      setAccountBusy(false)
    }
  }

  const signOut = async () => {
    const supabase = await getSupabaseClient()
    if (!supabase) return
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setAccountError('You could not be signed out. Please try again.')
    else {
      setAccountUserId('')
      setAccountUsername('')
      setOwnedProfileSlug('')
      setAccountMessage('')
      setPhotoConsent(false)
    }
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setError('')
    try {
      const compressedPhoto = await compressPhoto(file)
      setPhotoBlob(compressedPhoto)
      setImageUrl(URL.createObjectURL(compressedPhoto))
      setPhotoProgress(0)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t process that photo.')
    }
  }

  const removePhoto = () => {
    setPhotoBlob(undefined)
    setImageUrl(undefined)
    setPhotoProgress(0)
    setError('')
    if (photoInputRef.current) photoInputRef.current.value = ''
  }

  const selectPhoto = (file?: File) => {
    if (photoInputRef.current) photoInputRef.current.value = ''
    void handleFile(file)
  }

  const submitProfile = async () => {
    if (!fullName.trim() || !programme.trim() || !message.trim() || !photoBlob) {
      setError('Please add your name, programme, a short message and a photo.')
      return
    }
    if (!isSupabaseConfigured) {
      setError('You can’t create a profile right now. Please try again later.')
      return
    }
    if (!accountUserId) {
      setError('Create or sign in to an account before publishing your graduate profile.')
      return
    }
    if (!photoConsent) {
      setError('Confirm that you consent to your photograph being displayed publicly.')
      return
    }

    const slugBase = fullName.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (slugBase.length < 2) {
      setError('Please use a name that can be included in your profile link.')
      return
    }
    const slug = `${slugBase.slice(0, 100)}-${crypto.randomUUID().slice(0, 8)}`

    setError('')
    setSubmitting(true)
    let uploadedPhotoPath: string | undefined
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')

      const photoPath = `graduates/${accountUserId}/${crypto.randomUUID()}.webp`
      uploadedPhotoPath = photoPath
      await uploadGraduationPhoto(photoBlob, photoPath, setPhotoProgress)
      const studyYears = programme.toLowerCase().includes('doctor of medicine')
        ? 5
        : programme.toLowerCase().includes('ordinary diploma')
          ? 3
          : programme.toLowerCase().includes('engineering') || programme.toLowerCase().includes('artificial intelligence')
            ? 4
            : 3
      const { error: insertError } = await supabase.from('graduates').insert({
        full_name: fullName.trim(),
        slug,
        programme: programme.trim(),
        graduation_year: 2026,
        entry_year: 2026 - studyYears,
        study_years: studyYears,
        photo_url: photoPath,
        personal_message: message.trim(),
        social_handle: handle.trim() || null,
        approval_status: 'approved',
        owner_id: accountUserId,
        public_photo_consent: true,
        public_photo_consent_at: new Date().toISOString(),
        photo_storage_path: photoPath,
      })
      if (insertError) throw insertError
      setProfileSlug(slug)
      setSubmitted(true)
      navigate(`/graduate/${slug}`)
    } catch (cause) {
      if (uploadedPhotoPath) {
        const supabase = await getSupabaseClient()
        const { error: cleanupError } = await supabase?.storage.from('graduation-media').remove([uploadedPhotoPath]) ?? { error: null }
        if (cleanupError) console.error('Could not clean up an unused graduate portrait.', cleanupError)
      }
      const errorCode = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null
      setError(errorCode === '23505'
        ? 'A profile could not be created for this account. Check that you have not already published one.'
        : cause instanceof Error
          ? cause.message
          : 'We couldn’t save your profile. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="studio-page">
    <div className="studio-form-panel">
      <Link className="back-link" to="/">← BACK HOME</Link>
      <p className="eyebrow">THE CLASS OF 2026</p>
      <h1>Share your<br/><em>milestone</em></h1>
      <p className="studio-intro">Add a photo and a few words to your graduate profile. We’d love to celebrate you.</p>
      {accountUserId && recoverySession ? <form className="graduate-account-form" onSubmit={updateRecoveredPassword}>
        <p className="eyebrow">RESET YOUR PASSWORD</p>
        <label htmlFor="recovered-password">NEW PASSWORD *</label>
        <input id="recovered-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required/>
        {accountError && <p className="form-error" role="alert">{accountError}</p>}
        <button className="button primary" disabled={accountBusy}>{accountBusy ? 'UPDATING…' : 'UPDATE PASSWORD'}</button>
      </form> : accountUserId ? <div className="success-state" role="status">
        Signed in as <strong>{accountUsername}</strong>. Your profile is tied to this account.
        {ownedProfileSlug && <p>Your profile is already published: <Link to={`/graduate/${ownedProfileSlug}`}>view and edit it</Link>.</p>}
        <button type="button" className="button ghost" onClick={() => void signOut()}>SIGN OUT</button>
      </div> : <form className="graduate-account-form" onSubmit={submitAccount}>
        <p className="eyebrow">{accountMode === 'sign_up' ? 'CREATE YOUR ACCOUNT' : 'GRADUATE SIGN IN'}</p>
        <label htmlFor="account-username">USER NAME *</label>
        <input id="account-username" value={accountUsername} onChange={(event) => setAccountUsername(event.target.value)} minLength={3} maxLength={30} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,29}" autoComplete="username" required/>
        {accountMode === 'sign_up' && <>
          <label htmlFor="account-recovery-email">PRIVATE EMAIL FOR ACCOUNT RECOVERY *</label>
          <input id="account-recovery-email" type="email" value={recoveryEmail} onChange={(event) => setRecoveryEmail(event.target.value)} maxLength={254} autoComplete="email" required/>
        </>}
        <label htmlFor="account-password">PASSWORD *</label>
        <input id="account-password" type="password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} minLength={accountMode === 'sign_up' ? 12 : 1} maxLength={128} autoComplete={accountMode === 'sign_up' ? 'new-password' : 'current-password'} required/>
        {accountMode === 'sign_in' && <button type="button" className="text-button" onClick={() => void requestPasswordReset()} disabled={accountBusy || !accountUsername.trim()}>FORGOT PASSWORD?</button>}
        {accountError && <p className="form-error" role="alert">{accountError}</p>}
        {accountMessage && <p className="success-state" role="status">{accountMessage}</p>}
        <button className="button primary" type="submit" disabled={accountBusy || !isSupabaseConfigured}>{accountBusy ? 'PLEASE WAIT…' : accountMode === 'sign_up' ? 'CREATE ACCOUNT' : 'SIGN IN'}</button>
        <button type="button" className="text-button" onClick={() => {
          setAccountMode((mode) => mode === 'sign_up' ? 'sign_in' : 'sign_up')
          setAccountError('')
          setAccountMessage('')
        }}>
          {accountMode === 'sign_up' ? 'ALREADY HAVE AN ACCOUNT? SIGN IN' : 'NEW HERE? CREATE AN ACCOUNT'}
        </button>
      </form>}
      <label htmlFor="graduate-name">YOUR NAME *</label>
      <input id="graduate-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} placeholder="Name you’d like us to use" disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}/>
      <label htmlFor="graduate-programme">DEGREE / PROGRAMME *</label>
      <select id="graduate-programme" value={programme} onChange={(event) => setProgramme(event.target.value)} disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}>
        <option value="" disabled>Select your course</option>
        {programmeGroups.map(({ institution, programmes }) => <optgroup key={institution} label={institution}>{programmes.map((course) => <option key={course} value={course}>{course}</option>)}</optgroup>)}
      </select>
      <div className="field-row">
        <label htmlFor="graduation-year">GRADUATION YEAR<input id="graduation-year" value="2026" readOnly/></label>
        <label htmlFor="social-handle">SOCIAL MEDIA NAME<input id="social-handle" value={handle} onChange={(event) => setHandle(event.target.value)} maxLength={50} placeholder="Optional" disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}/></label>
      </div>
      <label htmlFor="graduate-message">A NOTE FOR YOUR CLASSMATES *</label>
      <div className="graduate-message-field">
        <textarea id="graduate-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={180} placeholder="A favourite memory, a thank you, or what comes next…" disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}/>
        <span className="counter-text">{message.length}/180</span>
      </div>
      <div
        className={`upload-zone${imageUrl ? ' has-image' : ''}`}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          selectPhoto(event.dataTransfer.files[0])
        }}
      >
        {imageUrl ? <img src={imageUrl} alt="Preview of your selected portrait"/> : <><Upload aria-hidden="true"/><span>ADD A PHOTO OR CHOOSE A FILE</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}
        <input ref={photoInputRef} className="photo-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => selectPhoto(event.currentTarget.files?.[0])} disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)} aria-label="Choose a portrait from your device"/>
      </div>
      {!submitted && <div className="photo-actions"><button type="button" className="button ghost" onClick={() => photoInputRef.current?.click()} disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}>{imageUrl ? 'REPLACE PHOTO' : 'CHOOSE PHOTO'}</button>{imageUrl && <button type="button" className="button ghost" onClick={removePhoto}>REMOVE PHOTO</button>}</div>}
      <label className="photo-consent">
        <input type="checkbox" checked={photoConsent} onChange={(event) => setPhotoConsent(event.target.checked)} disabled={submitted || !accountUserId || Boolean(ownedProfileSlug)}/>
        I consent to my photograph and graduate profile being displayed publicly on the SJUIT graduation site. *
      </label>
      {submitting && <div className="upload-progress-wrap" role="status"><label htmlFor="graduate-upload-progress">Adding your photo: {photoProgress}%</label><progress id="graduate-upload-progress" value={photoProgress} max="100"/></div>}
      {!isSupabaseConfigured && <p className="form-error" role="status">Sharing a profile is unavailable right now. You can still preview your hologram.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {submitted && <div className="success-state" role="status">Your profile is now visible. <Link to={`/graduate/${profileSlug}`}>View your graduate profile</Link>.</div>}
      <button className="button primary generate" onClick={submitProfile} disabled={submitting || submitted || !isSupabaseConfigured || !accountUserId || Boolean(ownedProfileSlug)}>{submitting ? 'PUBLISHING…' : submitted ? 'PROFILE PUBLISHED' : 'SHARE MY PROFILE'} <ArrowRight size={17}/></button>
    </div>
    <div className="studio-preview">
      <PortraitDisplay imageUrl={imageUrl} name={fullName || 'Your graduate portrait'} showControl/>
      {imageUrl && <div className="generated-info"><p>HOLOGRAM PREVIEW · CLASS OF 2026</p><h2>{fullName || 'Your name'}</h2><span>{programme || 'Your programme'}</span>{message && <blockquote>“{message}”</blockquote>}</div>}
      {submitted && <div className="submission-notice" role="status">Thanks for sharing, {fullName.split(' ')[0] || 'friend'}! Your profile is now published in the graduate gallery.</div>}
    </div>
  </div>
}

function GraduatePhoto({ graduate }: { graduate: Graduate }) {
  const [unavailable, setUnavailable] = useState(false)
  const initials = graduate.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('')

  if (unavailable) {
    return (
      <div className="photo-unavailable" role="img" aria-label={`Photo coming soon for ${graduate.full_name}`}>
        <span className="photo-initials" aria-hidden="true">{initials}</span>
        <span>Photo coming soon</span>
      </div>
    )
  }

  return <img src={graduate.photo_url} alt={`Portrait of ${graduate.full_name}`} width="1086" height="1448" loading="lazy" decoding="async" onError={() => setUnavailable(true)} />
}

function Gallery() {
  const [search,setSearch]=useState(''), [programme,setProgramme]=useState('ALL')
  const { graduates, isLoading, loadError } = useGraduateData()
  const programmes=['ALL',...new Set([...catalogueProgrammes,...graduates.map(g=>g.programme)])]
  const filtered=graduates.filter(g=>g.full_name.toLowerCase().includes(search.toLowerCase())&&(programme==='ALL'||g.programme===programme))
  return <section className="page-section galaxy-page"><header className="page-header"><p className="eyebrow">THE CLASS OF 2026</p><h1>Meet the <em>graduates</em></h1><p>Every face has a story. Take a moment to meet the people in this class.</p></header><div className="gallery-tools"><label><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search graduates"/></label><select value={programme} onChange={e=>setProgramme(e.target.value)}>{programmes.map(p=> <option key={p}>{p}</option>)}</select></div>{isLoading?<p className="loading-state" role="status">Loading graduate profiles…</p>:<>{loadError&&<p className="form-error" role="alert">{loadError}</p>}<div className="graduate-grid">{filtered.map(g=><Link className={g.is_featured?'graduate-card featured':'graduate-card'} key={g.id} to={`/graduate/${g.slug}`}><div className="card-image"><GraduatePhoto graduate={g}/><span>VIEW PROFILE</span></div><div className="card-info"><p>{g.graduation_year} · {g.study_years}-YEAR PROGRAMME</p><h3>{g.full_name}</h3><span>{g.programme}</span><small>Entered in {g.entry_year}</small></div></Link>)}</div>{!filtered.length&&<p className="empty-state">No graduates match your search. Try another name or programme.</p>}</>}</section>
}

function HologramWall() {
  const { graduates, isLoading, loadError } = useGraduateData()
  const { settings, error: settingsError } = useEventSettings()
  return <section className="page-section hologram-wall-page">
    <header className="page-header"><p className="eyebrow">LIVE GRADUATE PRESENTATION</p><h1>The <em>Hologram Wall</em></h1><p>Every graduate profile appears here as soon as it is published.</p></header>
    {!settings.hologram_wall_enabled
      ? <p className="empty-state" role="status">The live hologram wall is currently paused.</p>
      : isLoading
        ? <p className="loading-state" role="status">Loading graduate portraits…</p>
        : <div className="hologram-wall-grid">{graduates.map((graduate) => <Link className={`hologram-wall-card${graduate.is_featured ? ' featured' : ''}`} key={graduate.id} to={`/graduate/${graduate.slug}`}>
          <div className="hologram-wall-image"><GraduatePhoto graduate={graduate}/><span>{graduate.is_featured ? 'FEATURED GRADUATE' : 'CLASS OF 2026'}</span></div>
          <h2>{graduate.full_name}</h2><p>{graduate.programme}</p>
        </Link>)}</div>}
    {(loadError || settingsError) && <p className="form-error" role="alert">{loadError || settingsError}</p>}
  </section>
}

function ProfileEditor({ graduate, onSaved, moderatorAllowed = false }: { graduate: Graduate; onSaved: (updated: Graduate) => void; moderatorAllowed?: boolean }) {
  const [fullName, setFullName] = useState(graduate.full_name)
  const [programme, setProgramme] = useState(graduate.programme)
  const [message, setMessage] = useState(graduate.personal_message)
  const [handle, setHandle] = useState(graduate.social_handle ?? '')
  const [photo, setPhoto] = useState<Blob>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    let newPhotoPath: string | undefined
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const user = await supabase.auth.getUser()
      if (user.error) throw user.error
      if (!moderatorAllowed && user.data.user?.id !== graduate.owner_id) throw new Error('Only the graduate who owns this profile can edit it.')

      const changes: Record<string, string | null> = {
        full_name: fullName.trim(),
        programme: programme.trim(),
        personal_message: message.trim(),
        social_handle: handle.trim() || null,
      }
      if (photo) {
        newPhotoPath = `graduates/${graduate.owner_id}/${crypto.randomUUID()}.webp`
        await uploadGraduationPhoto(photo, newPhotoPath, () => undefined)
        changes.photo_url = newPhotoPath
        changes.photo_storage_path = newPhotoPath
      }
      const { data, error: updateError } = await supabase
        .from('graduates')
        .update(changes)
        .eq('id', graduate.id)
        .select('id, full_name, slug, registration_number, programme, graduation_year, photo_url, personal_message, entry_year, study_years, is_featured, owner_id, photo_storage_path')
        .single()
      if (updateError) throw updateError
      const updatedGraduate: Graduate = {
        ...data,
        registration_number: data.registration_number ?? '',
        photo_url: data.photo_storage_path
          ? supabase.storage.from('graduation-media').getPublicUrl(data.photo_storage_path).data.publicUrl
          : data.photo_url,
      }
      onSaved(updatedGraduate)
      if (photo && graduate.photo_storage_path) {
        const { error: removeError } = await supabase.storage.from('graduation-media').remove([graduate.photo_storage_path])
        if (removeError) console.error('Could not remove the replaced graduate portrait.', removeError)
      }
      setPhoto(undefined)
    } catch (cause) {
      if (newPhotoPath) {
        const supabase = await getSupabaseClient()
        const { error: cleanupError } = await supabase?.storage.from('graduation-media').remove([newPhotoPath]) ?? { error: null }
        if (cleanupError) console.error('Could not clean up an unused replacement portrait.', cleanupError)
      }
      setError(cause instanceof Error ? cause.message : 'Your profile could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  return <details className="profile-edit-panel"><summary>EDIT YOUR PROFILE</summary><form onSubmit={save}>
    <label htmlFor="edit-graduate-name">YOUR NAME</label><input id="edit-graduate-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} required/>
    <label htmlFor="edit-graduate-programme">DEGREE / PROGRAMME</label><select id="edit-graduate-programme" value={programme} onChange={(event) => setProgramme(event.target.value)} required>{programmeGroups.map(({ institution, programmes }) => <optgroup key={institution} label={institution}>{programmes.map((course) => <option key={course}>{course}</option>)}</optgroup>)}</select>
    <label htmlFor="edit-graduate-message">PERSONAL MESSAGE</label><textarea id="edit-graduate-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={180} required/>
    <label htmlFor="edit-graduate-handle">SOCIAL MEDIA NAME</label><input id="edit-graduate-handle" value={handle} onChange={(event) => setHandle(event.target.value)} maxLength={50} placeholder="Optional"/>
    <label htmlFor="replace-graduate-photo">REPLACE PHOTO</label><input id="replace-graduate-photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={moderatorAllowed} onChange={(event) => {
      const file = event.currentTarget.files?.[0]
      if (file) void compressPhoto(file).then(setPhoto).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'The selected photo could not be processed.'))
    }}/>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button primary" type="submit" disabled={saving}>{saving ? 'SAVING…' : 'SAVE CHANGES'}</button>
  </form></details>
}

function Profile() {
  const { slug } = useParams()
  const { graduates, isLoading } = useGraduateData()
  const { userId } = useCurrentUser()
  const [currentGraduate, setCurrentGraduate] = useState<{ id: string; graduate: Graduate }>()
  const [qrCode, setQrCode] = useState('')
  const [reportReason, setReportReason] = useState('')
  const [reportMessage, setReportMessage] = useState('')
  const [reporting, setReporting] = useState(false)

  const graduate = graduates.find((item) => item.slug === slug)

  if (isLoading) return <p className="loading-state" role="status">Loading graduate profile…</p>
  if (!graduate) return <section className="page-section"><p className="empty-state">We couldn’t find that graduate profile.</p><Link className="button ghost" to="/graduates">MEET THE CLASS</Link></section>

  const displayedGraduate = currentGraduate?.id === graduate.id ? currentGraduate.graduate : graduate
  const share = async () => {
    await navigator.clipboard?.writeText(window.location.href)
  }
  const createQrCode = async () => {
    try {
      setQrCode(await QRCode.toDataURL(window.location.href, { width: 256, margin: 1 }))
    } catch {
      setReportMessage('The scannable code could not be created. Please try again.')
    }
  }
  const reportProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!userId) {
      setReportMessage('Sign in before reporting a profile.')
      return
    }
    setReporting(true)
    setReportMessage('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('content_reports').insert({
        reporter_id: userId,
        target_type: 'graduate',
        target_id: graduate.id,
        reason: reportReason.trim(),
      })
      if (error) throw error
      setReportMessage('Thank you. Your report was sent to the moderation team.')
      setReportReason('')
    } catch (cause) {
      setReportMessage(cause instanceof Error ? cause.message : 'Your report could not be sent.')
    } finally {
      setReporting(false)
    }
  }

  return <section className="profile-page">
    <div className="profile-visual"><PortraitDisplay imageUrl={displayedGraduate.photo_url} name={displayedGraduate.full_name} showControl enableCameraView/></div>
    <div className="profile-copy">
      <p className="eyebrow">A GRADUATE · CLASS OF 2026</p><h1>{displayedGraduate.full_name}</h1><h2>{displayedGraduate.programme}</h2>
      <p className="programme-duration">{displayedGraduate.entry_year}–{displayedGraduate.graduation_year} · {displayedGraduate.study_years}-year programme</p>
      <blockquote>“{displayedGraduate.personal_message}”</blockquote>
      <div className="profile-actions">
        <button className="button primary" onClick={() => void share()}><Share2 size={17}/> COPY PROFILE LINK</button>
        <button className="button ghost" onClick={() => void createQrCode()}>SHOW SCANNABLE CODE</button>
        <Link className="button ghost" to="/graduates">BACK TO THE CLASS</Link>
      </div>
      {qrCode && <a className="profile-qr" href={qrCode} download={`${displayedGraduate.slug}-qr.png`}><img src={qrCode} alt={`Scannable code linking to ${displayedGraduate.full_name}'s profile`}/><span>DOWNLOAD SCANNABLE CODE</span></a>}
      {userId && <form className="profile-report-form" onSubmit={reportProfile}>
        <label htmlFor="profile-report-reason">REPORT THIS PROFILE</label>
        <textarea id="profile-report-reason" value={reportReason} onChange={(event) => setReportReason(event.target.value)} minLength={5} maxLength={500} required placeholder="Tell the site team what needs attention"/>
        {reportMessage && <p className="form-error" role="status">{reportMessage}</p>}
        <button className="button ghost" type="submit" disabled={reporting}>{reporting ? 'SENDING…' : 'REPORT PROFILE'}</button>
      </form>}
      {!userId && <p className="profile-report-form">Want to report this profile? <Link to="/create">Sign in</Link> first.</p>}
      {userId && userId === displayedGraduate.owner_id && <ProfileEditor graduate={displayedGraduate} onSaved={(updated) => setCurrentGraduate({ id: graduate.id, graduate: updated })}/>}
      {!userId && reportMessage && <p className="form-error" role="status">{reportMessage}</p>}
    </div>
  </section>
}

type ClassMemory = { id: string; media_url: string; caption: string; created_at: string }

function Memories() {
  const { userId } = useCurrentUser()
  const items = [
    ['2021', 'The first day', 'Medicine students began their five-year journey, preparing to serve through knowledge and compassion.'],
    ['2023', 'New faces, new beginnings', 'Classmates arrived in 2023, finding their way around campus and getting to know one another.'],
    ['2026', 'Look how far we’ve come', 'We made it through the late nights, the exams and the little moments in between.'],
  ]
  const [memories, setMemories] = useState<ClassMemory[]>([])
  const [caption, setCaption] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; previewUrl: string }>()
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [reportNotice, setReportNotice] = useState('')

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.previewUrl) }, [photo])

  useEffect(() => {
    let cancelled = false
    async function loadMemories() {
      if (!isSupabaseConfigured) {
        setIsLoading(false)
        return
      }
      try {
        const supabase = await getSupabaseClient()
        if (!supabase) throw new Error('Supabase is not configured.')
        const { data, error: queryError } = await supabase
          .from('graduation_memories')
          .select('id, media_url, caption, created_at')
          .eq('approval_status', 'approved')
          .order('created_at', { ascending: false })
          .limit(100)
        if (queryError) throw queryError
        if (!cancelled) setMemories((data ?? []) as ClassMemory[])
      } catch {
        if (!cancelled) setLoadError('We couldn’t load shared memories. Please refresh and try again.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadMemories()
    return () => { cancelled = true }
  }, [])

  const choosePhoto = async (file?: File) => {
    if (!file) return
    setError('')
    setSent(false)
    try {
      const blob = await compressPhoto(file)
      setPhoto({ blob, previewUrl: URL.createObjectURL(blob) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t process that photo.')
    }
  }

  const submitMemory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!caption.trim() || !photo) {
      setError('Add a photo and a short story before sharing your memory.')
      return
    }
    if (!isSupabaseConfigured) {
      setError('Sharing memories is unavailable right now. Please try again later.')
      return
    }
    if (!userId) {
      setError('Sign in before sharing a class memory.')
      return
    }

    setError('')
    setIsSubmitting(true)
    let photoPath: string | undefined
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      photoPath = `memories/${userId}/${crypto.randomUUID()}.webp`
      const { error: uploadError } = await supabase.storage
        .from('graduation-media')
        .upload(photoPath, photo.blob, {
          cacheControl: '3600',
          contentType: 'image/webp',
          upsert: false,
        })
      if (uploadError) throw uploadError

      const mediaUrl = supabase.storage.from('graduation-media').getPublicUrl(photoPath).data.publicUrl
      const { data: savedMemory, error: insertError } = await supabase.from('graduation_memories').insert({
        media_url: mediaUrl,
        caption: caption.trim(),
        approval_status: 'approved',
        submitted_by: userId,
      }).select('id, media_url, caption, created_at').single()
      if (insertError) throw insertError
      if (savedMemory) setMemories((existing) => [savedMemory as ClassMemory, ...existing])

      setSent(true)
      setCaption('')
      setPhoto(undefined)
    } catch {
      if (photoPath) {
        const supabase = await getSupabaseClient()
        const { error: cleanupError } = await supabase?.storage.from('graduation-media').remove([photoPath]) ?? { error: null }
        if (cleanupError) console.error('Could not clean up an unused class-memory photo.', cleanupError)
      }
      setError('We couldn’t save your memory. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const reportMemory = async (targetId: string) => {
    setReportNotice('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error: reportError } = await supabase.from('content_reports').insert({
        reporter_id: userId,
        target_type: 'memory',
        target_id: targetId,
        reason: 'Inappropriate memory caption',
      })
      if (reportError) throw reportError
      setReportNotice('Thank you. Your report was sent to the moderation team.')
    } catch (cause) {
      setReportNotice(cause instanceof Error ? cause.message : 'The memory could not be reported.')
    }
  }

  const isTrustedMemoryUrl = (value: string) => {
    try {
      const url = new URL(value, window.location.origin)
      const isBundledClassMemory = url.origin === window.location.origin &&
        /^\/memories\/memory-\d{2}\.webp$/.test(url.pathname)
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
      const isUploadedClassMemory = Boolean(supabaseUrl) &&
        url.origin === new URL(supabaseUrl!).origin &&
        /^\/storage\/v1\/object\/public\/graduation-media\/memories\/(?:[0-9a-f-]{36}\/)?[0-9a-f-]{36}\.webp$/.test(url.pathname)

      return isBundledClassMemory || isUploadedClassMemory
    } catch {
      return false
    }
  }

  return <section className="page-section memories-page">
    <header className="page-header"><p className="eyebrow">CLASS MEMORIES</p><h1>The moments<br/><em>we’ll keep.</em></h1></header>
    <div className="memory-timeline">{items.map(([year, title, text]) => <article key={year}><span>{year}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
    {isLoading ? <p className="loading-state" role="status">Loading shared memories…</p> : null}
    <div className="memory-photo-gallery" aria-label="Shared class photos">
      {memories.filter((memory) => isTrustedMemoryUrl(memory.media_url)).map((memory) => <figure key={memory.id} id={memory.id}>
        <a href={memory.media_url} target="_blank" rel="noreferrer" aria-label={`Open memory: ${memory.caption}`}>
          <img src={memory.media_url} alt={memory.caption} width="1200" height="900" loading="lazy" decoding="async"/>
        </a><figcaption>{memory.caption}</figcaption>
        {userId && <button type="button" className="text-button" onClick={() => void reportMemory(memory.id)}>REPORT MEMORY</button>}
      </figure>)}
      {!isSupabaseConfigured ? memoryPhotos.map((photoPath, index) => <figure key={photoPath}>
        <a href={photoPath} target="_blank" rel="noreferrer" aria-label={`Open class memory photo ${index + 1} at full size`}>
          <img src={photoPath} alt={`Classmates together, memory photo ${index + 1}`} width="1200" height="900" loading="lazy" decoding="async"/>
        </a>
      </figure>) : null}
    </div>
    {loadError ? <p className="form-error" role="alert">{loadError}</p> : null}
    {reportNotice && <p className="form-error" role="status">{reportNotice}</p>}
    <aside className="memory-upload-panel">
      <p className="eyebrow">ADD TO THE ALBUM</p><h2>Share a class memory</h2>
      {!userId && <p className="empty-state">Sign in on the <Link to="/create">graduate profile page</Link> before submitting a memory.</p>}
      {sent ? <p className="success-state" role="status">Thanks for sharing! Your photo and story are now in the class album.</p> : null}
      <form className="memory-upload-form" onSubmit={submitMemory}>
        <label htmlFor="memory-caption">YOUR STORY</label>
        <textarea id="memory-caption" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="What’s happening in this photo?" maxLength={500} required/>
        <label className="memory-upload" htmlFor="memory-photo">
          {photo ? <img src={photo.previewUrl} alt="Preview of the selected memory"/> : <><Upload aria-hidden="true"/><span>CHOOSE A PHOTO</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}
          <input id="memory-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void choosePhoto(event.target.files?.[0])} required={!photo}/>
        </label>
        {error && !isLoading ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="button primary" type="submit" disabled={isSubmitting || !isSupabaseConfigured || !userId}>{isSubmitting ? 'SAVING…' : 'SHARE THIS MEMORY'} <ArrowRight size={17}/></button>
      </form>
    </aside>
  </section>
}

function Congratulations() {
  const { userId } = useCurrentUser()
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; previewUrl: string }>()
  const [messages, setMessages] = useState<CongratulationsMessage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [reportNotice, setReportNotice] = useState('')

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.previewUrl)
    }
  }, [photo])

  useEffect(() => {
    let cancelled = false

    async function loadMessages() {
      if (!isSupabaseConfigured) {
        setIsLoading(false)
        return
      }

      try {
        const supabase = await getSupabaseClient()
        if (!supabase) throw new Error('Supabase is not configured.')
        const { data, error: fetchError } = await supabase
          .from('congratulations')
          .select('id, sender_name, message, photo_path, created_at')
          .eq('approval_status', 'approved')
          .order('created_at', { ascending: false })
          .limit(100)

        if (fetchError) throw fetchError
        if (!cancelled) setMessages((data ?? []) as CongratulationsMessage[])
      } catch {
        if (!cancelled) setError('We couldn’t load the class messages. Please refresh and try again.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void loadMessages()
    return () => { cancelled = true }
  }, [])

  const choosePhoto = async (file?: File) => {
    if (!file) return
    setError('')
    setSent(false)
    try {
      const blob = await compressPhoto(file)
      setPhoto({ blob, previewUrl: URL.createObjectURL(blob) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t process that photo.')
    }
  }

  const submitMessage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !message.trim() || !photo) {
      setError('Add your name, a congratulations message, and a photo before sending.')
      return
    }
    if (!isSupabaseConfigured) {
      setError('This message could not be sent right now. Please try again later.')
      return
    }
    if (!userId) {
      setError('Sign in before sharing a congratulations message.')
      return
    }

    setError('')
    setIsSubmitting(true)
    let photoPath: string | undefined
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')

      photoPath = `congratulations/${userId}/${crypto.randomUUID()}.webp`
      const { error: uploadError } = await supabase.storage
        .from('graduation-media')
        .upload(photoPath, photo.blob, {
          cacheControl: '3600',
          contentType: 'image/webp',
          upsert: false,
        })
      if (uploadError) throw uploadError

      const { data: savedMessage, error: insertError } = await supabase.from('congratulations').insert({
        sender_name: name.trim(),
        message: message.trim(),
        photo_path: photoPath,
        approval_status: 'approved',
        submitted_by: userId,
      }).select('id, sender_name, message, photo_path, created_at').single()
      if (insertError) throw insertError
      if (savedMessage) setMessages((existing) => [savedMessage as CongratulationsMessage, ...existing])

      setSent(true)
      setName('')
      setMessage('')
      setPhoto(undefined)
    } catch {
      if (photoPath) {
        const supabase = await getSupabaseClient()
        const { error: cleanupError } = await supabase?.storage.from('graduation-media').remove([photoPath]) ?? { error: null }
        if (cleanupError) console.error('Could not clean up an unused congratulations photo.', cleanupError)
      }
      setError('We couldn’t send your message just now. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const getPhotoUrl = (photoPath: string | null) => {
    if (!photoPath || !congratulationsPhotoPathPattern.test(photoPath) || !isSupabaseConfigured) return null
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
    if (!supabaseUrl) return null
    return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/graduation-media/${photoPath}`
  }

  const reportMessage = async (targetId: string) => {
    if (!userId) {
      setReportNotice('Sign in before reporting a message.')
      return
    }
    setReportNotice('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error: reportError } = await supabase.from('content_reports').insert({
        reporter_id: userId,
        target_type: 'congratulation',
        target_id: targetId,
        reason: 'Inappropriate congratulations message',
      })
      if (reportError) throw reportError
      setReportNotice('Thank you. Your report was sent to the moderation team.')
    } catch (cause) {
      setReportNotice(cause instanceof Error ? cause.message : 'The message could not be reported.')
    }
  }

  return <section className="page-section wall-page">
    <header className="page-header"><p className="eyebrow">A FEW KIND WORDS</p><h1>Celebrate <em>the class</em></h1><p>Share a photo and a few words for someone who made this journey special.</p></header>
    <div className="wall-layout">
      <div className="wall-messages" aria-live="polite">
        {isLoading ? <p className="loading-state" role="status">Loading congratulations…</p> : null}
        {!isLoading && !isSupabaseConfigured ? <p className="empty-state">The congratulations wall is not connected yet.</p> : null}
        {!isLoading && isSupabaseConfigured && !messages.length && !error ? <p className="empty-state">No messages have been approved yet. Leave the first one.</p> : null}
        {messages.map((item) => {
          const photoUrl = getPhotoUrl(item.photo_path)
          const initials = item.sender_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
          return <article className="wall-message-card" key={item.id} id={item.id}>
            {photoUrl ? <img className="wall-message-photo" src={photoUrl} alt={`Photo shared by ${item.sender_name}`} loading="lazy" decoding="async"/> : <div className="avatar" aria-hidden="true">{initials}</div>}
            <div className="wall-message-copy"><p>{item.message}</p><span>With love, {item.sender_name}</span>
              {userId && <button type="button" className="text-button" onClick={() => void reportMessage(item.id)}>REPORT MESSAGE</button>}
            </div>
          </article>
        })}
        {reportNotice && <p className="form-error" role="status">{reportNotice}</p>}
        {error && !isSubmitting ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
      <aside className="wall-form">
        <p className="eyebrow">SEND A NOTE</p><h2>Celebrate a graduate</h2>
        {!userId && <p className="empty-state">Sign in on the <Link to="/create">graduate profile page</Link> before submitting a message.</p>}
        {sent ? <div className="success-state" role="status">Thank you! Your photo and message are now on the congratulations wall.</div> : null}
        <form onSubmit={submitMessage}>
          <label htmlFor="congratulations-name">YOUR NAME</label>
          <input id="congratulations-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" maxLength={80} required/>
          <label htmlFor="congratulations-message">YOUR MESSAGE</label>
          <textarea id="congratulations-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write your congratulations…" maxLength={500} required/>
          <label className="wall-photo-upload" htmlFor="congratulations-photo">
            {photo ? <img src={photo.previewUrl} alt="Preview of your congratulations photo"/> : <><Upload aria-hidden="true"/><span>ADD A PHOTO</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}
            <input id="congratulations-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void choosePhoto(event.target.files?.[0])} required={!photo}/>
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="button primary" type="submit" disabled={isSubmitting || !userId}>{isSubmitting ? 'SENDING…' : 'SEND YOUR NOTE'} <ArrowRight size={17}/></button>
        </form>
      </aside>
    </div>
  </section>
}

function About(){return <section className="page-section about-page"><header className="page-header"><p className="eyebrow">SJUIT: INTO THE FUTURE · 19TH GRADUATION CEREMONY</p><h1>A celebration<br/><em>of this class.</em></h1></header><div className="about-copy"><p>BEYOND THE STARS celebrates the hard work, friendships and achievements of the St. Joseph University in Tanzania Class of 2026.</p><p>On 11 December 2026, we’ll come together to mark how far we’ve come and to cheer each other on for what comes next.</p></div></section>}

type ModerationReport = { id: string; target_type: string; target_id: string; reason: string; status: string; created_at: string }
type ModeratedClassContent = { id: string; caption?: string; sender_name?: string; message?: string; approval_status: string; created_at: string }
type AuditEntry = { id: number; entity_type: string; entity_id: string; action: string; details: Record<string, unknown>; created_at: string }

function readableContentStatus(status: string): string {
  if (status === 'approved') return 'Visible'
  if (status === 'rejected' || status === 'removed') return 'Removed'
  return 'Needs attention'
}

function readableAuditAction(entry: AuditEntry): string {
  const contentType = entry.entity_type === 'graduation_memories' ? 'Memory' : 'Congratulations'
  switch (entry.action) {
    case 'profile_removed': return 'Graduate profile removed'
    case 'profile_restored': return 'Graduate profile restored'
    case 'featured_status_changed': return 'Featured graduate setting changed'
    case 'profile_status_changed': return 'Graduate profile visibility changed'
    case 'content_removed': return `${contentType} removed`
    case 'content_status_changed': return `${contentType} visibility changed`
    case 'content_edited': return `${contentType} text edited`
    default: return 'Site content updated'
  }
}

function ClassContentEditor({ table, item, onSaved }: {
  table: 'graduation_memories' | 'congratulations'
  item: ModeratedClassContent
  onSaved: () => void
}) {
  const [caption, setCaption] = useState(item.caption ?? '')
  const [senderName, setSenderName] = useState(item.sender_name ?? '')
  const [message, setMessage] = useState(item.message ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const result = table === 'graduation_memories'
        ? await supabase.from('graduation_memories').update({ caption: caption.trim() }).eq('id', item.id)
        : await supabase.from('congratulations').update({ sender_name: senderName.trim(), message: message.trim() }).eq('id', item.id)
      if (result.error) throw result.error
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The content could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  return <details className="profile-edit-panel">
    <summary>EDIT TEXT</summary>
    <form onSubmit={save}>
      {table === 'graduation_memories'
        ? <><label htmlFor={`memory-caption-${item.id}`}>CAPTION</label><textarea id={`memory-caption-${item.id}`} value={caption} onChange={(event) => setCaption(event.target.value)} minLength={1} maxLength={500} required/></>
        : <>
          <label htmlFor={`message-sender-${item.id}`}>SENDER NAME</label><input id={`message-sender-${item.id}`} value={senderName} onChange={(event) => setSenderName(event.target.value)} minLength={2} maxLength={80} required/>
          <label htmlFor={`message-content-${item.id}`}>MESSAGE</label><textarea id={`message-content-${item.id}`} value={message} onChange={(event) => setMessage(event.target.value)} minLength={2} maxLength={500} required/>
        </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={saving}>{saving ? 'SAVING…' : 'SAVE CONTENT'}</button>
    </form>
  </details>
}

function Admin() {
  const { userId, role, isLoading: checkingRole, error: roleError } = useCurrentUser()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [busy, setBusy] = useState(false)
  const [graduates, setGraduates] = useState<Graduate[]>([])
  const [reports, setReports] = useState<ModerationReport[]>([])
  const [memories, setMemories] = useState<ModeratedClassContent[]>([])
  const [congratulations, setCongratulations] = useState<ModeratedClassContent[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [moderatorUsername, setModeratorUsername] = useState('')
  const [moderatorMessage, setModeratorMessage] = useState('')
  const [panelError, setPanelError] = useState('')
  const [eventTitle, setEventTitle] = useState(defaultEventSettings.event_title)
  const [ceremonyAt, setCeremonyAt] = useState('2026-12-11T00:00')
  const [wallEnabled, setWallEnabled] = useState(defaultEventSettings.hologram_wall_enabled)

  async function loadModerationData() {
    const supabase = await getSupabaseClient()
    if (!supabase) throw new Error('Supabase is not configured.')
    const graduateRows: Graduate[] = []
    for (let from = 0; ; from += 500) {
      const { data, error } = await supabase
        .from('graduates')
        .select('id, full_name, slug, registration_number, programme, graduation_year, photo_url, personal_message, entry_year, study_years, is_featured, owner_id, photo_storage_path, social_handle, approval_status')
        .order('created_at', { ascending: false })
        .range(from, from + 499)
      if (error) throw error
      graduateRows.push(...(data ?? []).map((graduate) => ({
        ...graduate,
        registration_number: graduate.registration_number ?? '',
      })))
      if (!data || data.length < 500) break
    }
    const [
      reportResult,
      memoryResult,
      congratulationsResult,
      auditResult,
      eventSettingsResult,
    ] = await Promise.all([
      supabase.from('content_reports').select('id, target_type, target_id, reason, status, created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(100),
      supabase.from('graduation_memories').select('id, caption, approval_status, created_at').order('created_at', { ascending: false }).limit(100),
      supabase.from('congratulations').select('id, sender_name, message, approval_status, created_at').order('created_at', { ascending: false }).limit(100),
      supabase.from('moderation_audit_logs').select('id, entity_type, entity_id, action, details, created_at').order('created_at', { ascending: false }).limit(100),
      supabase.from('event_settings').select('event_title, ceremony_at, hologram_wall_enabled').eq('setting_key', 'ceremony').single(),
    ])
    for (const result of [reportResult, memoryResult, congratulationsResult, auditResult, eventSettingsResult]) {
      if (result.error) throw result.error
    }
    if (!eventSettingsResult.data) throw new Error('Ceremony settings were not found.')
    const client = supabase
    setGraduates(graduateRows.map((graduate) => ({
      ...graduate,
      photo_url: graduate.photo_storage_path
        ? client.storage.from('graduation-media').getPublicUrl(graduate.photo_storage_path).data.publicUrl
        : graduate.photo_url,
    })))
    setReports((reportResult.data ?? []) as ModerationReport[])
    setMemories((memoryResult.data ?? []) as ModeratedClassContent[])
    setCongratulations((congratulationsResult.data ?? []) as ModeratedClassContent[])
    setAuditLogs((auditResult.data ?? []) as AuditEntry[])
    setEventTitle(eventSettingsResult.data.event_title)
    const ceremonyDate = new Date(eventSettingsResult.data.ceremony_at)
    setCeremonyAt(new Date(ceremonyDate.getTime() - ceremonyDate.getTimezoneOffset() * 60_000).toISOString().slice(0, 16))
    setWallEnabled(eventSettingsResult.data.hologram_wall_enabled)
  }

  useEffect(() => {
    if (!userId || !['owner', 'moderator'].includes(role)) return
    let active = true
    let unsubscribe: (() => void) | undefined
    async function initializeModerationFeed() {
      try {
        await loadModerationData()
        if (!active) return
        const supabase = await getSupabaseClient()
        if (!supabase) return
        const channel = supabase
          .channel('moderation-live-updates')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'graduates' }, () => {
            void loadModerationData().catch((cause: unknown) => setPanelError(cause instanceof Error ? cause.message : 'The moderation feed could not be refreshed.'))
          })
          .subscribe()
        unsubscribe = () => { void supabase.removeChannel(channel) }
      } catch (cause) {
        if (active) setPanelError(cause instanceof Error ? cause.message : 'Moderation data could not be loaded.')
      }
    }
    void initializeModerationFeed()
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [role, userId])

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setLoginError('')
    try {
      const result = await authenticateUsername('sign_in', { username: username.trim(), password })
      if (!result.session) throw new Error('No signed-in session was returned.')
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.auth.setSession(result.session)
      if (error) throw error
      setPassword('')
    } catch (cause) {
      setLoginError(cause instanceof Error ? cause.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  const setProfileStatus = async (graduate: Graduate, status: 'approved' | 'removed') => {
    setPanelError('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('graduates').update({ approval_status: status }).eq('id', graduate.id)
      if (error) throw error
      await loadModerationData()
    } catch (cause) {
      setPanelError(cause instanceof Error ? cause.message : 'The profile visibility could not be updated.')
    }
  }

  const setFeatured = async (graduate: Graduate) => {
    setPanelError('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('graduates').update({ is_featured: !graduate.is_featured }).eq('id', graduate.id)
      if (error) throw error
      await loadModerationData()
    } catch (cause) {
      setPanelError(cause instanceof Error ? cause.message : 'The featured setting could not be changed.')
    }
  }

  const updateReport = async (report: ModerationReport, status: 'reviewed' | 'dismissed') => {
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('content_reports').update({ status }).eq('id', report.id)
      if (error) throw error
      await loadModerationData()
    } catch (cause) {
      setPanelError(cause instanceof Error ? cause.message : 'The report could not be updated.')
    }
  }

  const updateContentStatus = async (table: 'graduation_memories' | 'congratulations', item: ModeratedClassContent, status: 'approved' | 'rejected') => {
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from(table).update({ approval_status: status }).eq('id', item.id)
      if (error) throw error
      await loadModerationData()
    } catch (cause) {
      setPanelError(cause instanceof Error ? cause.message : 'The class content could not be updated.')
    }
  }

  const setModerator = async (enabled: boolean) => {
    setModeratorMessage('')
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.rpc('set_moderator_username', { target_username: moderatorUsername.trim(), enabled })
      if (error) throw error
      setModeratorMessage(`Content manager access ${enabled ? 'given to' : 'removed from'} ${moderatorUsername.trim()}.`)
      setModeratorUsername('')
    } catch (cause) {
      setModeratorMessage(cause instanceof Error ? cause.message : 'Moderator access could not be changed.')
    }
  }

  const saveEventSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('event_settings').update({
        event_title: eventTitle.trim(),
        ceremony_at: new Date(ceremonyAt).toISOString(),
        hologram_wall_enabled: wallEnabled,
      }).eq('setting_key', 'ceremony')
      if (error) throw error
      await loadModerationData()
      setModeratorMessage('Event details saved. The countdown and hologram wall will update right away.')
    } catch (cause) {
      setPanelError(cause instanceof Error ? cause.message : 'Event settings could not be saved.')
    }
  }

  if (checkingRole) return <p className="loading-state" role="status">Checking site access…</p>
  if (!userId) return <section className="page-section admin-page">
    <header className="page-header"><p className="eyebrow">SITE TEAM</p><h1>Content manager <em>sign in</em></h1></header>
    <form className="graduate-account-form admin-login" onSubmit={signIn}>
      <label htmlFor="admin-username">USER NAME</label><input id="admin-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required/>
      <label htmlFor="admin-password">PASSWORD</label><input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required/>
      {loginError && <p className="form-error" role="alert">{loginError}</p>}
      <button className="button primary" disabled={busy}>{busy ? 'PLEASE WAIT…' : 'SIGN IN'}</button>
    </form>
  </section>
  if (!['owner', 'moderator'].includes(role)) return <section className="page-section admin-page"><header className="page-header"><p className="eyebrow">SITE TEAM</p><h1>Access <em>restricted</em></h1></header><p className="empty-state" role="status">{roleError || 'This account does not have content manager access.'}</p></section>

  return <section className="page-section admin-page">
    <header className="page-header"><p className="eyebrow">{role === 'owner' ? 'SITE OWNER' : 'CONTENT MANAGER'}</p><h1>Manage the <em>universe</em></h1><p>Graduate profiles appear right away. Use these tools to manage content when needed.</p></header>
    {panelError && <p className="form-error" role="alert">{panelError}</p>}
    <section className="moderation-section"><h2>Graduate profiles</h2>
      {graduates.map((graduate) => <article className="moderation-row" key={graduate.id}>
        <div><h3>{graduate.full_name}</h3><p>{graduate.programme}</p></div>
        <div className="moderation-actions">
          <button className="button ghost" onClick={() => void setProfileStatus(graduate, graduate.approval_status === 'removed' ? 'approved' : 'removed')}>{graduate.approval_status === 'removed' ? 'RESTORE PROFILE' : 'REMOVE PROFILE'}</button>
          <button className="button ghost" onClick={() => void setFeatured(graduate)}>{graduate.is_featured ? 'REMOVE HIGHLIGHT' : 'HIGHLIGHT GRADUATE'}</button>
          <details><summary>EDIT PROFILE</summary><ProfileEditor graduate={graduate} moderatorAllowed onSaved={() => void loadModerationData()}/></details>
          <Link className="button ghost" to={`/graduate/${graduate.slug}`}>VIEW</Link>
        </div>
      </article>)}
      {!graduates.length && <p className="empty-state">No public profiles are currently available.</p>}
    </section>
    <section className="moderation-section"><h2>Reports</h2>
      {reports.map((report) => <article className="moderation-row" key={report.id}>
        <div><h3>{report.target_type === 'graduate' ? 'Graduate profile report' : report.target_type === 'memory' ? 'Memory report' : 'Congratulations report'}</h3><p>{report.reason}</p></div>
        <div className="moderation-actions">
          <Link className="button ghost" to={report.target_type === 'graduate'
            ? `/graduate/${graduates.find((graduate) => graduate.id === report.target_id)?.slug ?? ''}`
            : report.target_type === 'memory'
              ? `/memories#${report.target_id}`
              : `/congratulations#${report.target_id}`}>VIEW REPORTED CONTENT</Link>
          <button className="button ghost" onClick={() => void updateReport(report, 'reviewed')}>MARK AS CHECKED</button>
          <button className="button ghost" onClick={() => void updateReport(report, 'dismissed')}>CLOSE REPORT</button>
        </div>
      </article>)}
      {!reports.length && <p className="empty-state">No open reports.</p>}
    </section>
    <section className="moderation-section"><h2>Class memories</h2>
      {memories.map((item) => <article className="moderation-row" key={item.id}><p>{item.caption} · {readableContentStatus(item.approval_status)}</p><div className="moderation-actions"><ClassContentEditor table="graduation_memories" item={item} onSaved={() => void loadModerationData()}/>{item.approval_status !== 'rejected' && <button className="button ghost" onClick={() => void updateContentStatus('graduation_memories', item, 'rejected')}>REMOVE</button>}{item.approval_status === 'rejected' && <button className="button ghost" onClick={() => void updateContentStatus('graduation_memories', item, 'approved')}>RESTORE</button>}</div></article>)}
      {!memories.length && <p className="empty-state">No memory submissions.</p>}
    </section>
    <section className="moderation-section"><h2>Congratulations</h2>
      {congratulations.map((item) => <article className="moderation-row" key={item.id}><p>{item.sender_name}: {item.message} · {readableContentStatus(item.approval_status)}</p><div className="moderation-actions"><ClassContentEditor table="congratulations" item={item} onSaved={() => void loadModerationData()}/>{item.approval_status !== 'rejected' && <button className="button ghost" onClick={() => void updateContentStatus('congratulations', item, 'rejected')}>REMOVE</button>}{item.approval_status === 'rejected' && <button className="button ghost" onClick={() => void updateContentStatus('congratulations', item, 'approved')}>RESTORE</button>}</div></article>)}
      {!congratulations.length && <p className="empty-state">No congratulations submissions.</p>}
    </section>
    {role === 'owner' && <section className="moderation-section"><h2>Site team access</h2>
      <label htmlFor="moderator-username">ACCOUNT USER NAME</label><input id="moderator-username" value={moderatorUsername} onChange={(event) => setModeratorUsername(event.target.value)} minLength={3} maxLength={30}/>
      <div className="moderation-actions"><button className="button primary" onClick={() => void setModerator(true)} disabled={!moderatorUsername.trim()}>GIVE CONTENT MANAGER ACCESS</button><button className="button ghost" onClick={() => void setModerator(false)} disabled={!moderatorUsername.trim()}>REMOVE CONTENT MANAGER ACCESS</button></div>
      {moderatorMessage && <p className="success-state" role="status">{moderatorMessage}</p>}
    </section>}
    {role === 'owner' && <section className="moderation-section"><h2>Event settings</h2>
      <form onSubmit={saveEventSettings}>
        <label htmlFor="event-title">EVENT TITLE</label><input id="event-title" value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} minLength={3} maxLength={120} required/>
        <label htmlFor="event-date">CEREMONY DATE AND TIME</label><input id="event-date" type="datetime-local" value={ceremonyAt} onChange={(event) => setCeremonyAt(event.target.value)} required/>
        <label><input type="checkbox" checked={wallEnabled} onChange={(event) => setWallEnabled(event.target.checked)}/> SHOW THE HOLOGRAM WALL</label>
        <button className="button primary" type="submit">SAVE EVENT SETTINGS</button>
      </form>
      {moderatorMessage && <p className="success-state" role="status">{moderatorMessage}</p>}
    </section>}
    <section className="moderation-section"><h2>Recent site activity</h2>
      {auditLogs.map((entry) => <article className="moderation-row" key={entry.id}><p>{readableAuditAction(entry)}</p><time>{new Date(entry.created_at).toLocaleString()}</time></article>)}
    </section>
  </section>
}

export default function BeyondStarsApp(){return <BrowserRouter><Shell><Routes><Route path="/" element={<Home/>}/><Route path="/create" element={<Studio/>}/><Route path="/graduates" element={<Gallery/>}/><Route path="/hologram-wall" element={<HologramWall/>}/><Route path="/graduate/:slug" element={<Profile/>}/><Route path="/memories" element={<Memories/>}/><Route path="/congratulations" element={<Congratulations/>}/><Route path="/about" element={<About/>}/><Route path="/admin" element={<Admin/>}/></Routes></Shell></BrowserRouter>}
