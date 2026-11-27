import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Folder, Layers, Plus, Search, Settings, Star, X } from 'lucide-react'
import type { Clip, ClipKind, FavGroup } from '../global'
import { extractSvgMeta, folderSubtitle, kindLabel } from '../utils/formatters'

export function toSvgDataUrl(rawSvg: string): string {
  const { safeSvg } = extractSvgMeta(rawSvg)
  const normalized = safeSvg.replace(/currentColor/gi, '#FFFFFF')
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(normalized)
}

function FolderPreviewTray({ kind, clips }: { kind: ClipKind; clips: Clip[] }) {
  const lead = clips[0]
  if (kind === 'figma') {
    return (
      <div className="folder-tray is-wireframe" aria-hidden>
        <div className="fw-top">
          <span className="fw-bar-a" />
          <span className="fw-bar-b" />
        </div>
        <div className="fw-cols">
          <span className="fw-col-a" />
          <span className="fw-col-b" />
        </div>
      </div>
    )
  }
  if (kind === 'code') {
    return (
      <div className="folder-tray" aria-hidden>
        <pre className="folder-tray-code">{lead?.text || 'const spring = { stiffness: 380 }'}</pre>
      </div>
    )
  }
  if (kind === 'svg') {
    const tiles = clips.slice(0, 3)
    return (
      <div className="folder-tray" aria-hidden>
        <div className="folder-tray-svg-grid">
          {[0, 1, 2].map((i) => {
            const item = tiles[i]
            return (
              <div key={i} className="folder-tray-svg-tile">
                {item ? <img src={toSvgDataUrl(item.text)} alt="" /> : null}
              </div>
            )
          })}
        </div>
      </div>
    )
  }
  if (kind === 'image') {
    return (
      <div className="folder-tray" aria-hidden>
        {lead?.imageUrl ? <img src={lead.imageUrl} alt="" draggable={false} /> : null}
      </div>
    )
  }
  if (kind === 'color') {
    return (
      <div className="folder-tray" style={{ padding: 6, display: 'flex', gap: 4 }} aria-hidden>
        {clips.slice(0, 4).map((c) => (
          <span key={c.id} style={{ flex: 1, borderRadius: 6, background: c.color || '#70A4FF' }} />
        ))}
      </div>
    )
  }
  return (
    <div className="folder-tray" aria-hidden>
      <p className="folder-tray-text">{lead?.text || lead?.title || ''}</p>
    </div>
  )
}

type FolderStacksRowProps = {
  folders: Array<{ kind: ClipKind; clips: Clip[] }>
  onOpenFolder: (kind: ClipKind) => void
  onHoverChange?: (hoveringIndex: number | null) => void
}

export function FolderStacksRow({ folders, onOpenFolder, onHoverChange }: FolderStacksRowProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const rowRef = useRef<HTMLDivElement>(null)

  const syncRowFades = () => {
    const el = rowRef.current
    if (!el) return
    const hasOverflow = el.scrollWidth > el.clientWidth + 2
    el.classList.toggle('is-fitting', !hasOverflow)
    el.classList.toggle('fade-left', hasOverflow && el.scrollLeft > 2)
    el.classList.toggle('fade-right', hasOverflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }

  useEffect(() => {
    syncRowFades()
    const el = rowRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const obs = new ResizeObserver(syncRowFades)
    obs.observe(el)
    return () => obs.disconnect()
  }, [folders.length])

  if (folders.length === 0) {
    return (
      <div className="empty">
        <strong>Избранное пока пусто</strong>
        <span>Нажмите ★ на любой карточке — и здесь автоматически появится папка этого типа.</span>
      </div>
    )
  }

  return (
    <div
      ref={rowRef}
      className="folder-row"
      onScroll={syncRowFades}
      onWheel={(e) => {
        const el = rowRef.current
        if (!el || el.scrollWidth <= el.clientWidth + 2) return
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
        if (delta) el.scrollLeft += delta
      }}
      onMouseLeave={() => {
        setHoveredIdx(null)
        onHoverChange?.(null)
      }}
    >
      {folders.map(({ kind, clips }, index) => {
        const backCount = Math.min(3, Math.max(1, clips.length - 1))
        const pushedRight = hoveredIdx !== null && index > hoveredIdx
        return (
          <div
            key={kind}
            className={'folder-stack-wrap' + (pushedRight ? ' pushed-right' : '')}
            role="button"
            tabIndex={0}
            aria-label={`Папка ${kindLabel(kind)}, ${clips.length} элементов`}
            onMouseEnter={() => {
              setHoveredIdx(index)
              onHoverChange?.(index)
            }}
            onClick={() => onOpenFolder(kind)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpenFolder(kind)
              }
            }}
          >
            {backCount >= 3 && <span className="stack-layer l3" aria-hidden />}
            {backCount >= 2 && <span className="stack-layer l2" aria-hidden />}
            <span className="stack-layer l1" aria-hidden />

            <div className="folder-front">
              <FolderPreviewTray kind={kind} clips={clips} />
              <div className="card-caption" style={{ paddingTop: 6 }}>
                <strong>{kindLabel(kind)}</strong>
                <span>{folderSubtitle(kind, clips)}</span>
              </div>
              <div className="card-footer" style={{ marginTop: 'auto' }}>
                <span className="card-source">
                  <Folder size={12} className="source-icon" strokeWidth={1.85} aria-hidden />
                  <span className="src">Папка</span>
                </span>
                <span className="age" style={{ color: 'var(--text-secondary)' }}>{clips.length} шт</span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

type FolderControlsBarProps = {
  kind: ClipKind
  totalCount: number
  groups: FavGroup[]
  activeGroupId: string | null
  creatingGroup: boolean
  query: string
  settingsOpen: boolean
  searchRef: React.RefObject<HTMLInputElement | null>
  onBack: () => void
  onSelectGroup: (groupId: string | null) => void
  onToggleCreateGroup: () => void
  onQueryChange: (value: string) => void
  onToggleSettings: () => void
}

export function FolderControlsBar({
  kind,
  totalCount,
  groups,
  activeGroupId,
  creatingGroup,
  query,
  settingsOpen,
  searchRef,
  onBack,
  onSelectGroup,
  onToggleCreateGroup,
  onQueryChange,
  onToggleSettings,
}: FolderControlsBarProps) {
  return (
    <div className="folder-controls-bar">
      <button
        type="button"
        className="back-anchor"
        title="Назад к папкам Избранного (Esc)"
        onClick={onBack}
      >
        <ChevronLeft size={14} />
        <Star size={12} fill="currentColor" />
        <span>{kindLabel(kind)}</span>
        <em>({totalCount})</em>
        <X size={12} style={{ opacity: 0.75, marginLeft: 1 }} />
      </button>

      <span className="anchor-divider" aria-hidden />

      <div className="group-pills-row">
        <button
          type="button"
          className={'chip chip-solid' + (activeGroupId === null ? ' on' : '')}
          onClick={() => onSelectGroup(null)}
        >
          Все <em>({totalCount})</em>
        </button>

        {groups.map((grp) => (
          <button
            key={grp.id}
            type="button"
            className={'chip chip-solid' + (activeGroupId === grp.id ? ' on' : '')}
            onClick={() => onSelectGroup(grp.id)}
          >
            {grp.name} <em>({grp.clipIds.length})</em>
          </button>
        ))}

        <button
          type="button"
          className={'circle-btn' + (creatingGroup ? ' on' : '')}
          title="Объединить карточки в группу (или Ctrl+клик по картам)"
          aria-label="Создать группу"
          onClick={onToggleCreateGroup}
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="search-cluster">
        <label className="search">
          <Search size={14} />
          <input
            ref={searchRef}
            value={query}
            spellCheck={false}
            placeholder={activeGroupId ? 'Поиск в группе...' : `Поиск в ${kindLabel(kind)}...`}
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={'circle-btn' + (settingsOpen ? ' on' : '')}
          aria-label="Настройки"
          title="Настройки"
          onClick={onToggleSettings}
        >
          <Settings size={15} />
        </button>
      </div>
    </div>
  )
}

type GroupBarProps = {
  selectedCount: number
  onSave: (name: string) => void
  onCancel: () => void
}

export function GroupBar({ selectedCount, onSave, onCancel }: GroupBarProps) {
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const submit = () => {
    const clean = name.trim()
    if (!clean || selectedCount === 0) return
    onSave(clean)
    setName('')
  }

  return (
    <div className="context-bar">
      <div className="context-bar-left">
        <Layers size={14} style={{ flex: 'none', color: '#ffffff' }} />
        <span className="context-bar-title">ВЫБРАНО {selectedCount}</span>
        <input
          ref={inputRef}
          className="group-name-input"
          value={name}
          placeholder="Название группы..."
          maxLength={28}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              submit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              onCancel()
            }
          }}
        />
        <span className="context-bar-hint">Ctrl+клик — добавить или снять выбор</span>
      </div>
      <div className="context-bar-actions">
        <button
          type="button"
          className="action-pill primary"
          disabled={!name.trim() || selectedCount === 0}
          onClick={submit}
        >
          Создать группу
        </button>
        <button type="button" className="action-pill secondary" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}
