import { useEffect, useRef, useState } from 'react'

type Props = {
  png: string
  onChoose: (hex: string) => void
  onCancel: () => void
}

function rgb(r: number, g: number, b: number) {
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
}

export function ColorPick({ png, onChoose, onCancel }: Props) {
  const shotRef = useRef<HTMLCanvasElement>(null)
  const zoomRef = useRef<HTMLCanvasElement>(null)
  const [hex, setHex] = useState('#000000')
  const [ready, setReady] = useState(false)
  const [loupe, setLoupe] = useState({ left: 0, top: 0, show: false })
  const hexRef = useRef(hex)
  const readyRef = useRef(false)
  hexRef.current = hex
  readyRef.current = ready

  useEffect(() => {
    const shot = shotRef.current
    if (!shot) return
    const ctx = shot.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    let gone = false
    const image = new Image()
    image.onload = () => {
      if (gone) return
      shot.width = image.naturalWidth
      shot.height = image.naturalHeight
      ctx.drawImage(image, 0, 0)
      setReady(true)
    }
    image.onerror = () => {
      if (!gone) onCancel()
    }
    image.src = 'data:image/png;base64,' + png
    return () => { gone = true }
  }, [png, onCancel])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
      if (event.key === 'Enter' && readyRef.current) onChoose(hexRef.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel, onChoose])

  function sample(clientX: number, clientY: number) {
    const shot = shotRef.current
    const zoom = zoomRef.current
    if (!shot || !zoom || !readyRef.current) return ''
    const ctx = shot.getContext('2d', { willReadFrequently: true })
    const zctx = zoom.getContext('2d')
    if (!ctx || !zctx) return ''
    const rect = shot.getBoundingClientRect()
    const x = Math.max(0, Math.min(shot.width - 1, Math.floor((clientX - rect.left) * (shot.width / rect.width))))
    const y = Math.max(0, Math.min(shot.height - 1, Math.floor((clientY - rect.top) * (shot.height / rect.height))))
    const pixel = ctx.getImageData(x, y, 1, 1).data
    const next = rgb(pixel[0], pixel[1], pixel[2])
    hexRef.current = next
    setHex(next)
    const src = 11
    zctx.imageSmoothingEnabled = false
    zctx.clearRect(0, 0, zoom.width, zoom.height)
    zctx.drawImage(shot, x - src / 2, y - src / 2, src, src, 0, 0, zoom.width, zoom.height)
    const left = Math.min(window.innerWidth - 148, clientX + 28)
    const top = Math.max(16, clientY - 156)
    setLoupe({ left, top, show: true })
    return next
  }

  return (
    <div
      className="color-pick"
      onContextMenu={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onMouseMove={(event) => { sample(event.clientX, event.clientY) }}
      onClick={(event) => {
        if (!ready || event.button !== 0) return
        const next = sample(event.clientX, event.clientY)
        if (next) onChoose(next)
      }}
    >
      <canvas ref={shotRef} className="color-pick-shot" />
      <div
        className="color-pick-loupe"
        style={{ left: loupe.left, top: loupe.top, display: loupe.show ? 'block' : 'none' }}
      >
        <canvas ref={zoomRef} width={132} height={132} />
        <i />
      </div>
      <div
        className="color-pick-tag"
        style={{ left: loupe.left, top: loupe.top + 140, display: loupe.show ? 'inline-flex' : 'none' }}
      >
        <span className="color-pick-swatch" style={{ background: hex }} />
        {hex}
      </div>
      <div className="color-pick-hint">ЛКМ — выбрать · ПКМ или Esc — отмена</div>
    </div>
  )
}
