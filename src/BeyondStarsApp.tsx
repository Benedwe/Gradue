import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { ArrowDown, ArrowRight, Menu, Search, Share2, Upload, X } from 'lucide-react'
import PortraitDisplay from './PortraitDisplay'
import type { Graduate } from './data'
import { getSupabaseClient, isSupabaseConfigured, uploadGraduationPhoto } from './supabase'
import './styles.css'

const navItems = [['Home','/'],['Create profile','/create'],['Graduates universe','/graduates'],['Class memories','/memories'],['Congratulations','/congratulations'],['About','/about']] as const
const graduationTarget = Date.parse('2026-12-10T21:00:00.000Z') // Midnight on 11 December in Africa/Dar_es_Salaam.
const memoryPhotos = Array.from({ length: 27 }, (_, index) => `/memories/memory-${String(index + 1).padStart(2, '0')}.webp`)
const congratulationsPhotoPathPattern = /^congratulations\/[0-9a-f-]{36}\.webp$/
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
    async function loadGraduates() {
      try {
        const { graduates: seedGraduates } = await import('./data')
        const graduatesBySlug = new Map(seedGraduates.map((graduate) => [graduate.slug, graduate]))
        let errorMessage = ''

        if (isSupabaseConfigured) {
          try {
            const supabase = await getSupabaseClient()
            if (!supabase) throw new Error('Supabase is not configured.')

            const pageSize = 500
            for (let from = 0; ; from += pageSize) {
              const { data, error } = await supabase
                .from('graduates')
                .select('id, full_name, slug, registration_number, programme, graduation_year, photo_url, personal_message, entry_year, study_years, is_featured')
                .eq('approval_status', 'approved')
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .range(from, from + pageSize - 1)

              if (error) throw error
              data?.forEach((graduate) => graduatesBySlug.set(graduate.slug, {
                ...graduate,
                registration_number: graduate.registration_number ?? '',
              }))
              if (!data || data.length < pageSize) break
            }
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

    void loadGraduates()

    return () => { cancelled = true }
  }, [])

  return { graduates, isLoading, loadError }
}

function Countdown() {
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    const updateRemaining = () => setRemaining(Math.max(0, graduationTarget - Date.now()))
    updateRemaining()
    const timer = setInterval(updateRemaining, 1000)
    return () => clearInterval(timer)
  }, [])
  if (remaining <= 0) return <div className="countdown complete" role="timer" aria-label="The graduation ceremony is underway">THE FUTURE STARTS NOW</div>
  const seconds = Math.floor(remaining / 1000)
  const values = [Math.floor(seconds / 86400), Math.floor(seconds % 86400 / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
  return <div className="countdown" role="timer" aria-label={`Countdown to 11 December 2026 in Africa/Dar_es_Salaam: ${values[0]} days, ${values[1]} hours, ${values[2]} minutes and ${values[3]} seconds`}>{values.map((value, i) => <div className="count-unit" key={i}><strong>{String(value).padStart(2,'0')}</strong><span>{['DAYS','HOURS','MINUTES','SECONDS'][i]}</span></div>)}</div>
}

function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="app-shell"><a className="skip-link" href="#main-content">Skip to content</a><header className="topbar"><Link className="brand" to="/" aria-label="SJUIT: Into the Future — Beyond the Stars"><img className="brand-badge" src="/sjuit-badge.webp" alt="St. Joseph University in Tanzania official badge"/><span><b>SJUIT: INTO THE FUTURE</b><small>BEYOND THE STARS</small></span></Link><nav id="primary-navigation" className={open ? 'nav open' : 'nav'} aria-label="Primary navigation">{navItems.map(([label,path]) => <NavLink key={path} to={path} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav><button type="button" className="menu-button" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={open} aria-controls="primary-navigation">{open ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}</button></header><main id="main-content">{children}</main></div>
}

function Home() {
  return <><section className="hero-section" aria-labelledby="home-title"><div className="hero-visual"><img className="hero-class-photo" src="/memories/memory-01.webp" alt="St. Joseph University Class of 2026 graduates together" width="1200" height="900" fetchPriority="high" decoding="async"/></div><div className="hero-grid" aria-hidden="true"/><div className="hero-copy"><p className="eyebrow hero-enter hero-enter-one">SJUIT: INTO THE FUTURE · 19TH GRADUATION CEREMONY</p><h1 id="home-title" className="hero-enter hero-enter-two">BEYOND THE<br/><em>STARS</em></h1><p className="tagline hero-enter hero-enter-three">Years of hard work, friendships and big dreams.<br/>Here’s to everything still ahead.</p><Countdown/><div className="hero-actions hero-enter hero-enter-four"><Link className="button primary" to="/create">CREATE YOUR PROFILE <ArrowRight size={17}/></Link><Link className="button ghost" to="/graduates">MEET THE CLASS <ArrowDown size={17}/></Link></div><p className="event-date"><span>11</span> DECEMBER 2026</p></div></section><section className="hologram-invitation" aria-labelledby="hologram-invitation-title"><div><p className="eyebrow">YOUR GRADUATION · YOUR STORY</p><h2 id="hologram-invitation-title">YOUR MOMENT.<br/>YOUR LEGACY.<br/><em>YOUR UNIVERSE.</em></h2><p>Upload your portrait and experience your achievement as a holographic projection in the SJUIT universe.</p><Link className="button primary" to="/create">CREATE YOUR HOLOGRAM <ArrowRight size={17}/></Link></div><div className="hologram-invitation-visual" aria-hidden="true"><div className="hologram-invitation-ring"/><img src="/sjuit-badge.webp" alt="" width="160" height="160" loading="lazy" decoding="async"/></div></section></>
}

function Studio() {
  const photoInputRef = useRef<HTMLInputElement>(null)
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
      setError('Profile submissions are temporarily unavailable. Please try again later.')
      return
    }

    const slug = fullName.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (slug.length < 2) {
      setError('Please use a name that can be included in your profile link.')
      return
    }

    setError('')
    setSubmitting(true)
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')

      const photoPath = `graduates/${crypto.randomUUID()}.webp`
      const photoPublicUrl = await uploadGraduationPhoto(photoBlob, photoPath, setPhotoProgress)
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
        photo_url: photoPublicUrl,
        personal_message: message.trim(),
        social_handle: handle.trim() || null,
        approval_status: 'approved',
      })
      if (insertError) throw insertError
      setProfileSlug(slug)
      setSubmitted(true)
    } catch (cause) {
      const errorCode = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null
      setError(errorCode === '23505'
        ? 'That profile link is already in use. Try a different name.'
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
      <label htmlFor="graduate-name">YOUR NAME *</label>
      <input id="graduate-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} placeholder="Name you’d like us to use" disabled={submitted}/>
      <label htmlFor="graduate-programme">DEGREE / PROGRAMME *</label>
      <select id="graduate-programme" value={programme} onChange={(event) => setProgramme(event.target.value)} disabled={submitted}>
        <option value="" disabled>Select your course</option>
        {programmeGroups.map(({ institution, programmes }) => <optgroup key={institution} label={institution}>{programmes.map((course) => <option key={course} value={course}>{course}</option>)}</optgroup>)}
      </select>
      <div className="field-row">
        <label htmlFor="graduation-year">GRADUATION YEAR<input id="graduation-year" value="2026" readOnly/></label>
        <label htmlFor="social-handle">SOCIAL HANDLE<input id="social-handle" value={handle} onChange={(event) => setHandle(event.target.value)} maxLength={50} placeholder="Optional" disabled={submitted}/></label>
      </div>
      <label htmlFor="graduate-message">A NOTE FOR YOUR CLASSMATES *</label>
      <div className="graduate-message-field">
        <textarea id="graduate-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={180} placeholder="A favourite memory, a thank you, or what comes next…" disabled={submitted}/>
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
        {imageUrl ? <img src={imageUrl} alt="Preview of your selected portrait"/> : <><Upload aria-hidden="true"/><span>DROP A PHOTO HERE OR CHOOSE A FILE</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}
        <input ref={photoInputRef} className="photo-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => selectPhoto(event.currentTarget.files?.[0])} disabled={submitted} aria-label="Choose a portrait from your device"/>
      </div>
      {!submitted && <div className="photo-actions"><button type="button" className="button ghost" onClick={() => photoInputRef.current?.click()} disabled={submitted}>{imageUrl ? 'REPLACE PHOTO' : 'CHOOSE PHOTO'}</button>{imageUrl && <button type="button" className="button ghost" onClick={removePhoto}>REMOVE PHOTO</button>}</div>}
      {submitting && <div className="upload-progress-wrap" role="status"><label htmlFor="graduate-upload-progress">Uploading portrait: {photoProgress}%</label><progress id="graduate-upload-progress" value={photoProgress} max="100"/></div>}
      {!isSupabaseConfigured && <p className="form-error" role="status">Profile publishing is unavailable until the Supabase connection is configured. You can still preview your hologram.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {submitted && <div className="success-state" role="status">Your profile is published. <Link to={`/graduate/${profileSlug}`}>View your graduate profile</Link>.</div>}
      <button className="button primary generate" onClick={submitProfile} disabled={submitting || submitted || !isSupabaseConfigured}>{submitting ? 'PUBLISHING…' : submitted ? 'PROFILE PUBLISHED' : 'SHARE MY PROFILE'} <ArrowRight size={17}/></button>
    </div>
    <div className="studio-preview">
      <PortraitDisplay imageUrl={imageUrl} name={fullName || 'Your graduate portrait'} showControl/>
      {imageUrl && <div className="generated-info"><p>LOCAL HOLOGRAM PREVIEW · CLASS OF 2026</p><h2>{fullName || 'Your name'}</h2><span>{programme || 'Your programme'}</span>{message && <blockquote>“{message}”</blockquote>}</div>}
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

function Profile(){const {slug}=useParams();const {graduates,isLoading}=useGraduateData();if(isLoading)return <p className="loading-state" role="status">Loading graduate profile…</p>;const graduate=graduates.find(g=>g.slug===slug);if(!graduate)return <section className="page-section"><p className="empty-state">We couldn’t find that graduate profile.</p><Link className="button ghost" to="/graduates">MEET THE CLASS</Link></section>;const share=()=>navigator.clipboard?.writeText(window.location.href);return <section className="profile-page"><div className="profile-visual"><PortraitDisplay imageUrl={graduate.photo_url} name={graduate.full_name} showControl enableCameraView/></div><div className="profile-copy"><p className="eyebrow">A GRADUATE · CLASS OF 2026</p><h1>{graduate.full_name}</h1><h2>{graduate.programme}</h2><p className="programme-duration">{graduate.entry_year}–{graduate.graduation_year} · {graduate.study_years}-year programme</p><blockquote>“{graduate.personal_message}”</blockquote><div className="profile-actions"><button className="button primary" onClick={share}><Share2 size={17}/> COPY PROFILE LINK</button><Link className="button ghost" to="/graduates">BACK TO THE CLASS</Link></div></div></section>}

type ClassMemory = { id: string; media_url: string; caption: string; created_at: string }

function Memories() {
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
      setError('Memory uploads are unavailable until the Supabase connection is configured.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')
      const photoPath = `memories/${crypto.randomUUID()}.webp`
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
      }).select('id, media_url, caption, created_at').single()
      if (insertError) throw insertError
      if (savedMemory) setMemories((existing) => [savedMemory as ClassMemory, ...existing])

      setSent(true)
      setCaption('')
      setPhoto(undefined)
    } catch {
      setError('We couldn’t save your memory. Please try again.')
    } finally {
      setIsSubmitting(false)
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
        /^\/storage\/v1\/object\/public\/graduation-media\/memories\/[0-9a-f-]{36}\.webp$/.test(url.pathname)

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
      {memories.filter((memory) => isTrustedMemoryUrl(memory.media_url)).map((memory) => <figure key={memory.id}>
        <a href={memory.media_url} target="_blank" rel="noreferrer" aria-label={`Open memory: ${memory.caption}`}>
          <img src={memory.media_url} alt={memory.caption} width="1200" height="900" loading="lazy" decoding="async"/>
        </a><figcaption>{memory.caption}</figcaption>
      </figure>)}
      {!isSupabaseConfigured ? memoryPhotos.map((photoPath, index) => <figure key={photoPath}>
        <a href={photoPath} target="_blank" rel="noreferrer" aria-label={`Open class memory photo ${index + 1} at full size`}>
          <img src={photoPath} alt={`Classmates together, memory photo ${index + 1}`} width="1200" height="900" loading="lazy" decoding="async"/>
        </a>
      </figure>) : null}
    </div>
    {loadError ? <p className="form-error" role="alert">{loadError}</p> : null}
    <aside className="memory-upload-panel">
      <p className="eyebrow">ADD TO THE ALBUM</p><h2>Share a class memory</h2>
      {sent ? <p className="success-state" role="status">Thanks for sharing! Your photo and story are now in the class album.</p> : null}
      <form className="memory-upload-form" onSubmit={submitMemory}>
        <label htmlFor="memory-caption">YOUR STORY</label>
        <textarea id="memory-caption" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="What’s happening in this photo?" maxLength={500} required/>
        <label className="memory-upload" htmlFor="memory-photo">
          {photo ? <img src={photo.previewUrl} alt="Preview of the selected memory"/> : <><Upload aria-hidden="true"/><span>CHOOSE A PHOTO</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}
          <input id="memory-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void choosePhoto(event.target.files?.[0])} required={!photo}/>
        </label>
        {error && !isLoading ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="button primary" type="submit" disabled={isSubmitting || !isSupabaseConfigured}>{isSubmitting ? 'SAVING…' : 'SHARE THIS MEMORY'} <ArrowRight size={17}/></button>
      </form>
    </aside>
  </section>
}

function Congratulations() {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; previewUrl: string }>()
  const [messages, setMessages] = useState<CongratulationsMessage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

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

    setError('')
    setIsSubmitting(true)
    let photoPath: string | undefined
    try {
      const supabase = await getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured.')

      photoPath = `congratulations/${crypto.randomUUID()}.webp`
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
      }).select('id, sender_name, message, photo_path, created_at').single()
      if (insertError) throw insertError
      if (savedMessage) setMessages((existing) => [savedMessage as CongratulationsMessage, ...existing])

      setSent(true)
      setName('')
      setMessage('')
      setPhoto(undefined)
    } catch {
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
          return <article className="wall-message-card" key={item.id}>
            {photoUrl ? <img className="wall-message-photo" src={photoUrl} alt={`Photo shared by ${item.sender_name}`} loading="lazy" decoding="async"/> : <div className="avatar" aria-hidden="true">{initials}</div>}
            <div className="wall-message-copy"><p>{item.message}</p><span>With love, {item.sender_name}</span></div>
          </article>
        })}
        {error && !isSubmitting ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
      <aside className="wall-form">
        <p className="eyebrow">SEND A NOTE</p><h2>Celebrate a graduate</h2>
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
          <button className="button primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'SENDING…' : 'SEND YOUR NOTE'} <ArrowRight size={17}/></button>
        </form>
      </aside>
    </div>
  </section>
}

function About(){return <section className="page-section about-page"><header className="page-header"><p className="eyebrow">SJUIT: INTO THE FUTURE · 19TH GRADUATION CEREMONY</p><h1>A celebration<br/><em>of this class.</em></h1></header><div className="about-copy"><p>BEYOND THE STARS celebrates the hard work, friendships and achievements of the St. Joseph University in Tanzania Class of 2026.</p><p>On 11 December 2026, we’ll come together to mark how far we’ve come and to cheer each other on for what comes next.</p></div></section>}

function Admin(){return <section className="page-section admin-page"><header className="page-header"><p className="eyebrow">SITE ADMINISTRATION</p><h1>Submission <em>overview</em></h1></header><p className="empty-state" role="status">Administrator controls are not available on this public page. Manage database access and administrator accounts from the Supabase dashboard.</p></section>}

export default function BeyondStarsApp(){return <BrowserRouter><Shell><Routes><Route path="/" element={<Home/>}/><Route path="/create" element={<Studio/>}/><Route path="/graduates" element={<Gallery/>}/><Route path="/graduate/:slug" element={<Profile/>}/><Route path="/memories" element={<Memories/>}/><Route path="/congratulations" element={<Congratulations/>}/><Route path="/about" element={<About/>}/><Route path="/admin" element={<Admin/>}/></Routes></Shell></BrowserRouter>}
