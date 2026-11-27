import { useState } from 'react'
import { Check, FileText, Star, Trash2 } from 'lucide-react'
import type { Clip } from '../global'
import { extractSvgMeta, formatAge, ink, linkParts, prettyBytes } from '../utils/formatters'
import { toSvgDataUrl } from './FolderView'
import { SourceIcon } from './SourceIcon'

function CardImage({ clip }: { clip: Clip }) {
  const [src, setSrc] = useState(clip.imageUrl)
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => {
        window.island?.image(clip.id).then((next) => {
          if (next) setSrc(next)
        })
      }}
    />
  )
}

type Props = {
  clip: Clip
  active: boolean
  checked: boolean
  queueNum: number
  dimmed: boolean
  fresh: boolean
  secret: boolean
  now: number
  onReveal: (id: string) => void
  onSelect: (e: React.MouseEvent) => void
  onDoubleClick: () => void
  onToggleFav: () => void
  onRemove: () => void
  onDragStart: (e: React.DragEvent) => void
}

export function ClipCard({
  clip,
  active,
  checked,
  queueNum,
  dimmed,
  fresh,
  secret,
  now,
  onReveal,
  onSelect,
  onDoubleClick,
  onToggleFav,
  onRemove,
  onDragStart,
}: Props) {
  const isImage = clip.kind === 'image' && !secret
  const isLightSwatch = clip.kind === 'color' && !secret && ink(clip.color || clip.text) === '#181612'
  const isFileDraggable = !secret && (clip.kind === 'image' || clip.kind === 'svg' || clip.kind === 'file')

  return (
    <div
      id={'clip-' + clip.id}
      className={
        'card'
        + (isFileDraggable ? ' file' : '')
        + (isImage ? ' is-image' : '')
        + (isLightSwatch ? ' is-light-swatch' : '')
        + (active ? ' selected' : '')
        + (checked ? ' checked' : '')
        + (dimmed ? ' dimmed' : '')
        + (fresh ? ' fresh' : '')
      }
      style={clip.kind === 'color' && !secret ? { background: clip.color || clip.text } : undefined}
      draggable={isFileDraggable}
      onDragStart={onDragStart}
      onClick={onSelect}
      onDoubleClick={onDoubleClick}
    >
      <div className="card-hit">
        {checked && (
          <span className="card-badge" aria-label="Выбрано">
            <Check size={12} strokeWidth={2.8} />
          </span>
        )}
        {!checked && queueNum > 0 && (
          <span className={'card-badge' + (queueNum > 1 ? ' queued' : '')} aria-label={`В очереди #${queueNum}`}>
            {queueNum}
          </span>
        )}

        <div className="preview">
          {secret ? (
            <div className="secret">
              <span>Скрытый клип</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onReveal(clip.id)
                }}
              >
                Показать
              </button>
            </div>
          ) : clip.kind === 'image' ? (
            <>
              <CardImage clip={clip} />
              <div className="card-image-scrim" />
            </>
          ) : clip.kind === 'figma' ? (
            <div className="figma-preview">
              <div className="figma-wireframe">
                <div className="fw-top">
                  <span className="fw-bar-a" />
                  <span className="fw-bar-b" />
                </div>
                <div className="fw-cols">
                  <span className="fw-col-a" />
                  <span className="fw-col-b" />
                </div>
              </div>
              <div className="card-caption">
                <strong>{clip.title || 'Figma Component'}</strong>
                <span>Слои · {prettyBytes(clip.bytes)} · CF_HTML</span>
              </div>
            </div>
          ) : clip.kind === 'svg' ? (
            (() => {
              const { w, h } = extractSvgMeta(clip.text)
              return (
                <div className="svg-preview">
                  <div className="svg-art-box">
                    <img src={toSvgDataUrl(clip.text)} alt="" />
                  </div>
                  <div className="card-caption">
                    <strong>{clip.title || 'vector_snippet.svg'}</strong>
                    <span>Вектор · {w} × {h} · {prettyBytes(clip.bytes)}</span>
                  </div>
                </div>
              )
            })()
          ) : clip.kind === 'file' ? (
            (() => {
              const ext = (clip.title.split('.').pop() || 'FILE').toUpperCase()
              return (
                <div className="file-preview">
                  <div className="file-box">
                    <FileText size={20} style={{ color: '#fff', opacity: 0.85 }} />
                    <span className="file-ext">{ext}</span>
                  </div>
                  <div className="card-caption">
                    <strong>{clip.title || 'Файл'}</strong>
                    <span>Документ · {prettyBytes(clip.fileSize || clip.bytes)}</span>
                  </div>
                </div>
              )
            })()
          ) : clip.kind === 'color' ? (
            <div className="color-preview">
              <span className="color-hex-tag" style={{ color: ink(clip.color || clip.text) }}>
                {(clip.color || clip.text).toUpperCase()}
              </span>
            </div>
          ) : clip.kind === 'link' ? (
            (() => {
              const { host, path } = linkParts(clip.text)
              return (
                <div className="link-preview">
                  <span className="link-host">{clip.title || host}</span>
                  <span className="link-path">{path}</span>
                </div>
              )
            })()
          ) : clip.kind === 'code' ? (
            <pre className="code">{clip.text}</pre>
          ) : (
            <p className="excerpt">{clip.text}</p>
          )}
        </div>

        <div className="card-footer">
          <span className="card-source">
            <SourceIcon source={clip.source} />
            <span className="src">{clip.source}</span>
          </span>
          <span className="age">{formatAge(clip.createdAt, now)}</span>
        </div>

        <div className="actions">
          <button
            type="button"
            className={clip.favorite ? 'fav on' : 'fav'}
            aria-label={clip.favorite ? 'Убрать из избранного' : 'В избранное'}
            title={clip.favorite ? 'Убрать из избранного' : 'В избранное'}
            onClick={(e) => {
              e.stopPropagation()
              onToggleFav()
            }}
          >
            <Star size={11} fill={clip.favorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="danger"
            aria-label="Удалить"
            title="Удалить"
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </div>
  )
}
