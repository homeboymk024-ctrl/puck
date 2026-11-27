import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pipette,
  Search,
  Settings,
  Smartphone,
  Star,
} from 'lucide-react'
import { ColorPick } from './ColorPick'
import { ClipCard } from './components/ClipCard'
import { FolderControlsBar, FolderStacksRow, GroupBar } from './components/FolderView'
import { HeroPeek } from './components/HeroPeek'
import { PasteStackBar } from './components/PasteStackBar'
import { SettingsPanel } from './components/SettingsPanel'
import { DEFAULT_SETTINGS, previewClips, previewGroups } from './data/previewData'
import type { Clip, ClipKind, FavGroup, IslandSettings, IslandState, PhoneInfo } from './global'
import { SPRINGS, register, settle, snap, spring, step, to as retarget, tune } from './springs'
import { clipPayload } from './utils/formatters'

const FILTERS = [
  ['all', 'Все'],
  ['text', 'Текст'],
  ['image', 'Картинки'],
  ['figma', 'Figma'],
  ['svg', 'SVG'],
  ['file', 'Файлы'],
  ['link', 'Ссылки'],
  ['color', 'Цвета'],
  ['code', 'Код'],
  ['phone', 'Телефон'],
] as const

const FOLDER_ORDER: ClipKind[] = ['figma', 'code', 'svg', 'image', 'text', 'file', 'link', 'color']

type FilterId = (typeof FILTERS)[number][0] | 'fav'
type Mode = 'tuck' | 'shelf'

const TUCK_W = 150
const TUCK_H = 44
const HEM_SHELF_H = 46
const PADDING_CHROME_H = 28 // shelf padding top 6 + bottom 22
const GAP_H = 14
const CONTROLS_H = 32
const CONTEXT_BAR_H = 38
const CARDS_H = 148
const FOLDER_ROW_H = 164
const HERO_H = 296
const READER_HERO_H = 428
const SETTINGS_H = 436
const PHONE_H = 296
const HOME_MS = 5000
const HOVER_PREVIEW_MS = 120
const REACH_X = 13
const REACH_Y = 5

function aim(x: number, y: number) {
  const dx = x - window.innerWidth / 2
  const dy = y - 24
  const spanX = Math.max(680, window.screen.width * 0.4)
  const spanY = Math.max(380, window.screen.height * 0.34)
  const curve = (value: number, span: number) => {
    const t = Math.max(-1, Math.min(1, value / span))
    const mag = Math.abs(t)
    return Math.sign(t) * (1 - Math.pow(1 - mag, 1.2))
  }
  return { x: curve(dx, spanX) * REACH_X, y: curve(dy, spanY) * REACH_Y }
}

function loadPreviewGroups(): FavGroup[] {
  try {
    const raw = localStorage.getItem('puck.preview.groups')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch { /* fallback */ }
  return previewGroups()
}

function loadPreviewSettings(): IslandSettings {
  try {
    const raw = localStorage.getItem('puck.preview.settings')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') return { ...DEFAULT_SETTINGS, ...parsed }
    }
  } catch { /* fallback */ }
  return DEFAULT_SETTINGS
}

export function App() {
  const live = !!window.island
  const reduce = useReducedMotion()

  const [clips, setClips] = useState<Clip[]>(() => (live ? [] : previewClips()))
  const [groups, setGroups] = useState<FavGroup[]>(() => (live ? [] : loadPreviewGroups()))
  const [settings, setSettings] = useState<IslandSettings>(() => (live ? DEFAULT_SETTINGS : loadPreviewSettings()))
  const [paused, setPaused] = useState(false)
  const [phones, setPhones] = useState(0)
  const [shortcut, setShortcut] = useState('Ctrl+Alt+V')
  const [ready, setReady] = useState(!live)

  const [mode, setMode] = useState<Mode>(() => {
    if (live) return 'tuck'
    return new URLSearchParams(location.search).has('shelf') ? 'shelf' : 'tuck'
  })
  const [pinned, setPinned] = useState(() => !live && new URLSearchParams(location.search).has('shelf'))
  const [filter, setFilter] = useState<FilterId>('all')
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [selected, setSelected] = useState(0)
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const [copiedId, setCopiedId] = useState('')
  const [freshId, setFreshId] = useState('')

  // Favorites subfolders + single-level group pills
  const [openFavKind, setOpenFavKind] = useState<ClipKind | null>(null)
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [groupSelectedIds, setGroupSelectedIds] = useState<string[]>([])

  // Paste stack & panels
  const [pasteMode, setPasteMode] = useState(false)
  const [pasteQueue, setPasteQueue] = useState<string[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [phone, setPhone] = useState<PhoneInfo | null>(null)
  const [readerExpanded, setReaderExpanded] = useState(false)
  const [lightbox, setLightbox] = useState<Clip | null>(null)

  // Screen pipette + voice
  const [picking, setPicking] = useState(false)
  const [pickPng, setPickPng] = useState('')
  const [voiceState, setVoiceState] = useState<'off' | 'rec' | 'busy'>('off')
  const voiceRef = useRef<{
    stream?: MediaStream
    context?: AudioContext
    processor?: ScriptProcessorNode
    chunks: Float32Array[]
  } | null>(null)

  // Notch dragging, eyes & feedback
  const [offsetX, setOffsetX] = useState(() => {
    const saved = Number(localStorage.getItem('island.offsetX'))
    return Number.isFinite(saved) ? saved : 0
  })
  const [dragging, setDragging] = useState(false)
  const [homing, setHoming] = useState(false)
  const [blinkOn, setBlinkOn] = useState(false)
  const [ack, setAck] = useState(false)
  const [flinch, setFlinch] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [viewport, setViewport] = useState(() => window.innerWidth)

  // Refs for stable event listeners & spring physics
  const slapTimer = useRef(0)
  const slapAction = useRef(0)
  const faceAt = useRef(0)
  const ackTimer = useRef(0)
  const hoverTimer = useRef(0)
  const reduceRef = useRef(reduce)
  reduceRef.current = reduce
  const modeRef = useRef(mode)
  modeRef.current = mode
  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned
  const offsetRef = useRef(offsetX)
  offsetRef.current = offsetX
  const searchRef = useRef<HTMLInputElement>(null)
  const notchRef = useRef<HTMLDivElement>(null)
  const draggedRef = useRef(false)
  const dragRef = useRef<{ x: number; origin: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const lightboxGuard = useRef(false)
  const lightboxRef = useRef(lightbox)
  lightboxRef.current = lightbox
  const homeTimer = useRef(0)
  const stripRef = useRef<HTMLDivElement>(null)
  const chipsViewportRef = useRef<HTMLDivElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const pillLeft = useRef(spring(0, SPRINGS.trail))
  const pillRight = useRef(spring(0, SPRINGS.trail))
  const pillReady = useRef(false)
  const panRef = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const eyeRefs = useRef<[HTMLElement | null, HTMLElement | null]>([null, null])
  const auraRef = useRef<HTMLSpanElement>(null)
  const gazeTarget = useRef({ x: 0, y: 0 })
  const gazeX = useRef(spring(0, SPRINGS.follow))
  const gazeY = useRef(spring(0, SPRINGS.follow))
  const auraX = useRef(spring(0, [55, 13]))
  const auraY = useRef(spring(0, [55, 13]))
  const voiceStateRef = useRef(voiceState)
  voiceStateRef.current = voiceState
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const toggleFaceRef = useRef<() => void>(() => {})
  const settleDragRef = useRef<() => void>(() => {})
  const releaseLightboxRef = useRef<() => void>(() => {})
  const stepRef = useRef<(delta: number) => void>(() => {})
  const onKeyDownRef = useRef<(e: KeyboardEvent) => void>(() => {})

  const shelfW = Math.min(960, Math.max(600, viewport - 48))

  // Persist preview state locally
  useEffect(() => {
    if (live) return
    try { localStorage.setItem('puck.preview.groups', JSON.stringify(groups)) } catch { /* */ }
  }, [groups, live])

  useEffect(() => {
    if (live) return
    try { localStorage.setItem('puck.preview.settings', JSON.stringify(settings)) } catch { /* */ }
  }, [settings, live])

  // Clock & viewport listeners
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30000)
    const onResize = () => setViewport(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  // Natural idle blinking
  useEffect(() => {
    if (reduce) return
    let timer = 0
    let closed = false
    const loop = () => {
      timer = window.setTimeout(() => {
        if (closed) return
        setBlinkOn(true)
        window.setTimeout(() => setBlinkOn(false), 140)
        loop()
      }, 4600 + Math.random() * 3200)
    }
    loop()
    return () => {
      closed = true
      window.clearTimeout(timer)
    }
  }, [reduce])

  // Eye + trailing aura spring loop: writes translate3d to outer wrappers,
  // keeping gaze completely independent from inner <i> slant, wink/blink & aura pulse!
  useEffect(() => {
    const sx = gazeX.current
    const sy = gazeY.current
    const ax = auraX.current
    const ay = auraY.current
    let dirty = true
    return register({
      frame(dt) {
        if (voiceStateRef.current !== 'off') return
        const target = settingsRef.current.eyeTracking ? gazeTarget.current : { x: 0, y: 0 }
        if (reduce) {
          const wasDirty =
            Math.abs(sx.x - target.x) > 0.01
            || Math.abs(sy.x - target.y) > 0.01
            || Math.abs(ax.x - target.x) > 0.01
            || Math.abs(ay.x - target.y) > 0.01
          snap(sx, target.x)
          snap(sy, target.y)
          snap(ax, target.x)
          snap(ay, target.y)
          dirty = wasDirty
          return
        }
        const wasMoving =
          Math.abs(sx.x - target.x) > 0.01
          || Math.abs(sy.x - target.y) > 0.01
          || Math.abs(ax.x - target.x) > 0.01
          || Math.abs(ay.x - target.y) > 0.01
          || Math.abs(sx.v) > 0.01
          || Math.abs(sy.v) > 0.01
          || Math.abs(ax.v) > 0.01
          || Math.abs(ay.v) > 0.01
        retarget(sx, target.x)
        retarget(sy, target.y)
        retarget(ax, target.x)
        retarget(ay, target.y)
        step(sx, dt)
        step(sy, dt)
        step(ax, dt)
        step(ay, dt)
        settle(sx)
        settle(sy)
        settle(ax)
        settle(ay)
        dirty = wasMoving
      },
      render() {
        if (!dirty || voiceStateRef.current !== 'off') return
        const tilt = sx.x * 0.45
        eyeRefs.current.forEach((node, index) => {
          if (!node) return
          const side = index === 0 ? 0.9 : 1.1
          node.style.transform = `translate3d(${(sx.x * side).toFixed(2)}px, ${sy.x.toFixed(2)}px, 0) rotate(${tilt.toFixed(2)}deg)`
        })
        if (auraRef.current) {
          auraRef.current.style.transform = `translate3d(${ax.x.toFixed(2)}px, ${ay.x.toFixed(2)}px, 0)`
        }
      },
    })
  }, [reduce])

  useEffect(() => {
    if (voiceState === 'off') return
    eyeRefs.current.forEach((node) => {
      if (node) node.style.transform = ''
    })
    if (auraRef.current) auraRef.current.style.transform = ''
  }, [voiceState])

  useEffect(() => {
    if (window.island) return
    const onMove = (event: MouseEvent) => {
      gazeTarget.current = aim(event.clientX, event.clientY)
    }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  const triggerWink = useCallback(() => {
    if (reduceRef.current) return
    setAck(false)
    window.requestAnimationFrame(() => {
      setAck(true)
      window.clearTimeout(ackTimer.current)
      ackTimer.current = window.setTimeout(() => setAck(false), 680)
    })
  }, [])

  const collapseToTuck = useCallback(() => {
    window.clearTimeout(hoverTimer.current)
    setPinned(false)
    setMode('tuck')
    setPhoneOpen(false)
    setSettingsOpen(false)
    setReaderExpanded(false)
    setCreatingGroup(false)
    setGroupSelectedIds([])
    releaseLightboxRef.current()
    window.island?.blurWindow()
  }, [])

  // Subscribe to Electron IPC
  useEffect(() => {
    const api = window.island
    if (!api) return
    const apply = (state: IslandState) => {
      setClips(state.clips || [])
      if (Array.isArray(state.groups)) setGroups(state.groups)
      if (state.settings) setSettings({ ...DEFAULT_SETTINGS, ...state.settings })
      setPaused(state.paused)
      setPhones(state.phones)
      if (state.shortcut) setShortcut(state.shortcut)
      setReady(true)
    }
    api.getState().then(apply)
    const unsub = api.subscribe(apply)
    const unpulse = api.onPulse((id) => {
      setFreshId(id)
      triggerWink()
    })
    const untoggle = api.onToggle(() => {
      if (pinnedRef.current) {
        setFlinch(true)
        window.setTimeout(() => collapseToTuck(), 90)
        window.setTimeout(() => setFlinch(false), 500)
        return
      }
      setFlinch(true)
      window.setTimeout(() => {
        setPinned(true)
        setMode('shelf')
        api.focusWindow()
        window.setTimeout(() => searchRef.current?.focus(), 80)
      }, 90)
      window.setTimeout(() => setFlinch(false), 500)
    })
    const unblur = api.onBlur(() => {
      if (lightboxGuard.current || !pinnedRef.current) return
      collapseToTuck()
    })
    const undismiss = api.onDismiss(() => {
      if (!pinnedRef.current) return
      collapseToTuck()
    })
    const unface = api.onFace?.(() => toggleFaceRef.current())
    const unsettle = api.onSettle?.(() => settleDragRef.current())
    const ungaze = api.onGaze((point) => {
      gazeTarget.current = aim(point.x, point.y)
    })
    const unpickStart = api.onPickStart?.((payload) => {
      setPickPng(payload?.png || '')
      setPicking(true)
    })
    const unpickEnd = api.onPickEnd?.(() => {
      setPickPng('')
      setPicking(false)
    })
    return () => {
      unsub()
      unpulse()
      untoggle()
      unblur()
      undismiss()
      unface?.()
      unsettle?.()
      ungaze()
      unpickStart?.()
      unpickEnd?.()
    }
  }, [collapseToTuck, triggerWink])

  // Data slicing for standard tabs vs Favorites auto-folders & groups
  const favoriteFolders = useMemo(() => {
    const byKind = new Map<ClipKind, Clip[]>()
    for (const clip of clips) {
      if (!clip.favorite) continue
      const list = byKind.get(clip.kind) || []
      list.push(clip)
      byKind.set(clip.kind, list)
    }
    return FOLDER_ORDER
      .filter((k) => (byKind.get(k)?.length || 0) > 0)
      .map((k) => ({ kind: k, clips: byKind.get(k)! }))
  }, [clips])

  const openFolderClips = useMemo(() => {
    if (!openFavKind) return []
    return clips.filter((c) => c.favorite && c.kind === openFavKind)
  }, [clips, openFavKind])

  const groupsForOpenFolder = useMemo(() => {
    if (!openFavKind) return []
    const validIds = new Set(openFolderClips.map((c) => c.id))
    return groups
      .filter((g) => g.kind === openFavKind)
      .map((g) => ({ ...g, clipIds: g.clipIds.filter((id) => validIds.has(id)) }))
      .filter((g) => g.clipIds.length > 0)
  }, [groups, openFavKind, openFolderClips])

  useEffect(() => {
    if (filter !== 'fav') {
      if (openFavKind) setOpenFavKind(null)
      setActiveGroupId(null)
      setCreatingGroup(false)
      setGroupSelectedIds([])
      return
    }
    if (openFavKind && openFolderClips.length === 0) {
      setOpenFavKind(null)
      setActiveGroupId(null)
      setCreatingGroup(false)
      setGroupSelectedIds([])
    } else if (activeGroupId && !groupsForOpenFolder.some((g) => g.id === activeGroupId)) {
      setActiveGroupId(null)
    }
  }, [filter, openFavKind, openFolderClips.length, activeGroupId, groupsForOpenFolder])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const matchNeedle = (clip: Clip) => !needle || `${clip.title} ${clip.text} ${clip.source}`.toLowerCase().includes(needle)

    if (filter === 'fav') {
      if (!openFavKind) return []
      let list = openFolderClips
      if (activeGroupId) {
        const grp = groupsForOpenFolder.find((g) => g.id === activeGroupId)
        if (grp) {
          const allowed = new Set(grp.clipIds)
          list = list.filter((c) => allowed.has(c.id))
        }
      }
      return list.filter(matchNeedle)
    }

    return clips.filter((clip) => {
      if (filter === 'phone' && clip.origin !== 'phone') return false
      if (filter !== 'all' && filter !== 'phone' && clip.kind !== filter) return false
      return matchNeedle(clip)
    })
  }, [clips, filter, query, openFavKind, openFolderClips, activeGroupId, groupsForOpenFolder])

  const isFolderControlsActive = filter === 'fav' && openFavKind !== null && !settingsOpen && !phoneOpen
  const isFolderRoot = filter === 'fav' && openFavKind === null && !settingsOpen && !phoneOpen

  const focusIndex = filtered.length > 0 ? Math.min(selected, filtered.length - 1) : -1
  const focusedClip = focusIndex >= 0 ? filtered[focusIndex] : null
  const focusedHidden = !!focusedClip && focusedClip.sensitive && !revealed.has(focusedClip.id)
  const showHero =
    mode === 'shelf'
    && !settingsOpen
    && !phoneOpen
    && !isFolderRoot
    && settings.autoPeek
    && !!focusedClip
    && !focusedHidden

  useEffect(() => {
    setSelected(0)
    setReaderExpanded(false)
  }, [filter, query, openFavKind, activeGroupId])

  useEffect(() => {
    if (focusedClip?.kind !== 'text' && readerExpanded) {
      setReaderExpanded(false)
    }
  }, [focusedClip?.id, focusedClip?.kind, readerExpanded])

  const showGroupBar = mode === 'shelf' && isFolderControlsActive && creatingGroup
  const showPasteBar = mode === 'shelf' && !showGroupBar && pasteMode && !settingsOpen && !phoneOpen && !isFolderRoot

  const width = mode === 'shelf' ? shelfW : TUCK_W
  const height = (() => {
    if (mode !== 'shelf') return TUCK_H
    let h = HEM_SHELF_H + PADDING_CHROME_H + CONTROLS_H
    if (settingsOpen) return h + GAP_H + SETTINGS_H
    if (phoneOpen) return h + GAP_H + PHONE_H
    if (isFolderRoot) return h + GAP_H + FOLDER_ROW_H
    if (showGroupBar || showPasteBar) h += GAP_H + CONTEXT_BAR_H
    h += GAP_H + CARDS_H
    if (showHero) h += GAP_H + (readerExpanded ? READER_HERO_H : HERO_H)
    return h
  })()

  // Sync hit-test rect cleanly on resize & layout transitions (no redundant idle rAF loop)
  const pushHitRect = useCallback(() => {
    const node = notchRef.current
    if (!node || !window.island?.setHitRect) return
    const rect = node.getBoundingClientRect()
    window.island.setHitRect({ x: rect.left, y: rect.top, width: rect.width, height: rect.height })
  }, [])

  useEffect(() => {
    const node = notchRef.current
    if (!node || !window.island?.setHitRect) return
    const observer = new ResizeObserver(pushHitRect)
    observer.observe(node)
    pushHitRect()
    return () => observer.disconnect()
  }, [pushHitRect, mode, offsetX, width, height, settingsOpen, phoneOpen])

  const syncChipFades = useCallback(() => {
    const box = chipsRef.current
    const vp = chipsViewportRef.current
    if (!box || !vp) return
    const hasOverflow = box.scrollWidth > box.clientWidth + 2
    vp.classList.toggle('fade-left', hasOverflow && box.scrollLeft > 2)
    vp.classList.toggle('fade-right', hasOverflow && box.scrollLeft + box.clientWidth < box.scrollWidth - 2)
  }, [])

  // Active-filter dual-spring stretching white pill (queries current pillRef safely across remounts)
  useEffect(() => {
    const left = pillLeft.current
    const right = pillRight.current
    return register({
      frame(dt) {
        if (reduce || !pillRef.current) return
        step(left, dt)
        step(right, dt)
      },
      render() {
        const pill = pillRef.current
        if (!pill || !pillReady.current) return
        pill.style.transform = `translate3d(${left.x.toFixed(2)}px, 0, 0)`
        pill.style.width = `${Math.max(0, right.x - left.x).toFixed(2)}px`
      },
    })
  }, [reduce])

  useLayoutEffect(() => {
    // When controls-row unmounts or pill hides (fav / settings / phone), mark pill uninitialized so it snaps cleanly on restore
    if (isFolderControlsActive) {
      pillReady.current = false
      return
    }
    const box = chipsRef.current
    if (!box) return
    if (filter === 'fav' || settingsOpen || phoneOpen) {
      pillReady.current = false
      if (filter === 'all') box.scrollLeft = 0
      syncChipFades()
      return
    }
    const left = pillLeft.current
    const right = pillRight.current
    const measure = () => {
      const chip = box.querySelector<HTMLElement>('.chip.on')
      if (!chip) return
      const from = chip.offsetLeft
      const until = from + chip.offsetWidth

      // Keep active tab clearly inside viewport away from edge fade masks
      if (filter === 'all') {
        box.scrollLeft = 0
      } else {
        const padLeft = from - 18
        const padRight = until + 24
        if (padLeft < box.scrollLeft) {
          box.scrollLeft = Math.max(0, padLeft)
        } else if (padRight > box.scrollLeft + box.clientWidth) {
          box.scrollLeft = padRight - box.clientWidth
        }
      }
      syncChipFades()

      const pill = pillRef.current
      const unprimed = !pill || !pill.style.width || pill.style.width === '0px'
      if (!pillReady.current || reduce || unprimed) {
        snap(left, from)
        snap(right, until)
        pillReady.current = true
        if (pill) {
          pill.style.transform = `translate3d(${from.toFixed(2)}px, 0, 0)`
          pill.style.width = `${(until - from).toFixed(2)}px`
        }
        return
      }
      const movingRight = (from + until) / 2 >= (left.x + right.x) / 2
      tune(movingRight ? right : left, [760, 44])
      tune(movingRight ? left : right, [420, 34])
      retarget(left, from)
      retarget(right, until)
    }
    measure()
    let ro: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        syncChipFades()
        measure()
      })
      ro.observe(box)
    }
    return () => {
      ro?.disconnect()
    }
  }, [filter, isFolderControlsActive, settingsOpen, phoneOpen, mode, viewport, clips.length, reduce, syncChipFades])

  // Lightbox management
  async function openLightbox(clip: Clip) {
    setLightbox(clip)
    window.island?.focusWindow()
    window.island?.setIgnore(false)
    await window.island?.setLightbox?.(true)
  }

  async function closeLightbox() {
    lightboxGuard.current = true
    setLightbox(null)
    setPinned(true)
    setMode('shelf')
    try {
      await window.island?.setLightbox?.(false)
      window.island?.focusWindow()
    } finally {
      window.setTimeout(() => { lightboxGuard.current = false }, 600)
    }
  }

  function releaseLightbox() {
    if (!lightboxRef.current) return
    lightboxGuard.current = true
    setLightbox(null)
    void window.island?.setLightbox?.(false)
    window.setTimeout(() => { lightboxGuard.current = false }, 600)
  }
  releaseLightboxRef.current = releaseLightbox

  // Mascot interactions
  function slap(then: () => void) {
    setFlinch(true)
    window.clearTimeout(slapTimer.current)
    window.clearTimeout(slapAction.current)
    slapAction.current = window.setTimeout(then, reduce ? 0 : 80)
    slapTimer.current = window.setTimeout(() => setFlinch(false), reduce ? 0 : 480)
  }

  function toggleFace() {
    const nowTs = Date.now()
    if (nowTs - faceAt.current < 320) return
    faceAt.current = nowTs
    if (modeRef.current === 'shelf') slap(() => collapseToTuck())
    else {
      slap(() => {
        setPinned(true)
        setMode('shelf')
        window.island?.focusWindow()
      })
    }
  }
  toggleFaceRef.current = toggleFace

  // Copy & Paste helpers
  async function copyClip(clip: Clip, opts?: { plain?: boolean }) {
    if (clip.sensitive && !revealed.has(clip.id)) return
    const usePlain = opts?.plain ?? settings.pastePlain
    if (window.island) await window.island.copy(clip.id, { plain: usePlain })
    else {
      try { await navigator.clipboard.writeText(clipPayload(clip)) } catch { /* */ }
    }
    triggerWink()
    setCopiedId(clip.id)
    window.setTimeout(() => setCopiedId((cur) => (cur === clip.id ? '' : cur)), 800)
  }

  async function copyCustomText(text: string, clipId: string) {
    if (window.island) await window.island.writeText(text)
    else {
      try { await navigator.clipboard.writeText(text) } catch { /* */ }
    }
    triggerWink()
    setCopiedId(clipId)
    window.setTimeout(() => setCopiedId((cur) => (cur === clipId ? '' : cur)), 800)
  }

  async function pasteClip(clip: Clip, opts?: { plain?: boolean }) {
    if (clip.sensitive && !revealed.has(clip.id)) return
    const usePlain = opts?.plain ?? settings.pastePlain
    if (window.island) await window.island.paste(clip.id, { plain: usePlain })
    else {
      try { await navigator.clipboard.writeText(clipPayload(clip)) } catch { /* */ }
    }
    triggerWink()
    setCopiedId(clip.id)
    window.setTimeout(() => setCopiedId((cur) => (cur === clip.id ? '' : cur)), 800)
  }

  // Pipette & Voice
  async function browserDropper() {
    const Dropper = (window as Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!Dropper) return ''
    const result = await new Dropper().open()
    const match = result.sRGBHex.trim().match(/^#([0-9a-f]{6})$/i)
    return match ? '#' + match[1].toUpperCase() : ''
  }

  const finishLoupe = useCallback((hex: string) => window.island?.choosePick(hex), [])
  const cancelLoupe = useCallback(() => window.island?.cancelPick(), [])

  async function pickColor() {
    if (picking) return
    setPicking(true)
    setPhoneOpen(false)
    setSettingsOpen(false)
    setFilter('color')
    setPinned(true)
    setMode('shelf')
    try {
      const hex = window.island ? await window.island.pickColor() : await browserDropper()
      if (!hex) return
      if (window.island) await window.island.addColor(hex)
      else {
        const clip: Clip = {
          id: crypto.randomUUID(),
          kind: 'color',
          text: hex,
          title: hex,
          color: hex,
          imageUrl: '',
          source: 'Пипетка',
          origin: 'pc',
          device: '',
          createdAt: Date.now(),
          sensitive: false,
          favorite: false,
          bytes: hex.length,
        }
        setClips((cur) => [clip, ...cur.filter((item) => item.color !== hex)])
      }
      setSelected(0)
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'AbortError') return
    } finally {
      setPickPng('')
      setPicking(false)
    }
  }

  const pickColorRef = useRef(pickColor)
  pickColorRef.current = pickColor
  useEffect(() => {
    const api = window.island
    if (!api?.onPickHotkey) return
    return api.onPickHotkey(() => { void pickColorRef.current() })
  }, [])

  function downsampleVoice(input: Float32Array, fromRate: number, toRate: number) {
    if (!fromRate || fromRate === toRate) return input
    const ratio = fromRate / toRate
    const length = Math.max(1, Math.floor(input.length / ratio))
    const out = new Float32Array(length)
    for (let i = 0; i < length; i++) out[i] = input[Math.min(input.length - 1, Math.floor(i * ratio))] || 0
    return out
  }

  function encodeVoiceWav(float32: Float32Array, sampleRate: number) {
    const samples = float32.length
    const bytes = new Uint8Array(44 + samples * 2)
    const view = new DataView(bytes.buffer)
    const writeStr = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i)
    }
    writeStr(0, 'RIFF')
    view.setUint32(4, 36 + samples * 2, true)
    writeStr(8, 'WAVE')
    writeStr(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeStr(36, 'data')
    view.setUint32(40, samples * 2, true)
    let o = 44
    for (let i = 0; i < samples; i++) {
      const sample = Math.max(-1, Math.min(1, float32[i] || 0))
      view.setInt16(o, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      o += 2
    }
    return bytes
  }

  async function startVoice(opts?: { openShelf?: boolean }) {
    if (voiceState !== 'off' || picking) return
    if (window.island) {
      const status = await window.island.voiceStatus()
      if (!status.ok) return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      const context = new AudioContext()
      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(4096, 1, 1)
      const mute = context.createGain()
      mute.gain.value = 0
      const chunks: Float32Array[] = []
      processor.onaudioprocess = (event) => {
        chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)))
      }
      source.connect(processor)
      processor.connect(mute)
      mute.connect(context.destination)
      voiceRef.current = { stream, context, processor, chunks }
      setVoiceState('rec')
      if (opts?.openShelf && modeRef.current !== 'shelf') {
        setPinned(true)
        setMode('shelf')
      }
    } catch {
      setVoiceState('off')
    }
  }

  async function stopVoice() {
    const session = voiceRef.current
    voiceRef.current = null
    if (!session) { setVoiceState('off'); return }
    setVoiceState('busy')
    const inputRate = session.context?.sampleRate || 48000
    try {
      try { session.processor?.disconnect() } catch { /* */ }
      session.stream?.getTracks().forEach((t) => t.stop())
      try { await session.context?.close() } catch { /* */ }
      const total = session.chunks.reduce((sum, c) => sum + c.length, 0)
      const merged = new Float32Array(total)
      let offset = 0
      for (const chunk of session.chunks) { merged.set(chunk, offset); offset += chunk.length }
      const pcm16k = downsampleVoice(merged, inputRate, 16000)
      if (pcm16k.length < 3200 || !window.island) return
      const wav = encodeVoiceWav(pcm16k, 16000)
      let bin = ''
      const stepChunk = 0x8000
      for (let i = 0; i < wav.length; i += stepChunk) {
        bin += String.fromCharCode(...wav.subarray(i, i + stepChunk))
      }
      await window.island.voiceTranscribe({ wavBase64: btoa(bin) })
    } finally {
      setVoiceState('off')
    }
  }

  const startVoiceRef = useRef(startVoice)
  startVoiceRef.current = startVoice
  const stopVoiceRef = useRef(stopVoice)
  stopVoiceRef.current = stopVoice

  useEffect(() => {
    const api = window.island
    if (!api?.onVoiceHold) return
    return api.onVoiceHold((down) => {
      if (down) {
        if (voiceStateRef.current === 'off') void startVoiceRef.current({ openShelf: false })
      } else if (voiceStateRef.current === 'rec') {
        void stopVoiceRef.current()
      }
    })
  }, [])

  // Favorites, groups & settings actions
  async function toggleFavorite(clip: Clip) {
    const next = !clip.favorite
    if (window.island) {
      await window.island.favorite(clip.id, next)
    } else {
      setClips((cur) => cur.map((item) => (item.id === clip.id ? { ...item, favorite: next } : item)))
      if (!next) {
        setGroups((cur) =>
          cur.map((g) => ({ ...g, clipIds: g.clipIds.filter((cid) => cid !== clip.id) }))
            .filter((g) => g.clipIds.length > 0),
        )
      }
    }
  }

  async function removeClip(clip: Clip) {
    if (window.island) {
      await window.island.remove(clip.id)
    } else {
      setClips((cur) => cur.filter((item) => item.id !== clip.id))
      setGroups((cur) =>
        cur.map((g) => ({ ...g, clipIds: g.clipIds.filter((cid) => cid !== clip.id) }))
          .filter((g) => g.clipIds.length > 0),
      )
    }
    setPasteQueue((cur) => cur.filter((id) => id !== clip.id))
    setGroupSelectedIds((cur) => cur.filter((id) => id !== clip.id))
  }

  async function saveNewGroup(name: string) {
    if (!openFavKind || groupSelectedIds.length === 0) return
    const nextGroup: FavGroup = {
      id: `grp-${crypto.randomUUID().slice(0, 8)}`,
      kind: openFavKind,
      name,
      clipIds: [...groupSelectedIds],
      createdAt: Date.now(),
    }
    const next = [nextGroup, ...groups]
    setGroups(next)
    if (window.island) await window.island.saveGroups(next)
    setCreatingGroup(false)
    setGroupSelectedIds([])
    setActiveGroupId(nextGroup.id)
    setSelected(0)
  }

  function updateSettings(patch: Partial<IslandSettings>) {
    setSettings((cur) => ({ ...cur, ...patch }))
    if (window.island) void window.island.updateSettings(patch)
  }

  function togglePause(val: boolean) {
    setPaused(val)
    if (window.island) void window.island.pause(val)
  }

  function clearAllHistory() {
    if (window.island) void window.island.clearHistory()
    else {
      setClips([])
      setGroups([])
    }
    setPasteQueue([])
    setGroupSelectedIds([])
    setOpenFavKind(null)
    setActiveGroupId(null)
  }

  async function openPhoneQr() {
    setSettingsOpen(false)
    setPhoneOpen(true)
    if (window.island) {
      const info = await window.island.phoneInfo()
      setPhone(info)
    }
  }

  function toggleSettings() {
    setPhoneOpen(false)
    setSettingsOpen((cur) => !cur)
  }

  function toggleQueueClip(id: string) {
    setPasteQueue((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }

  async function pasteNextFromQueue() {
    const nextId = pasteQueue[0]
    if (!nextId) return
    const clip = clips.find((c) => c.id === nextId)
    if (!clip) {
      setPasteQueue((cur) => cur.slice(1))
      return
    }
    await pasteClip(clip)
    setPasteQueue((cur) => cur.slice(1))
  }

  // Hover card preview handler (switches Hero Peek & active outline smoothly on intent hover)
  function armCardHover(index: number) {
    if (creatingGroup || pasteMode || dragging || panRef.current?.moved) return
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      setSelected(index)
    }, HOVER_PREVIEW_MS)
  }

  function cancelCardHover() {
    window.clearTimeout(hoverTimer.current)
  }

  // Drag horizontal offset along top monitor bezel
  function clampOffset(value: number, isShelf: boolean) {
    const size = isShelf ? shelfW : TUCK_W
    const limit = Math.max(0, viewport / 2 - size / 2 - 16)
    return Math.round(Math.max(-limit, Math.min(limit, value)))
  }

  useEffect(() => {
    if (dragRef.current?.moved) return
    const next = clampOffset(offsetRef.current, mode === 'shelf')
    if (next === offsetRef.current) return
    offsetRef.current = next
    setOffsetX(next)
    try { localStorage.setItem('island.offsetX', String(next)) } catch { /* */ }
  }, [mode, viewport, shelfW])

  function scheduleHome() {
    window.clearTimeout(homeTimer.current)
    homeTimer.current = window.setTimeout(() => {
      dragRef.current = null
      setDragging(false)
      setHoming(true)
      offsetRef.current = 0
      setOffsetX(0)
      try { localStorage.setItem('island.offsetX', '0') } catch { /* */ }
      window.island?.setIslandDrag?.(false)
    }, HOME_MS)
  }

  useEffect(() => {
    if (dragging || offsetX === 0) return
    scheduleHome()
  }, [dragging, offsetX])

  useEffect(() => () => {
    window.clearTimeout(homeTimer.current)
    window.clearTimeout(hoverTimer.current)
  }, [])

  function beginDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const target = event.target
    if (!(target instanceof Element) || !target.closest('.hem')) return
    suppressClick.current = false
    dragRef.current = { x: event.clientX, origin: offsetRef.current, moved: false }
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* */ }
    window.island?.setIgnore(false)
    window.island?.setIslandDrag?.(true)
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag) return
    const dx = event.clientX - drag.x
    if (!drag.moved && Math.abs(dx) < 10) return
    if (!drag.moved) {
      drag.moved = true
      setDragging(true)
      setHoming(false)
      window.island?.setIslandDrag?.(true)
    }
    const next = clampOffset(drag.origin + dx, modeRef.current === 'shelf')
    offsetRef.current = next
    setOffsetX(next)
    scheduleHome()
  }

  function finishDrag(fromPointer: boolean) {
    const drag = dragRef.current
    dragRef.current = null
    window.island?.setIslandDrag?.(false)
    if (!drag) return
    if (!drag.moved) {
      if (offsetRef.current !== 0) scheduleHome()
      if (!fromPointer) return
      suppressClick.current = true
      toggleFace()
      return
    }
    suppressClick.current = true
    setDragging(false)
    const next = clampOffset(offsetRef.current, modeRef.current === 'shelf')
    offsetRef.current = next
    setOffsetX(next)
    try { localStorage.setItem('island.offsetX', String(next)) } catch { /* */ }
    if (next !== 0) scheduleHome()
  }
  settleDragRef.current = () => finishDrag(false)

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    finishDrag(true)
  }

  // Strip panning & card stepping
  function revealCard(index: number) {
    const strip = stripRef.current
    const card = strip?.querySelectorAll<HTMLElement>('.card')[index]
    if (!strip || !card) return
    const target = card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2
    strip.scrollTo({ left: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' })
  }

  function stepSelection(delta: number) {
    if (!filtered.length || !delta) return
    const current = Math.min(selected, filtered.length - 1)
    let next = current
    if (lightbox) {
      for (let i = current + delta; i >= 0 && i < filtered.length; i += delta) {
        const clip = filtered[i]
        if (clip.kind === 'image' && !(clip.sensitive && !revealed.has(clip.id))) {
          next = i
          break
        }
      }
      if (next === current) return
    } else {
      next = Math.max(0, Math.min(filtered.length - 1, current + delta))
      if (next === current) return
    }
    const clip = filtered[next]
    const hidden = !!clip && clip.sensitive && !revealed.has(clip.id)
    setSelected(next)
    if (lightbox && clip?.kind === 'image' && !hidden) setLightbox(clip)
    revealCard(next)
  }
  stepRef.current = stepSelection

  function beginPan(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const target = event.target
    if (target instanceof Element && target.closest('.card.file, button, a, input')) return
    const strip = stripRef.current
    if (!strip) return
    event.stopPropagation()
    panRef.current = { x: event.clientX, left: strip.scrollLeft, moved: false }
    try { strip.setPointerCapture(event.pointerId) } catch { /* */ }
  }

  function movePan(event: React.PointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    const strip = stripRef.current
    if (!pan || !strip) return
    const dx = event.clientX - pan.x
    if (!pan.moved && Math.abs(dx) < 6) return
    pan.moved = true
    draggedRef.current = true
    cancelCardHover()
    strip.scrollLeft = pan.left - dx
  }

  function endPan(event: React.PointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    panRef.current = null
    const strip = stripRef.current
    if (strip?.hasPointerCapture(event.pointerId)) strip.releasePointerCapture(event.pointerId)
    if (!pan?.moved) return
    window.setTimeout(() => { draggedRef.current = false }, 0)
  }

  // Stable global keyboard handler (prevents Enter in inputs from pasting cards!)
  onKeyDownRef.current = (event: KeyboardEvent) => {
    const typing =
      event.target instanceof HTMLInputElement
      || event.target instanceof HTMLTextAreaElement
      || (event.target instanceof HTMLElement && event.target.isContentEditable)

    if (event.key === 'Escape') {
      if (creatingGroup) {
        setCreatingGroup(false)
        setGroupSelectedIds([])
        return
      }
      if (lightbox) {
        void closeLightbox()
        return
      }
      if (readerExpanded) {
        setReaderExpanded(false)
        return
      }
      if (settingsOpen) {
        setSettingsOpen(false)
        return
      }
      if (phoneOpen) {
        setPhoneOpen(false)
        return
      }
      if (filter === 'fav' && openFavKind) {
        setOpenFavKind(null)
        setActiveGroupId(null)
        return
      }
      collapseToTuck()
      return
    }

    if (mode !== 'shelf' || typing || creatingGroup || settingsOpen || phoneOpen) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      stepRef.current(event.key === 'ArrowRight' ? 1 : -1)
    } else if (event.key === 'Enter' && focusedClip) {
      event.preventDefault()
      void pasteClip(focusedClip)
    }
  }

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDownRef.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const counts: Record<FilterId, number> = {
    all: clips.length,
    fav: clips.filter((c) => c.favorite).length,
    text: clips.filter((c) => c.kind === 'text').length,
    image: clips.filter((c) => c.kind === 'image').length,
    figma: clips.filter((c) => c.kind === 'figma').length,
    svg: clips.filter((c) => c.kind === 'svg').length,
    file: clips.filter((c) => c.kind === 'file').length,
    link: clips.filter((c) => c.kind === 'link').length,
    color: clips.filter((c) => c.kind === 'color').length,
    code: clips.filter((c) => c.kind === 'code').length,
    phone: clips.filter((c) => c.origin === 'phone').length,
  }

  const transition = reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 300, damping: 26, mass: 1 }
  const glide = reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.9 }
  const homingTransition = reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 280, damping: 22, mass: 1 }

  return (
    <div className="stage">
      {pickPng ? <ColorPick png={pickPng} onChoose={finishLoupe} onCancel={cancelLoupe} /> : null}

      <motion.div
        ref={notchRef}
        className={'notch ' + mode + (ack ? ' ack' : '') + (dragging ? ' dragging' : '')}
        data-island
        initial={false}
        animate={{
          x: offsetX,
          width,
          height,
          borderTopLeftRadius: 0,
          borderTopRightRadius: 0,
          borderBottomLeftRadius: mode === 'tuck' ? 22 : 32,
          borderBottomRightRadius: mode === 'tuck' ? 22 : 32,
        }}
        transition={dragging ? { duration: 0 } : homing ? homingTransition : transition}
        onUpdate={pushHitRect}
        onAnimationComplete={() => {
          pushHitRect()
          if (offsetRef.current === 0) setHoming(false)
        }}
        style={{ originX: 0.5, originY: 0 }}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          if (modeRef.current !== 'shelf') {
            slap(() => {
              setPinned(true)
              setMode('shelf')
              window.island?.focusWindow()
            })
          }
        }}
      >
        <span className="ear left" aria-hidden />
        <span className="ear right" aria-hidden />

        <div className="shell">
          <div className="shade" style={{ width: shelfW }}>
            <div
              className={
                'hem'
                + (voiceState === 'rec' ? ' listening' : voiceState === 'busy' ? ' thinking' : '')
                + (searchFocused || creatingGroup ? ' focus' : '')
                + (flinch ? ' flinch' : ack ? ' ack' : blinkOn && voiceState === 'off' ? ' blink' : '')
              }
              aria-hidden
              onClick={(e) => {
                e.stopPropagation()
                if (suppressClick.current) {
                  suppressClick.current = false
                  return
                }
                toggleFace()
              }}
            >
              <span className="hem-aura" ref={auraRef} aria-hidden><i /></span>
              <span className="eye" ref={(n) => { eyeRefs.current[0] = n }}><i /></span>
              <span className="eye" ref={(n) => { eyeRefs.current[1] = n }}><i /></span>
            </div>

            <motion.div
              className="shelf"
              style={{ transformOrigin: 'top center' }}
              initial={false}
              animate={mode === 'shelf' ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: -10, scale: 0.96 }}
              transition={glide}
            >
              {/* TOP BAR: strictly matching Figma UI Kit v2 Controls Row */}
              {isFolderControlsActive ? (
                <FolderControlsBar
                  kind={openFavKind}
                  totalCount={openFolderClips.length}
                  groups={groupsForOpenFolder}
                  activeGroupId={activeGroupId}
                  creatingGroup={creatingGroup}
                  query={query}
                  settingsOpen={settingsOpen}
                  searchRef={searchRef}
                  onBack={() => {
                    setOpenFavKind(null)
                    setActiveGroupId(null)
                    setCreatingGroup(false)
                    setGroupSelectedIds([])
                  }}
                  onSelectGroup={(gid) => {
                    setActiveGroupId(gid)
                    setCreatingGroup(false)
                    setGroupSelectedIds([])
                  }}
                  onToggleCreateGroup={() => {
                    if (creatingGroup) {
                      setCreatingGroup(false)
                      setGroupSelectedIds([])
                    } else {
                      setCreatingGroup(true)
                      setGroupSelectedIds(focusedClip ? [focusedClip.id] : [])
                    }
                  }}
                  onQueryChange={setQuery}
                  onToggleSettings={toggleSettings}
                />
              ) : (
                <div className="controls-row">
                  <div className="filter-cluster">
                    <button
                      type="button"
                      className={'circle-btn' + (filter === 'fav' && !settingsOpen && !phoneOpen ? ' on' : '')}
                      aria-label="Избранное"
                      title="Избранное (авто-папки по типам)"
                      onClick={() => {
                        setSettingsOpen(false)
                        setPhoneOpen(false)
                        setFilter('fav')
                        setOpenFavKind(null)
                        setActiveGroupId(null)
                        setCreatingGroup(false)
                        setGroupSelectedIds([])
                      }}
                    >
                      <Star size={14} fill={filter === 'fav' ? 'currentColor' : 'none'} />
                    </button>

                    <div className="chips-viewport" ref={chipsViewportRef}>
                      <div
                      className="chips"
                      ref={chipsRef}
                      onScroll={syncChipFades}
                      onWheel={(e) => {
                        const box = chipsRef.current
                        if (!box) return
                        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
                        if (delta) box.scrollLeft += delta
                      }}
                    >
                        <span
                          className="chips-pill"
                          ref={pillRef}
                          style={{ opacity: filter === 'fav' || settingsOpen || phoneOpen ? 0 : 1 }}
                          aria-hidden
                        />
                        {FILTERS.map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={filter === id && !settingsOpen && !phoneOpen ? 'chip on' : 'chip'}
                            onClick={() => {
                              setSettingsOpen(false)
                              setPhoneOpen(false)
                              setFilter(id)
                            }}
                          >
                            {label}
                            {counts[id] > 0 && <em>({counts[id]})</em>}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Pipette button appears ONLY inside the Цвета category */}
                    {filter === 'color' && !settingsOpen && !phoneOpen && (
                      <button
                        type="button"
                        className={'circle-btn' + (picking ? ' on' : '')}
                        aria-label="Пипетка"
                        title="Взять цвет с экрана (Ctrl+Shift+I)"
                        onClick={() => void pickColor()}
                      >
                        <Pipette size={14} />
                      </button>
                    )}

                    {/* Phone QR button appears cleanly inside the Телефон category */}
                    {filter === 'phone' && !settingsOpen && !phoneOpen && (
                      <button
                        type="button"
                        className="circle-btn"
                        aria-label="QR для телефона"
                        title="Подключить телефон по QR"
                        onClick={() => void openPhoneQr()}
                      >
                        <Smartphone size={14} />
                        {phones > 0 && <span className="live" />}
                      </button>
                    )}
                  </div>

                  {/* Clean right cluster: strictly Search + Settings matching Figma mockups */}
                  <div className="search-cluster">
                    <label className="search">
                      <Search size={14} />
                      <input
                        ref={searchRef}
                        value={query}
                        spellCheck={false}
                        placeholder="Поиск..."
                        onChange={(e) => {
                          setSettingsOpen(false)
                          setPhoneOpen(false)
                          setQuery(e.target.value)
                        }}
                        onFocus={() => {
                          setSearchFocused(true)
                          setPinned(true)
                          setMode('shelf')
                          window.island?.focusWindow()
                        }}
                        onBlur={() => setSearchFocused(false)}
                      />
                    </label>

                    <button
                      type="button"
                      className={'circle-btn' + (settingsOpen ? ' on' : '')}
                      aria-label="Настройки"
                      title="Настройки"
                      onClick={toggleSettings}
                    >
                      <Settings size={15} />
                    </button>
                  </div>
                </div>
              )}

              {/* MAIN CONTENT AREA */}
              {settingsOpen ? (
                <SettingsPanel
                  settings={settings}
                  paused={paused}
                  pasteMode={pasteMode}
                  phones={phones}
                  shortcut={shortcut}
                  clipCount={clips.length}
                  onUpdateSettings={updateSettings}
                  onTogglePause={togglePause}
                  onTogglePasteMode={() => {
                    if (filter === 'fav' && !openFavKind) setFilter('all')
                    setPasteMode((v) => !v)
                    setSettingsOpen(false)
                  }}
                  onOpenPhone={() => void openPhoneQr()}
                  onClearHistory={clearAllHistory}
                />
              ) : phoneOpen ? (
                <div className="phone">
                  {phone?.qr ? (
                    <img src={phone.qr} alt="QR для телефона" />
                  ) : (
                    <img
                      alt=""
                      src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="
                    />
                  )}
                  <div>
                    <h2>{phones > 0 ? 'Телефон подключён' : 'Подключить телефон'}</h2>
                    <p>
                      Откройте камеру, затем вставьте скопированное на странице — оно мгновенно попадёт сюда по локальной сети.
                    </p>
                    {phone && (
                      <div className="url">
                        <code>{phone.url}</code>
                        <button
                          type="button"
                          className="action-pill primary"
                          onClick={() => {
                            if (window.island) void window.island.writeText(phone.url)
                            else void navigator.clipboard.writeText(phone.url)
                            triggerWink()
                          }}
                        >
                          Копировать
                        </button>
                      </div>
                    )}
                    {!live && <p style={{ marginTop: 8 }}>QR генерируется в desktop-версии Puck (Electron).</p>}
                    <div style={{ marginTop: 12 }}>
                      <button type="button" className="action-pill secondary" onClick={() => setPhoneOpen(false)}>
                        Назад к ленте
                      </button>
                    </div>
                  </div>
                </div>
              ) : isFolderRoot ? (
                <FolderStacksRow
                  folders={favoriteFolders}
                  onOpenFolder={(kind) => {
                    setOpenFavKind(kind)
                    setActiveGroupId(null)
                    setQuery('')
                    setSelected(0)
                  }}
                />
              ) : (
                <>
                  {showGroupBar && (
                    <GroupBar
                      selectedCount={groupSelectedIds.length}
                      onSave={(name) => void saveNewGroup(name)}
                      onCancel={() => {
                        setCreatingGroup(false)
                        setGroupSelectedIds([])
                      }}
                    />
                  )}

                  {showPasteBar && (
                    <PasteStackBar
                      count={pasteQueue.length}
                      onPasteNext={() => void pasteNextFromQueue()}
                      onClear={() => {
                        if (pasteQueue.length > 0) setPasteQueue([])
                        else setPasteMode(false)
                      }}
                    />
                  )}

                  <div className="strip">
                    {filtered.length > 5 && (
                      <button
                        type="button"
                        className="pager prev"
                        aria-label="Предыдущий"
                        disabled={focusIndex <= 0}
                        onClick={() => stepSelection(-1)}
                      >
                        <ChevronLeft size={16} />
                      </button>
                    )}

                    <div
                      className="row"
                      ref={stripRef}
                      onMouseLeave={cancelCardHover}
                      onPointerDown={beginPan}
                      onPointerMove={movePan}
                      onPointerUp={endPan}
                      onPointerCancel={endPan}
                      onWheel={(e) => {
                        const strip = stripRef.current
                        if (!strip) return
                        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
                        if (!delta) return
                        e.preventDefault()
                        strip.scrollLeft += delta
                      }}
                    >
                      {filtered.length === 0 ? (
                        <div className="empty">
                          <strong>{ready ? (query ? 'Ничего не нашлось' : 'Пока пусто') : 'Puck'}</strong>
                          <span>
                            {query
                              ? `По запросу «${query}» в этой категории клипов нет.`
                              : filter === 'color'
                                ? 'Нажмите Пипетку или Ctrl+Shift+I, чтобы захватить любой цвет с экрана.'
                                : filter === 'phone'
                                  ? 'Нажмите иконку телефона, чтобы отсканировать QR-код и пересылать фрагменты с iPhone/Android.'
                                  : 'Скопируйте текст, ссылку, код, SVG, цвет или картинку — они появятся здесь.'}
                          </span>
                          {!query && filter === 'phone' && (
                            <button type="button" className="action-pill secondary" style={{ marginTop: 4 }} onClick={() => void openPhoneQr()}>
                              <Smartphone size={13} />
                              Открыть QR-код
                            </button>
                          )}
                        </div>
                      ) : (
                        filtered.map((clip, index) => {
                          const secret = clip.sensitive && !revealed.has(clip.id)
                          const isChecked = creatingGroup && groupSelectedIds.includes(clip.id)
                          const isDimmed = creatingGroup && groupSelectedIds.length > 0 && !isChecked
                          const queuePos = pasteMode ? pasteQueue.indexOf(clip.id) + 1 : 0

                          return (
                            <div
                              key={clip.id}
                              onPointerEnter={() => armCardHover(index)}
                              style={{ flex: 'none' }}
                            >
                              <ClipCard
                                clip={clip}
                                active={!creatingGroup && index === focusIndex}
                                checked={isChecked}
                                queueNum={queuePos}
                                dimmed={isDimmed}
                                fresh={clip.id === freshId}
                                secret={secret}
                                now={now}
                                onReveal={(id) => setRevealed((cur) => new Set(cur).add(id))}
                                onSelect={(e) => {
                                  if (draggedRef.current) {
                                    draggedRef.current = false
                                    return
                                  }
                                  cancelCardHover()
                                  // Inside an opened Favorites folder: Ctrl+Click creates/toggles Group selection
                                  if ((e.ctrlKey || e.metaKey || creatingGroup) && filter === 'fav' && openFavKind) {
                                    if (!creatingGroup) setCreatingGroup(true)
                                    setGroupSelectedIds((cur) =>
                                      cur.includes(clip.id) ? cur.filter((x) => x !== clip.id) : [...cur, clip.id],
                                    )
                                    setSelected(index)
                                    return
                                  }
                                  // Outside Favorites folders: Ctrl+Click or active Paste Stack adds to queue
                                  if (e.ctrlKey || e.metaKey || pasteMode) {
                                    if (!pasteMode) setPasteMode(true)
                                    toggleQueueClip(clip.id)
                                    setSelected(index)
                                    return
                                  }
                                  setSelected(index)
                                  void copyClip(clip)
                                }}
                                onDoubleClick={() => {
                                  if (creatingGroup || pasteMode) return
                                  void pasteClip(clip)
                                }}
                                onToggleFav={() => void toggleFavorite(clip)}
                                onRemove={() => void removeClip(clip)}
                                onDragStart={(e) => {
                                  if (secret) { e.preventDefault(); return }
                                  draggedRef.current = true
                                  cancelCardHover()
                                  if ((clip.kind === 'image' || clip.kind === 'svg' || clip.kind === 'file') && window.island) {
                                    e.preventDefault()
                                    window.island.drag(clip.id)
                                    return
                                  }
                                  e.dataTransfer.setData('text/plain', clipPayload(clip))
                                  e.dataTransfer.effectAllowed = 'copy'
                                }}
                              />
                            </div>
                          )
                        })
                      )}
                    </div>

                    {filtered.length > 5 && (
                      <button
                        type="button"
                        className="pager next"
                        aria-label="Следующий"
                        disabled={focusIndex < 0 || focusIndex >= filtered.length - 1}
                        onClick={() => stepSelection(1)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    )}
                  </div>

                  {showHero && focusedClip && (
                    <HeroPeek
                      clip={focusedClip}
                      now={now}
                      copiedId={copiedId}
                      readerExpanded={readerExpanded}
                      onToggleReader={() => setReaderExpanded((v) => !v)}
                      onCopyClip={(c, opts) => void copyClip(c, opts)}
                      onPasteClip={(c) => void pasteClip(c)}
                      onCopyCustomText={(txt, id) => void copyCustomText(txt, id)}
                      onOpenLightbox={(c) => void openLightbox(c)}
                      onPickColor={() => void pickColor()}
                    />
                  )}
                </>
              )}
            </motion.div>
          </div>
        </div>
      </motion.div>

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal onClick={() => void closeLightbox()}>
          <button
            type="button"
            className="lightbox-close"
            aria-label="Закрыть"
            onClick={(e) => {
              e.stopPropagation()
              void closeLightbox()
            }}
          >
            ×
          </button>
          <div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-nav prev"
              aria-label="Предыдущая картинка"
              onClick={() => stepSelection(-1)}
            >
              <ChevronLeft size={22} />
            </button>
            <img
              key={lightbox.id}
              src={lightbox.imageUrl}
              alt={lightbox.title || 'Картинка'}
              onClick={() => void copyClip(lightbox)}
            />
            <div className="lightbox-copy-zone" onClick={() => void copyClip(lightbox)}>
              <button
                type="button"
                className={'lightbox-copy' + (copiedId === lightbox.id ? ' on' : '')}
                onClick={(e) => {
                  e.stopPropagation()
                  void copyClip(lightbox)
                }}
              >
                {copiedId === lightbox.id ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedId === lightbox.id ? 'Скопировано' : 'Скопировать'}</span>
              </button>
            </div>
            <button
              type="button"
              className="lightbox-nav next"
              aria-label="Следующая картинка"
              onClick={() => stepSelection(1)}
            >
              <ChevronRight size={22} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
