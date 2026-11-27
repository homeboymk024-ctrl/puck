import { useState } from 'react'
import { Check, Copy, Expand, ExternalLink, FileText, FolderOpen, Minimize2, Pipette } from 'lucide-react'
import type { Clip } from '../global'
import {
  extractSvgMeta,
  formatAge,
  formatDateTime,
  linkParts,
  parseColorFormats,
  prettyBytes,
  svgMarkupToPngDataUrl,
} from '../utils/formatters'
import { toSvgDataUrl } from './FolderView'

type Props = {
  clip: Clip
  now: number
  copiedId: string
  readerExpanded: boolean
  onToggleReader: () => void
  onCopyClip: (clip: Clip, opts?: { plain?: boolean }) => void
  onPasteClip: (clip: Clip) => void
  onCopyCustomText: (text: string, clipId: string) => void
  onOpenLightbox: (clip: Clip) => void
  onPickColor: () => void
}

export function HeroPeek({
  clip,
  now,
  copiedId,
  readerExpanded,
  onToggleReader,
  onCopyClip,
  onPasteClip,
  onCopyCustomText,
  onOpenLightbox,
  onPickColor,
}: Props) {
  const [tallImage, setTallImage] = useState(false)
  const [svgPngDone, setSvgPngDone] = useState(false)
  const isCopied = copiedId === clip.id

  if (clip.kind === 'image') {
    return (
      <div className="peek-panel">
        <div className="peek-image-stage">
          <img
            key={clip.id}
            src={clip.imageUrl}
            alt={clip.title}
            className={tallImage ? 'is-tall' : ''}
            onClick={() => onCopyClip(clip)}
            onLoad={(e) => {
              const img = e.currentTarget
              if (img.naturalWidth) setTallImage(img.naturalHeight / img.naturalWidth > 9 / 16 + 0.04)
            }}
          />
          <div className="hero-top-scrim" />
          <div className="hero-bottom-scrim" />
          <span className="hero-top-meta">
            {formatDateTime(clip.createdAt)} · {prettyBytes(clip.bytes)}
          </span>
          <button
            type="button"
            className={'hero-copy-pill' + (isCopied ? ' on' : '')}
            onClick={(e) => {
              e.stopPropagation()
              onCopyClip(clip)
            }}
          >
            {isCopied ? <Check size={15} /> : <Copy size={15} />}
            <span>{isCopied ? 'Скопировано' : 'Скопировать'}</span>
          </button>
          <div className="hero-bottom-row">
            <div className="hero-title-group">
              <span className="hero-eyebrow">{clip.source} · ИЗОБРАЖЕНИЕ</span>
              <h2 className="hero-title">{clip.title || 'Изображение'}</h2>
            </div>
            <button
              type="button"
              className="hero-expand"
              aria-label="Во весь экран"
              title="Во весь экран"
              onClick={(e) => {
                e.stopPropagation()
                onOpenLightbox(clip)
              }}
            >
              <Expand size={15} />
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'svg') {
    const { w, h, safeSvg } = extractSvgMeta(clip.text)
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div className="peek-visual-pane">
            <div className="peek-svg-glow">
              <img src={toSvgDataUrl(clip.text)} alt={clip.title} />
            </div>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">
                {clip.source} · COPY AS SVG · {w} × {h} · {prettyBytes(clip.bytes)}
              </span>
              <h2 className="hero-title">{clip.title || 'vector_snippet.svg'}</h2>
            </div>
            <pre className="peek-body-scroll is-mono">{safeSvg}</pre>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button type="button" className="action-pill primary" onClick={() => onCopyClip(clip)}>
                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                  {isCopied ? 'Скопировано' : 'Копировать код SVG'}
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={async () => {
                    const dataUrl = await svgMarkupToPngDataUrl(clip.text)
                    if (!dataUrl) return
                    if (window.island?.writeImagePng) {
                      await window.island.writeImagePng(dataUrl)
                    }
                    setSvgPngDone(true)
                    window.setTimeout(() => setSvgPngDone(false), 900)
                  }}
                >
                  {svgPngDone ? 'PNG в буфере' : 'Как PNG'}
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  draggable
                  onDragStart={(e) => {
                    if (window.island) {
                      e.preventDefault()
                      window.island.drag(clip.id)
                    } else {
                      e.dataTransfer.setData('text/plain', clip.text)
                    }
                  }}
                  onClick={() => onCopyClip(clip)}
                  title="Перетащите кнопку или карточку в Figma / Проводник"
                >
                  Drag-out .svg
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'color') {
    const fmt = parseColorFormats(clip.color || clip.text)
    const inkColor = fmt.isLight ? '#181612' : '#ffffff'
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div className="peek-visual-pane">
            <div className="peek-color-pane" style={{ background: fmt.hex, color: inkColor }}>
              <strong>{fmt.hex}</strong>
              <span>Контраст WCAG {fmt.wcag} на #141416</span>
            </div>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">{clip.source} · ОБРАЗЕЦ ЦВЕТА</span>
              <h2 className="hero-title">{fmt.hex}</h2>
            </div>
            <div className="peek-kv-list">
              <div className="peek-kv-row">
                <span>HEX</span>
                <code>{fmt.hex}</code>
              </div>
              <div className="peek-kv-row">
                <span>RGB</span>
                <code>{fmt.rgb}</code>
              </div>
              <div className="peek-kv-row">
                <span>HSL</span>
                <code>{fmt.hsl}</code>
              </div>
              <div className="peek-kv-row">
                <span>OKLCH</span>
                <code>{fmt.oklch}</code>
              </div>
            </div>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button type="button" className="action-pill primary" onClick={() => onCopyCustomText(fmt.hex, clip.id)}>
                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                  {isCopied ? 'Скопировано' : 'Копировать HEX'}
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={() => onCopyCustomText(`--color-accent: ${fmt.hex};`, clip.id)}
                >
                  CSS var
                </button>
              </div>
              <button
                type="button"
                className="hero-expand"
                aria-label="Пипетка с экрана"
                title="Взять цвет с экрана (Ctrl+Shift+I)"
                onClick={onPickColor}
              >
                <Pipette size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'code') {
    const lines = clip.text.split(/\r?\n/)
    const lang = /\b(const|export|interface|type|function|import)\b/.test(clip.text) ? 'TypeScript / JS' : 'Код'
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div className="peek-visual-pane">
            <div className="peek-code-pane">
              <div className="peek-code-lines" aria-hidden>
                {lines.slice(0, 14).map((_, idx) => (
                  <div key={idx}>{String(idx + 1).padStart(2, '0')}</div>
                ))}
              </div>
              <pre className="peek-code-src">{clip.text}</pre>
            </div>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">{clip.source} · {lang}</span>
              <h2 className="hero-title">{clip.title || 'Snippet'}</h2>
            </div>
            <div className="peek-kv-list">
              <div className="peek-kv-row">
                <span>Формат</span>
                <strong>{lang}</strong>
              </div>
              <div className="peek-kv-row">
                <span>Объём</span>
                <strong>{lines.length} строк · {clip.text.length} симв.</strong>
              </div>
              <div className="peek-kv-row">
                <span>Кодировка</span>
                <code>UTF-8 · LF</code>
              </div>
            </div>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button type="button" className="action-pill primary" onClick={() => onCopyClip(clip)}>
                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                  {isCopied ? 'Скопировано' : 'Копировать код'}
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={() => onCopyCustomText(clip.text.replace(/\s+/g, ' ').trim(), clip.id)}
                >
                  В 1 строку
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'figma') {
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div className="peek-visual-pane" style={{ background: '#0e0f12', padding: 24 }}>
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
              <div style={{ height: 14, width: '68%', borderRadius: 6, background: 'rgba(255,255,255,0.22)' }} />
              <div style={{ display: 'flex', gap: 8, flex: 1, maxHeight: 112 }}>
                <div style={{ flex: 1, borderRadius: 10, background: 'rgba(255,255,255,0.1)' }} />
                <div style={{ flex: 1, borderRadius: 10, background: 'rgba(255,255,255,0.06)' }} />
                <div style={{ flex: 1, borderRadius: 10, background: 'rgba(255,255,255,0.06)' }} />
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-subtle)' }}>
                CF_HTML · binary Kiwi (figmeta)
              </span>
            </div>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">FIGMA · СЫРОЙ БУФЕР (FIGMETA)</span>
              <h2 className="hero-title">{clip.title || 'Figma Component'}</h2>
            </div>
            <div className="peek-kv-list">
              <div className="peek-kv-row">
                <span>Формат</span>
                <code>CF_HTML + figmeta</code>
              </div>
              <div className="peek-kv-row">
                <span>Добавлено</span>
                <strong>{formatAge(clip.createdAt, now)}</strong>
              </div>
              <div className="peek-kv-row">
                <span>Размер буфера</span>
                <strong>{prettyBytes(clip.bytes)}</strong>
              </div>
            </div>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button type="button" className="action-pill primary" onClick={() => onPasteClip(clip)}>
                  {isCopied ? 'Вставлено' : 'Вставить слои (Ctrl+V)'}
                </button>
                <button type="button" className="action-pill secondary" onClick={() => onCopyClip(clip, { plain: true })}>
                  Как текст
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'link') {
    const parts = linkParts(clip.text)
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div
            className="peek-visual-pane"
            style={{
              background: 'radial-gradient(180px 90px at 14% 0%, rgba(112, 164, 255, 0.24), transparent 72%), #0b0c0f',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              justifyContent: 'flex-end',
              gap: 6,
            }}
          >
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>{parts.host}</span>
            <strong style={{ fontSize: 16, lineHeight: 1.3 }}>{clip.title || parts.host}</strong>
            <span style={{ fontSize: 11, color: 'var(--text-subtle)', wordBreak: 'break-all' }}>{clip.text}</span>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">{clip.source} · ВЕБ-ССЫЛКА</span>
              <h2 className="hero-title">{clip.title || parts.host}</h2>
            </div>
            <div className="peek-kv-list">
              <div className="peek-kv-row">
                <span>Домен</span>
                <code>{parts.host}</code>
              </div>
              <div className="peek-kv-row">
                <span>Полный путь</span>
                <code>{parts.path}</code>
              </div>
              <div className="peek-kv-row">
                <span>Формат вставки</span>
                <code>URL / Markdown [title](url)</code>
              </div>
            </div>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button type="button" className="action-pill primary" onClick={() => onCopyClip(clip)}>
                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                  {isCopied ? 'Скопировано' : 'Копировать URL'}
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={() => {
                    if (window.island?.openExternal) void window.island.openExternal(clip.text)
                    else window.open(clip.text, '_blank', 'noopener,noreferrer')
                  }}
                >
                  <ExternalLink size={13} />
                  Открыть
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={() => onCopyCustomText(`[${clip.title || parts.host}](${clip.text})`, clip.id)}
                >
                  Markdown
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (clip.kind === 'file') {
    const ext = (clip.title.split('.').pop() || 'FILE').toUpperCase()
    return (
      <div className="peek-panel">
        <div className="peek-split">
          <div className="peek-visual-pane" style={{ background: '#0b0c0f', padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <FileText size={32} style={{ color: '#ffffff', opacity: 0.9 }} />
            <span className="file-ext">{ext}</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>Drag-out напрямую из полки</span>
          </div>
          <div className="peek-detail-pane">
            <div className="hero-title-group">
              <span className="hero-eyebrow">{clip.source} · ДОКУМЕНТ {ext}</span>
              <h2 className="hero-title">{clip.title || 'Файл'}</h2>
            </div>
            <div className="peek-kv-list">
              <div className="peek-kv-row">
                <span>Формат и размер</span>
                <strong>{ext} · {prettyBytes(clip.fileSize || clip.bytes)}</strong>
              </div>
              <div className="peek-kv-row">
                <span>Путь в системе</span>
                <code>{clip.filePath || clip.text}</code>
              </div>
              <div className="peek-kv-row">
                <span>Перетаскивание</span>
                <strong>Локальный файл · Drag-out</strong>
              </div>
            </div>
            <div className="peek-cta-row">
              <div className="peek-cta-buttons">
                <button
                  type="button"
                  className="action-pill primary"
                  onClick={() => void window.island?.openClipFile?.(clip.id)}
                >
                  Открыть файл
                </button>
                <button
                  type="button"
                  className="action-pill secondary"
                  onClick={() => void window.island?.revealClipFile?.(clip.id)}
                >
                  <FolderOpen size={13} />
                  В папке
                </button>
                <button type="button" className="action-pill secondary" onClick={() => onCopyClip(clip)}>
                  {isCopied ? 'Путь скопирован' : 'Путь'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Default: readable text clip (supports full-height Expanded Reader mode)
  const words = clip.text.trim() ? clip.text.trim().split(/\s+/).length : 0
  return (
    <div className={'peek-panel' + (readerExpanded ? ' is-reader' : '')}>
      <div className="peek-split" style={{ gridTemplateColumns: '1fr' }}>
        <div className="peek-detail-pane">
          <div className="hero-title-group">
            <span className="hero-eyebrow">
              {clip.source} · ТЕКСТ · {words} слов · {clip.text.length} симв. · {formatAge(clip.createdAt, now)}
            </span>
            <h2 className="hero-title">{clip.title || 'Текстовый сниппет'}</h2>
          </div>
          <p className="peek-body-scroll">{clip.text}</p>
          <div className="peek-cta-row">
            <div className="peek-cta-buttons">
              <button type="button" className="action-pill primary" onClick={() => onCopyClip(clip)}>
                {isCopied ? <Check size={13} /> : <Copy size={13} />}
                {isCopied ? 'Скопировано' : 'Копировать текст'}
              </button>
              <button type="button" className="action-pill secondary" onClick={() => onPasteClip(clip)}>
                Вставить (Ctrl+V)
              </button>
            </div>
            <button
              type="button"
              className="hero-expand"
              aria-label={readerExpanded ? 'Свернуть ридер' : 'Во весь экран'}
              title={readerExpanded ? 'Свернуть' : 'Во весь экран'}
              onClick={onToggleReader}
            >
              {readerExpanded ? <Minimize2 size={15} /> : <Expand size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
