import type { Clip, FavGroup, IslandSettings } from '../global'

export const DEFAULT_SETTINGS: IslandSettings = {
  launchAtLogin: false,
  eyeTracking: true,
  autoPeek: true,
  ocrEnabled: true,
  figmaHtml: true,
  soundEnabled: false,
  pastePlain: false,
  historyLimit: 250,
  excludedApps: ['1password', 'keepassxc', 'bitwarden'],
}

function makeOceanWaveDataUrl(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 420
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const bg = ctx.createLinearGradient(0, 0, 720, 420)
  bg.addColorStop(0, '#0c1c26')
  bg.addColorStop(0.5, '#193b47')
  bg.addColorStop(1, '#2f575f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 720, 420)

  // Stylized dark monochrome ocean crest
  ctx.fillStyle = 'rgba(226, 240, 244, 0.14)'
  for (let i = 0; i < 16; i++) {
    ctx.beginPath()
    const y = 70 + i * 22
    ctx.moveTo(0, y)
    for (let x = 0; x <= 720; x += 24) {
      const wave = Math.sin(x * 0.015 + i * 0.65) * 14 + Math.cos(x * 0.032 - i) * 6
      ctx.lineTo(x, y + wave)
    }
    ctx.lineTo(720, 420)
    ctx.lineTo(0, 420)
    ctx.closePath()
    ctx.fill()
  }
  return canvas.toDataURL('image/jpeg', 0.88)
}

function makeBoardMockDataUrl(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 400
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const bg = ctx.createLinearGradient(0, 0, 640, 400)
  bg.addColorStop(0, '#13151d')
  bg.addColorStop(1, '#1d2230')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 640, 400)
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.fillRect(42, 48, 556, 36)
  ctx.fillStyle = 'rgba(112,164,255,0.2)'
  ctx.fillRect(42, 108, 172, 232)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(232, 108, 366, 108)
  ctx.fillRect(232, 232, 366, 108)
  return canvas.toDataURL('image/jpeg', 0.88)
}

const SVG_EYES = `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="14" cy="14" rx="4.5" ry="9" transform="rotate(-15 14 14)" fill="#FFFFFF"/><ellipse cx="30" cy="14" rx="4.5" ry="9" transform="rotate(15 30 14)" fill="#FFFFFF"/></svg>`
const SVG_WORDMARK = `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="9" y="5" width="26" height="18" rx="9" stroke="#FFFFFF" stroke-width="2"/><circle cx="18" cy="14" r="2.5" fill="#FFFFFF"/><circle cx="26" cy="14" r="2.5" fill="#FFFFFF"/></svg>`
const SVG_WAVES = `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 10C9 5 14 15 22 10C30 5 35 15 40 10" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/><path d="M4 18C9 13 14 23 22 18C30 13 35 23 40 18" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2" stroke-linecap="round"/></svg>`
const SVG_LENS = `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="12" r="6.5" stroke="#FFFFFF" stroke-width="2"/><path d="M25 17L30 22" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`

export function previewClips(): Clip[] {
  const now = Date.now()
  const oceanUrl = makeOceanWaveDataUrl()
  const boardUrl = makeBoardMockDataUrl()

  return [
    {
      id: 'img-ocean',
      kind: 'image',
      title: 'ocean_waves.png',
      text: '',
      color: '',
      imageUrl: oceanUrl,
      source: 'Проводник',
      origin: 'pc',
      device: '',
      createdAt: now - 3 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 184200,
    },
    {
      id: 'fig-text01',
      kind: 'figma',
      title: '#17 · Text 01 — Screen',
      text: '<!--(figmeta)eyJmaWxlS2V5Ijoidk80T1dnWXBid2NldERScG9ScHppemUifQ==(/figmeta)-->',
      figmaHtml: '<meta charset="utf-8"><span data-metadata="figmeta">Text 01 — Screen (24 layers · 8 UI Kit v2 instances)</span>',
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 8 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 184320,
    },
    {
      id: 'color-sand',
      kind: 'color',
      title: '#E6D37A',
      text: '#E6D37A',
      color: '#E6D37A',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 16 * 60 * 1000,
      sensitive: false,
      favorite: false,
      bytes: 7,
    },
    {
      id: 'code-spring',
      kind: 'code',
      title: 'springConfig.ts',
      text: 'export const spring = {\n  stiffness: 380,\n  damping: 30,\n  mass: 0.9,\n} as const',
      color: '',
      imageUrl: '',
      source: 'Cursor',
      origin: 'pc',
      device: '',
      createdAt: now - 24 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 84,
    },
    {
      id: 'svg-eyes',
      kind: 'svg',
      title: 'acme_eyes.svg',
      text: SVG_EYES,
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 31 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 1420,
    },
    {
      id: 'text-meeting',
      kind: 'text',
      title: 'Релиз v2.4 готов к деплою и проверке',
      text: 'Релиз v2.4 готов к деплою и проверке в Figma.\nВсе компоненты монохромной системы перенесены на токены UI Kit v2.',
      color: '',
      imageUrl: '',
      source: 'Telegram',
      origin: 'pc',
      device: '',
      createdAt: now - 41 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 182,
    },
    {
      id: 'link-figma',
      kind: 'link',
      title: 'Spec v2 — Untitled',
      text: 'https://www.figma.com/design/vO4OWgYpwcetDRpoRpzize/Untitled?node-id=73-1482',
      color: '',
      imageUrl: '',
      source: 'Chrome',
      origin: 'pc',
      device: '',
      createdAt: now - 54 * 60 * 1000,
      sensitive: false,
      favorite: false,
      bytes: 78,
    },
    {
      id: 'file-pdf',
      kind: 'file',
      title: 'presentation_v4.pdf',
      text: 'D:\\Projects\\Puck\\deck_v4.pdf',
      filePath: 'D:\\Projects\\Puck\\deck_v4.pdf',
      fileSize: 4404019,
      color: '',
      imageUrl: '',
      source: 'Проводник',
      origin: 'pc',
      device: '',
      createdAt: now - 68 * 60 * 1000,
      sensitive: false,
      favorite: false,
      bytes: 4404019,
    },
    {
      id: 'svg-wordmark',
      kind: 'svg',
      title: 'acme_wordmark.svg',
      text: SVG_WORDMARK,
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 95 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 1210,
    },
    {
      id: 'svg-waves',
      kind: 'svg',
      title: 'acme_waves.svg',
      text: SVG_WAVES,
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 110 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 920,
    },
    {
      id: 'svg-lens',
      kind: 'svg',
      title: 'search_lens.svg',
      text: SVG_LENS,
      color: '',
      imageUrl: '',
      source: 'VS Code',
      origin: 'pc',
      device: '',
      createdAt: now - 22 * 60 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 410,
    },
    {
      id: 'fig-controls',
      kind: 'figma',
      title: '#15 · Controls Row',
      text: '<!--(figmeta)controls(/figmeta)-->',
      figmaHtml: '<meta charset="utf-8"><span data-metadata="figmeta">Controls Row (14 layers · Auto Layout)</span>',
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 90 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 84200,
    },
    {
      id: 'fig-tabs',
      kind: 'figma',
      title: '#16 · Tab Chip Set',
      text: '<!--(figmeta)tabs(/figmeta)-->',
      figmaHtml: '<meta charset="utf-8"><span data-metadata="figmeta">Tab Chip Set (5 variants · 42 KB)</span>',
      color: '',
      imageUrl: '',
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 130 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 43008,
    },
    {
      id: 'img-board',
      kind: 'image',
      title: 'style_board.png',
      text: '',
      color: '',
      imageUrl: boardUrl,
      source: 'Figma',
      origin: 'pc',
      device: '',
      createdAt: now - 160 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 94200,
    },
    {
      id: 'phone-address',
      kind: 'text',
      title: 'Адрес доставки: Набережная, 12',
      text: 'Адрес доставки: Набережная, 12, подъезд 2',
      color: '',
      imageUrl: '',
      source: 'iPhone',
      origin: 'phone',
      device: 'iPhone',
      createdAt: now - 3 * 60 * 60 * 1000,
      sensitive: false,
      favorite: true,
      bytes: 42,
    },
  ]
}

export function previewGroups(): FavGroup[] {
  const now = Date.now()
  return [
    {
      id: 'grp-acme-logos',
      kind: 'svg',
      name: 'Логотипы Acme',
      clipIds: ['svg-eyes', 'svg-wordmark', 'svg-waves'],
      createdAt: now - 10 * 60 * 1000,
    },
    {
      id: 'grp-ui-icons',
      kind: 'svg',
      name: 'Иконки',
      clipIds: ['svg-lens'],
      createdAt: now - 60 * 60 * 1000,
    },
    {
      id: 'grp-figma-uikit',
      kind: 'figma',
      name: 'UI Kit',
      clipIds: ['fig-text01', 'fig-controls'],
      createdAt: now - 40 * 60 * 1000,
    },
  ]
}
