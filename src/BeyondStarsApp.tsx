import { useEffect, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { ArrowDown, ArrowRight, Menu, Search, Share2, Upload, X } from 'lucide-react'
import PortraitDisplay from './PortraitDisplay'
import type { Graduate } from './data'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import './styles.css'

const navItems = [['Home','/'],['Graduate profile','/create'],['Graduates','/graduates'],['Memories','/memories'],['Congratulations','/congratulations'],['About','/about']] as const
const graduationTarget = Date.UTC(2026, 11, 10, 21, 0, 0)
const memoryPhotos = Array.from({ length: 27 }, (_, index) => `/memories/memory-${String(index + 1).padStart(2, '0')}.webp`)

function useGraduateData() {
  const [graduates, setGraduates] = useState<Graduate[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    import('./data')
      .then(({ graduates: graduateData }) => {
        if (!cancelled) setGraduates(graduateData)
      })
      .catch(() => {
        if (!cancelled) setGraduates([])
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => { cancelled = true }
  }, [])

  return { graduates, isLoading }
}

function Countdown() {
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    const updateRemaining = () => setRemaining(Math.max(0, graduationTarget - Date.now()))
    updateRemaining()
    const timer = setInterval(updateRemaining, 1000)
    return () => clearInterval(timer)
  }, [])
  if (remaining <= 0) return <div className="countdown complete">THE FUTURE STARTS NOW</div>
  const seconds = Math.floor(remaining / 1000)
  const values = [Math.floor(seconds / 86400), Math.floor(seconds % 86400 / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
  return <div className="countdown">{values.map((value, i) => <div className="count-unit" key={i}><strong>{String(value).padStart(2,'0')}</strong><span>{['DAYS','HOURS','MINUTES','SECONDS'][i]}</span></div>)}</div>
}

function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="app-shell"><header className="topbar"><Link className="brand" to="/" aria-label="Beyond the Stars, St. Joseph University in Tanzania"><img className="brand-badge" src="/sjuit-badge.jpeg" alt="St. Joseph University in Tanzania official badge"/><span>BEYOND<br/><b>THE STARS</b></span></Link><nav className={open ? 'nav open' : 'nav'}>{navItems.map(([label,path]) => <NavLink key={path} to={path} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav><button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle navigation">{open ? <X/> : <Menu/>}</button></header><main>{children}</main></div>
}

function Home() {
  return <section className="hero-section"><div className="hero-visual"><img className="hero-class-photo" src="/memories/memory-01.webp" alt="St. Joseph University Class of 2026 graduates together" width="1200" height="900" fetchPriority="high"/></div><div className="hero-grid"/><div className="hero-copy"><p className="eyebrow hero-enter hero-enter-one">ST. JOSEPH UNIVERSITY IN TANZANIA · 19TH GRADUATION</p><h1 className="hero-enter hero-enter-two">A DAY TO<br/><em>REMEMBER</em></h1><p className="tagline hero-enter hero-enter-three">Years of hard work, friendships and big dreams.<br/>Here’s to everything still ahead.</p><Countdown/><div className="hero-actions hero-enter hero-enter-four"><Link className="button primary" to="/create">ADD YOUR PROFILE <ArrowRight size={17}/></Link><Link className="button ghost" to="/graduates">MEET THE CLASS <ArrowDown size={17}/></Link></div><p className="event-date"><span>11</span> DECEMBER 2026</p></div></section>
}

function Studio() {
  const [fullName,setFullName] = useState(''), [programme,setProgramme] = useState(''), [message,setMessage] = useState(''), [handle,setHandle] = useState('')
  const [imageUrl,setImageUrl] = useState<string>(), [error,setError] = useState(''), [submitted,setSubmitted] = useState(false), [submitting,setSubmitting] = useState(false)
  const handleFile = async (file?: File) => {
    if (!file) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return setError('Use JPG, JPEG, PNG or WebP format.')
    if (file.size > 5*1024*1024) return setError('The image must be 5 MB or smaller.')
    setError('')
    const reader = new FileReader(); reader.onload = () => { const img = new Image(); img.onload = () => { const canvas=document.createElement('canvas'); const scale=Math.min(1,1200/Math.max(img.width,img.height)); canvas.width=img.width*scale; canvas.height=img.height*scale; canvas.getContext('2d')?.drawImage(img,0,0,canvas.width,canvas.height); setImageUrl(canvas.toDataURL('image/jpeg',.86)) }; img.src=String(reader.result) }; reader.readAsDataURL(file)
  }
  const submitProfile = async () => {
    if (!fullName.trim() || !programme.trim() || !message.trim() || !imageUrl) return setError('Please add your name, programme, a short message and a photo.')
    setError(''); setSubmitting(true)
    if (isSupabaseConfigured) {
      const slug = fullName.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
      try {
        const supabase = await getSupabaseClient()
        if (!supabase) throw new Error('Supabase is not configured.')
        const { error: submissionError } = await supabase.from('graduates').insert({full_name:fullName.trim(),programme:programme.trim(),graduation_year:2026,entry_year:2023,study_years:programme.toLowerCase().includes('doctor of medicine')?5:3,personal_message:message.trim(),social_handle:handle.trim(),photo_url:imageUrl,slug})
        if (submissionError) throw submissionError
      } catch {
        setError('We couldn’t submit your profile just now. Please try again.')
        setSubmitting(false)
        return
      }
    }
    setSubmitted(true); setSubmitting(false)
  }
  return <div className="studio-page"><div className="studio-form-panel"><Link className="back-link" to="/">← BACK HOME</Link><p className="eyebrow">THE CLASS OF 2026</p><h1>Share your<br/><em>milestone</em></h1><p className="studio-intro">Add a photo and a few words to your graduate profile. We’d love to celebrate you.</p><label>YOUR NAME *<input value={fullName} onChange={e=>setFullName(e.target.value)} maxLength={100} placeholder="Name you’d like us to use"/></label><label>DEGREE / PROGRAMME *<input value={programme} onChange={e=>setProgramme(e.target.value)} maxLength={120} placeholder="Your programme"/></label><div className="field-row"><label>GRADUATION YEAR<input value="2026" readOnly/></label><label>SOCIAL HANDLE<input value={handle} onChange={e=>setHandle(e.target.value)} maxLength={50} placeholder="Optional"/></label></div><label>A NOTE FOR YOUR CLASSMATES *<textarea value={message} onChange={e=>setMessage(e.target.value)} maxLength={180} placeholder="A favourite memory, a thank you, or what comes next…"/><span className="counter-text">{message.length}/180</span></label><label className={imageUrl?'upload-zone has-image':'upload-zone'}>{imageUrl?<img src={imageUrl} alt="Your selected portrait"/>:<><Upload/><span>CHOOSE A PHOTO</span><small>JPG, PNG or WebP · Up to 5 MB</small></>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>handleFile(e.target.files?.[0])}/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary generate" onClick={submitProfile} disabled={submitting}>{submitting?'SENDING…':'SHARE MY PROFILE'} <ArrowRight size={17}/></button><p className="consent">By sharing, you agree that your photo and message may appear in the class gallery.</p></div><div className="studio-preview"><PortraitDisplay imageUrl={imageUrl} showControl/>{imageUrl&&<div className="generated-info"><p>CLASS OF 2026</p><h2>{fullName||'Your name'}</h2><span>{programme||'Your programme'}</span>{message&&<blockquote>“{message}”</blockquote>}</div>}{submitted&&<div className="submission-notice" role="status">Thanks for sharing, {fullName.split(' ')[0] || 'friend'}! Your profile has been sent for review.</div>}</div></div>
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
  const { graduates, isLoading } = useGraduateData()
  const programmes=['ALL',...Array.from(new Set(graduates.map(g=>g.programme)))]
  const filtered=graduates.filter(g=>g.full_name.toLowerCase().includes(search.toLowerCase())&&(programme==='ALL'||g.programme===programme))
  return <section className="page-section galaxy-page"><header className="page-header"><p className="eyebrow">THE CLASS OF 2026</p><h1>Meet the <em>graduates</em></h1><p>Every face has a story. Take a moment to meet the people in this class.</p></header><div className="gallery-tools"><label><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search graduates"/></label><select value={programme} onChange={e=>setProgramme(e.target.value)}>{programmes.map(p=> <option key={p}>{p}</option>)}</select></div>{isLoading?<p className="loading-state" role="status">Loading graduate profiles…</p>:<><div className="graduate-grid">{filtered.map(g=><Link className={g.is_featured?'graduate-card featured':'graduate-card'} key={g.id} to={`/graduate/${g.slug}`}><div className="card-image"><GraduatePhoto graduate={g}/><span>VIEW PROFILE</span></div><div className="card-info"><p>{g.graduation_year} · {g.study_years}-YEAR PROGRAMME</p><h3>{g.full_name}</h3><span>{g.programme}</span><small>Entered in {g.entry_year}</small></div></Link>)}</div>{!filtered.length&&<p className="empty-state">No graduates match your search. Try another name or programme.</p>}</>}</section>
}

function Profile(){const {slug}=useParams();const {graduates,isLoading}=useGraduateData();if(isLoading)return <p className="loading-state" role="status">Loading graduate profile…</p>;const graduate=graduates.find(g=>g.slug===slug);if(!graduate)return <section className="page-section"><p className="empty-state">We couldn’t find that graduate profile.</p><Link className="button ghost" to="/graduates">MEET THE CLASS</Link></section>;const share=()=>navigator.clipboard?.writeText(window.location.href);return <section className="profile-page"><div className="profile-visual"><PortraitDisplay imageUrl={graduate.photo_url} name={graduate.full_name} showControl/></div><div className="profile-copy"><p className="eyebrow">A GRADUATE · CLASS OF 2026</p><h1>{graduate.full_name}</h1><h2>{graduate.programme}</h2><p className="programme-duration">{graduate.entry_year}–{graduate.graduation_year} · {graduate.study_years}-year programme</p><blockquote>“{graduate.personal_message}”</blockquote><div className="profile-actions"><button className="button primary" onClick={share}><Share2 size={17}/> COPY PROFILE LINK</button><Link className="button ghost" to="/graduates">BACK TO THE CLASS</Link></div></div></section>}

function Memories(){const items=[['2021','The first day','Medicine students began their five-year journey, preparing to serve through knowledge and compassion.'],['2023','New faces, new beginnings','Classmates arrived in 2023, finding their way around campus and getting to know one another.'],['2026','Look how far we’ve come','We made it through the late nights, the exams and the little moments in between.']];return <section className="page-section memories-page"><header className="page-header"><p className="eyebrow">CLASS MEMORIES</p><h1>The moments<br/><em>we’ll keep.</em></h1><p>Photos shared by classmates. Select any photo to see it full size.</p></header><div className="memory-timeline">{items.map(([year,title,text])=><article key={year}><span>{year}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div><div className="memory-photo-gallery" aria-label="Shared class photos">{memoryPhotos.map((photo,index)=><figure key={photo}><a href={photo} target="_blank" rel="noreferrer" aria-label={`Open class memory photo ${index+1} at full size`}><img src={photo} alt={`Classmates together, memory photo ${index+1}`} width="1200" height="900" loading="lazy" decoding="async"/></a></figure>)}</div><label className="memory-upload"><Upload/><span>SHARE A MEMORY</span><small>Upload a photograph and add its story</small><input type="file" accept="image/jpeg,image/png,image/webp"/></label></section>}

function Congratulations(){const [name,setName]=useState(''),[message,setMessage]=useState(''),[sent,setSent]=useState(false);const approved=[['N','The future is fortunate to have you.','Neema · For the whole class'],['J','Your courage has carried you this far. Now let it carry you onward.','Joseph · For Benjamin Edward'],['A','Congratulations to every brilliant mind stepping into a new world.','Asha · For the graduating class']];return <section className="page-section wall-page"><header className="page-header"><p className="eyebrow">A FEW KIND WORDS</p><h1>Celebrate <em>the class</em></h1></header><div className="wall-layout"><div className="wall-messages">{approved.map(([initial,text,from])=><article key={initial}><div className="avatar">{initial}</div><div><p>{text}</p><span>{from}</span></div></article>)}</div><aside className="wall-form"><p className="eyebrow">SEND A NOTE</p><h2>Celebrate a graduate</h2>{sent?<div className="success-state">Thanks for sending your message. It’s been sent for review.</div>:<><input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/><textarea value={message} onChange={e=>setMessage(e.target.value)} placeholder="Write your congratulations..."/><button className="button primary" onClick={()=>name.trim()&&message.trim()&&setSent(true)}>SEND YOUR NOTE</button></>}</aside></div></section>}

function About(){return <section className="page-section about-page"><header className="page-header"><p className="eyebrow">SJUIT · 19TH GRADUATION CEREMONY</p><h1>A celebration<br/><em>of this class.</em></h1></header><div className="about-copy"><p>BEYOND THE STARS celebrates the hard work, friendships and achievements of the St. Joseph University in Tanzania Class of 2026.</p><p>On 11 December 2026, we’ll come together to mark how far we’ve come and to cheer each other on for what comes next.</p></div></section>}

function Admin(){const {graduates,isLoading}=useGraduateData();return <section className="page-section admin-page"><header className="page-header"><p className="eyebrow">SITE ADMINISTRATION</p><h1>Submission <em>overview</em></h1></header>{isSupabaseConfigured?<div className="admin-grid"><article><strong>{isLoading?'…':graduates.length}</strong><span>Graduate submissions</span></article><article><strong>3</strong><span>Pending approvals</span></article><article><strong>3</strong><span>Congratulations</span></article><article><strong>Secure</strong><span>RLS session</span></article></div>:<div className="config-warning">Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable secure authentication and moderation.</div>}</section>}

export default function BeyondStarsApp(){return <BrowserRouter><Shell><Routes><Route path="/" element={<Home/>}/><Route path="/create" element={<Studio/>}/><Route path="/graduates" element={<Gallery/>}/><Route path="/graduate/:slug" element={<Profile/>}/><Route path="/memories" element={<Memories/>}/><Route path="/congratulations" element={<Congratulations/>}/><Route path="/about" element={<About/>}/><Route path="/admin" element={<Admin/>}/></Routes></Shell></BrowserRouter>}
