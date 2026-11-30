import { useState } from 'react'

type PortraitDisplayProps = {
  imageUrl?: string
  showControl?: boolean
  name?: string
}

export default function PortraitDisplay({ imageUrl, showControl = false, name = 'Graduate' }: PortraitDisplayProps) {
  const [hologramEnabled, setHologramEnabled] = useState(true)
  const [imageUnavailable, setImageUnavailable] = useState(false)

  return (
    <div className={`portrait-display${hologramEnabled ? ' is-holographic' : ''}${imageUnavailable ? ' has-no-photo' : ''}`} aria-label={`Portrait of ${name}`}>
      {imageUrl && !imageUnavailable ? (
        <img src={imageUrl} alt={`Portrait of ${name}`} onError={() => setImageUnavailable(true)} />
      ) : (
        <div className="portrait-placeholder">
          {imageUnavailable && <span className="portrait-initials" aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('')}</span>}
          <span>{imageUnavailable ? 'Photo coming soon' : 'Class of 2026'}</span>
        </div>
      )}
      <div className="hologram-overlay" aria-hidden="true" />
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
    </div>
  )
}
