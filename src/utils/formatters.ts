import type { Clip, ClipKind } from '../global'

export function formatAge(ts: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - ts) / 1000))
  if (seconds < 15) return 'только что'
  if (seconds < 60) return `${seconds} с`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} мин`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ч`
  const days = Math.round(hours / 24)
  if (days === 1) return 'вчера'
  return `${days} дн`
}

export function formatDateTime(ts: number): string {
  try {
    const d = new Date(ts)
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return ''
  }
}

export function prettyBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes || 0)} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.0', '')} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

export function ink(hex: string): string {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const value = parseInt(full.slice(0, 6), 16)
  if (Number.isNaN(value)) return '#ffffff'
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return luminance > 0.6 ? '#181612' : '#ffffff'
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function parseColorFormats(hexInput: string) {
  const clean = (hexInput || '#70A4FF').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const r = parseInt(full.slice(0, 2), 16) || 0
  const g = parseInt(full.slice(2, 4), 16) || 0
  const b = parseInt(full.slice(4, 6), 16) || 0
  const hex = `#${full.slice(0, 6).toUpperCase()}`

  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60
    else if (max === gn) h = ((bn - rn) / d + 2) * 60
    else h = ((rn - gn) / d + 4) * 60
  }

  // Approximate OKLCH conversion via linear sRGB -> OKLab
  const lr = srgbToLinear(rn)
  const lg = srgbToLinear(gn)
  const lb = srgbToLinear(bn)
  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const okL = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const okA = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  const okC = Math.sqrt(okA * okA + okB * okB)
  const okH = (Math.atan2(okB, okA) * 180) / Math.PI
  const okHDeg = okH < 0 ? okH + 360 : okH

  // WCAG contrast against dark panel background (#141416)
  const bgLum = 0.2126 * srgbToLinear(20 / 255) + 0.7152 * srgbToLinear(20 / 255) + 0.0722 * srgbToLinear(22 / 255)
  const fgLum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
  const ratio = (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05)

  return {
    hex,
    rgb: `rgb(${r}, ${g}, ${b})`,
    hsl: `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
    oklch: `oklch(${okL.toFixed(2)} ${okC.toFixed(2)} ${Math.round(okHDeg)})`,
    wcag: `${ratio.toFixed(1)}:1`,
    isLight: ink(hex) === '#181612',
  }
}

export function linkParts(text: string): { host: string; path: string } {
  try {
    const url = new URL(text.trim())
    const path = url.pathname + url.search
    return { host: url.hostname.replace(/^www\./, ''), path: path === '/' ? url.hostname : path }
  } catch {
    return { host: text.slice(0, 32), path: text }
  }
}

export function extractSvgMeta(svgText: string): { w: number; h: number; safeSvg: string } {
  const raw = String(svgText || '').trim()
  const vb = raw.match(/viewBox=["'][\s\d.-]+[\s,]+[\s\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)["']/i)
  const wAttr = raw.match(/\bwidth=["']([\d.]+)/i)
  const hAttr = raw.match(/\bheight=["']([\d.]+)/i)
  const w = Math.round(Number(vb?.[1] || wAttr?.[1] || 48))
  const h = Math.round(Number(vb?.[2] || hAttr?.[1] || 48))
  const sanitized = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
  return { w, h, safeSvg: sanitized }
}

export async function svgMarkupToPngDataUrl(svgText: string): Promise<string> {
  const { w, h, safeSvg } = extractSvgMeta(svgText)
  const scale = 3
  const width = Math.max(64, Math.min(1024, w * scale))
  const height = Math.max(64, Math.min(1024, h * scale))
  const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('SVG render failed'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.drawImage(img, 0, 0, width, height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function kindLabel(kind: ClipKind): string {
  switch (kind) {
    case 'figma': return 'Figma'
    case 'code': return 'Код'
    case 'svg': return 'SVG'
    case 'image': return 'Картинки'
    case 'file': return 'Файлы'
    case 'link': return 'Ссылки'
    case 'color': return 'Цвета'
    default: return 'Текст'
  }
}

export function folderSubtitle(kind: ClipKind, clips: Clip[]): string {
  const count = clips.length
  const unit = count === 1 ? 'сниппет' : count < 5 ? 'сниппета' : 'сниппетов'
  switch (kind) {
    case 'figma': return `${count} ${unit} · CF_HTML`
    case 'code': return `${count} ${unit} · TS / JS`
    case 'svg': return `${count} иконок · Вектор`
    case 'image': return `${count} фото · PNG / Кроп`
    case 'file': return `${count} ${unit} · Диск`
    case 'link': return `${count} ${unit} · URL`
    case 'color': return `${count} ${unit} · HEX`
    default: return `${count} ${unit} · UTF-8`
  }
}

export function clipPayload(clip: Clip): string {
  if (clip.kind === 'color') return clip.color || clip.text
  if (clip.kind === 'file') return clip.filePath || clip.text
  return clip.text
}
