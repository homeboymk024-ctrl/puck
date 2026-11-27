/// <reference types="vite/client" />

export type ClipKind = 'text' | 'link' | 'color' | 'image' | 'code' | 'svg' | 'figma' | 'file'

export type Clip = {
  id: string
  kind: ClipKind
  text: string
  title: string
  color: string
  imageUrl: string
  figmaHtml?: string
  filePath?: string
  fileSize?: number
  source: string
  origin: 'pc' | 'phone'
  device: string
  createdAt: number
  sensitive: boolean
  favorite?: boolean
  bytes: number
}

export type FavGroup = {
  id: string
  kind: ClipKind
  name: string
  clipIds: string[]
  createdAt: number
}

export type IslandSettings = {
  launchAtLogin: boolean
  eyeTracking: boolean
  autoPeek: boolean
  ocrEnabled: boolean
  figmaHtml: boolean
  soundEnabled: boolean
  pastePlain: boolean
  historyLimit: 100 | 250 | 0
  excludedApps: string[]
}

export type IslandState = {
  clips: Clip[]
  groups: FavGroup[]
  settings: IslandSettings
  paused: boolean
  phones: number
  shortcut: string
}

export type PhoneInfo = {
  url: string
  qr: string
  ip: string
}

export type IslandApi = {
  getState: () => Promise<IslandState>
  subscribe: (cb: (state: IslandState) => void) => () => void
  onPulse: (cb: (id: string) => void) => () => void
  onToggle: (cb: () => void) => () => void
  onBlur: (cb: () => void) => () => void
  onDismiss: (cb: () => void) => () => void
  onFace: (cb: () => void) => () => void
  onSettle: (cb: () => void) => () => void
  onGaze: (cb: (point: { x: number; y: number }) => void) => () => void
  onPickStart: (cb: (payload: { png: string }) => void) => () => void
  onPickEnd: (cb: () => void) => () => void
  onVoiceToggle: (cb: () => void) => () => void
  onVoiceHold: (cb: (down: boolean) => void) => () => void
  onPickHotkey: (cb: () => void) => () => void
  writeText: (text: string) => Promise<{ ok: boolean }>
  writeImagePng: (dataUrl: string) => Promise<{ ok: boolean }>
  pickColor: () => Promise<string>
  addColor: (hex: string) => Promise<{ ok: boolean; color?: string }>
  choosePick: (hex: string) => void
  cancelPick: () => void
  voiceStatus: () => Promise<{ ok: boolean; engine: string }>
  voiceTranscribe: (payload: { wavBase64?: string; wav?: number[]; samples?: number[]; sampleRate?: number }) => Promise<{ ok: boolean; text: string; pasted?: boolean; error?: string }>
  copy: (id: string, opts?: { plain?: boolean }) => Promise<{ ok: boolean }>
  paste: (id: string, opts?: { plain?: boolean }) => Promise<{ ok: boolean; pasted: boolean }>
  remove: (id: string) => Promise<void>
  favorite: (id: string, value?: boolean) => Promise<{ ok: boolean; favorite?: boolean }>
  saveGroups: (groups: FavGroup[]) => Promise<{ ok: boolean }>
  updateSettings: (patch: Partial<IslandSettings>) => Promise<{ ok: boolean; settings: IslandSettings }>
  clearHistory: () => Promise<{ ok: boolean }>
  openClipFile: (id: string) => Promise<{ ok: boolean }>
  revealClipFile: (id: string) => Promise<{ ok: boolean }>
  openExternal: (url: string) => Promise<void>
  pause: (value: boolean) => Promise<void>
  phoneInfo: () => Promise<PhoneInfo>
  image: (id: string) => Promise<string>
  drag: (id: string) => void
  setIgnore: (ignore: boolean) => void
  setIslandDrag: (on: boolean) => void
  setHitRect: (rect: { x: number; y: number; width: number; height: number }) => void
  setLightbox: (on: boolean) => Promise<void>
  focusWindow: () => void
  blurWindow: () => void
  quit: () => void
}

declare global {
  interface Window {
    island?: IslandApi
  }
}
