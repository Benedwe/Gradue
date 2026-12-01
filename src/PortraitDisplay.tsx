import { useEffect, useRef, useState } from 'react'
import type { PortraitRenderer } from './portraitRenderer'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

type PortraitDisplayProps = {
  imageUrl?: string
  showControl?: boolean
  enableCameraView?: boolean
  name?: string
}

type CelebrationMessage = { message: string; sender_name: string }

const fallbackMessages: CelebrationMessage[] = [
  { message: 'Your hard work brought you here. Your story is only beginning.', sender_name: 'The Class of 2026' },
  { message: 'Congratulations on everything you have achieved. Keep reaching higher.', sender_name: 'Your classmates' },
  { message: 'The memories we made will stay with us wherever we go.', sender_name: 'The Class of 2026' },
]

export default function PortraitDisplay({ imageUrl, showControl = false, enableCameraView = false, name = 'Graduate' }: PortraitDisplayProps) {
  const [hologramEnabled, setHologramEnabled] = useState(true)
  const [unavailableImageUrl, setUnavailableImageUrl] = useState<string>()
  const imageUnavailable = Boolean(imageUrl && unavailableImageUrl === imageUrl)
  const [renderedImageUrl, setRenderedImageUrl] = useState<string>()
  const [rendererError, setRendererError] = useState<{ imageUrl: string; message: string }>()
  const rendererReady = Boolean(imageUrl && renderedImageUrl === imageUrl && !imageUnavailable)
  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [messages, setMessages] = useState(fallbackMessages)
  const [messageIndex, setMessageIndex] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const portraitContainerRef = useRef<HTMLDivElement>(null)
  const portraitCanvasRef = useRef<HTMLCanvasElement>(null)
  const portraitRendererRef = useRef<PortraitRenderer | null>(null)
  const hologramEnabledRef = useRef(hologramEnabled)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const isMountedRef = useRef(true)
  const currentMessage = messages[messageIndex % messages.length]

  useEffect(() => {
    const container = portraitContainerRef.current
    const canvas = portraitCanvasRef.current
    if (!container || !canvas || !imageUrl || imageUnavailable) {
      return
    }

    let cancelled = false
    let activeRenderer: PortraitRenderer | undefined
    void import('./portraitRenderer').then(({ createPortraitRenderer }) => {
      if (cancelled) return
      activeRenderer = createPortraitRenderer(container, canvas, imageUrl, (ready, message) => {
        if (cancelled) return
        setRenderedImageUrl(ready ? imageUrl : undefined)
        setRendererError(message ? { imageUrl, message } : undefined)
      })
      portraitRendererRef.current = activeRenderer
      activeRenderer.setHologram(hologramEnabledRef.current)
    }).catch(() => {
      if (!cancelled) setRendererError({ imageUrl, message: 'The hologram renderer could not be loaded. Your photo preview is still available.' })
    })

    return () => {
      cancelled = true
      activeRenderer?.dispose()
      if (portraitRendererRef.current === activeRenderer) portraitRendererRef.current = null
    }
  }, [imageUnavailable, imageUrl])

  useEffect(() => {
    hologramEnabledRef.current = hologramEnabled
    portraitRendererRef.current?.setHologram(hologramEnabled)
  }, [hologramEnabled])

  const stopCamera = () => {
    const activeStream = cameraStreamRef.current
    cameraStreamRef.current = null
    activeStream?.getTracks().forEach((track) => track.stop())
    setCameraStream(null)
    setCameraEnabled(false)
    setCameraError('')
  }

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
    }
  }, [])

  useEffect(() => {
    const stopCameraWhenHidden = () => {
      if (!document.hidden || !cameraStreamRef.current) return
      const activeStream = cameraStreamRef.current
      cameraStreamRef.current = null
      activeStream.getTracks().forEach((track) => track.stop())
      setCameraStream(null)
      setCameraEnabled(false)
    }

    document.addEventListener('visibilitychange', stopCameraWhenHidden)
    return () => document.removeEventListener('visibilitychange', stopCameraWhenHidden)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = cameraStream
    if (cameraStream) void video.play().catch(() => {
      if (!isMountedRef.current) return
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
      setCameraStream(null)
      setCameraEnabled(false)
      setCameraError('The camera preview could not start. Please try again.')
    })
    return () => { video.srcObject = null }
  }, [cameraStream])

  useEffect(() => {
    let cancelled = false

    const loadMessages = async () => {
      if (!isSupabaseConfigured) return
      try {
        const supabase = await getSupabaseClient()
        if (!supabase) return
        const { data, error } = await supabase
          .from('congratulations')
          .select('message, sender_name')
          .eq('approval_status', 'approved')
          .order('created_at', { ascending: false })
          .limit(50)

        if (error || cancelled || !data?.length) return
        const submittedMessages = data
          .filter((item) => typeof item.message === 'string' && item.message.trim() && typeof item.sender_name === 'string' && item.sender_name.trim())
          .map((item) => ({ message: item.message.trim(), sender_name: item.sender_name.trim() }))
        if (submittedMessages.length && !cancelled) {
          setMessages(submittedMessages)
          setMessageIndex(0)
        }
      } catch {
        // Keep the built-in messages visible if the congratulations feed is unavailable.
      }
    }

    void loadMessages()
    const refreshTimer = window.setInterval(() => void loadMessages(), 60_000)
    return () => {
      cancelled = true
      window.clearInterval(refreshTimer)
    }
  }, [])

  useEffect(() => {
    const rotationTimer = window.setInterval(() => {
      setMessageIndex((index) => (index + 1) % messages.length)
    }, 6_000)
    return () => window.clearInterval(rotationTimer)
  }, [messages.length])

  // This preview stays on-device and is never recorded or uploaded.
  const startCamera = async () => {
    setCameraError('')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera view needs a supported browser and a secure HTTPS connection.')
      return
    }

    setCameraLoading(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })

      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      cameraStreamRef.current = stream
      setCameraStream(stream)
      setCameraEnabled(true)
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (cameraStreamRef.current !== stream) return
        cameraStreamRef.current = null
        if (isMountedRef.current) {
          setCameraStream(null)
          setCameraEnabled(false)
          setCameraError('Camera access ended. Tap “View in your space” to restart it.')
        }
      }, { once: true })
    } catch (cause) {
      if (!isMountedRef.current) return
      const errorName = cause instanceof DOMException ? cause.name : ''
      const message = errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError'
        ? 'Allow camera access in your browser to use this view.'
        : errorName === 'NotFoundError'
          ? 'No camera was found on this device.'
          : errorName === 'NotReadableError'
            ? 'The camera is busy or unavailable. Close other apps using it, then try again.'
            : 'The camera could not start. Please try again.'
      setCameraError(message)
    } finally {
      if (isMountedRef.current) setCameraLoading(false)
    }
  }

  return (
    <div ref={portraitContainerRef} className={`portrait-display${hologramEnabled ? ' is-holographic' : ''}${imageUnavailable ? ' has-no-photo' : ''}${rendererReady ? ' has-webgl' : ''}${cameraEnabled ? ' is-camera-view' : ''}`} role="group" aria-label={`Holographic portrait of ${name}`}>
      {enableCameraView && <video ref={videoRef} className="ar-camera-feed" autoPlay muted playsInline aria-label="Live camera background for the portrait"/>}
      {imageUrl && !imageUnavailable ? (
        <img className="portrait-source" src={imageUrl} alt={`Portrait of ${name}`} onError={() => setUnavailableImageUrl(imageUrl)} />
      ) : (
        <div className="portrait-placeholder">
          {imageUnavailable && <span className="portrait-initials" aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('')}</span>}
          <span>{imageUnavailable ? 'Photo coming soon' : 'Class of 2026'}</span>
        </div>
      )}
      {imageUrl && !imageUnavailable && <canvas ref={portraitCanvasRef} className={`portrait-webgl${rendererReady ? ' is-ready' : ''}`} aria-hidden="true"/>}
      <div className="hologram-overlay" aria-hidden="true" />
      {rendererError && rendererError.imageUrl === imageUrl && <p className="renderer-fallback-note" role="status">{rendererError.message}</p>}
      {hologramEnabled && (
        <div className="hologram-message" key={`${messageIndex}-${currentMessage.message}`} aria-live="off">
          <p>{currentMessage.message}</p>
          <span>— {currentMessage.sender_name}</span>
          <button type="button" onClick={() => setMessageIndex((index) => (index + 1) % messages.length)} aria-label="Show the next congratulations message">NEXT</button>
        </div>
      )}
      {showControl && (
        <button
          type="button"
          className="hologram-toggle"
          aria-pressed={hologramEnabled}
          onClick={() => setHologramEnabled((enabled) => !enabled)}
        >
          {hologramEnabled ? 'Hologram on' : 'Hologram off'}
        </button>
      )}
      {enableCameraView && (
        <>
          <button
            type="button"
            className="camera-view-toggle"
            aria-pressed={cameraEnabled}
            disabled={cameraLoading}
            onClick={() => cameraEnabled ? stopCamera() : void startCamera()}
          >
            {cameraLoading ? 'STARTING CAMERA…' : cameraEnabled ? 'EXIT CAMERA VIEW' : 'VIEW IN CAMERA'}
          </button>
          {cameraError && <p className="camera-view-error" role="alert">{cameraError}</p>}
        </>
      )}
    </div>
  )
}
