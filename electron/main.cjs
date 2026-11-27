const { app, BrowserWindow, clipboard, ClipboardItem, desktopCapturer, ipcMain, globalShortcut, screen, Tray, Menu, nativeImage, protocol, shell } = require('electron')
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')
const http = require('http')
const zlib = require('zlib')
const { spawn, spawnSync } = require('child_process')
const readline = require('readline')
const voskVoice = require('./vosk-voice.cjs')
const { startRightCtrlWatch } = require('./rctrl-watch.cjs')

for (const stream of [process.stdout, process.stderr]) {
  if (!stream || typeof stream.on !== 'function') continue
  stream.on('error', (error) => {
    if (error && (error.code === 'EPIPE' || error.code === 'ERR_STREAM_DESTROYED')) return
    throw error
  })
}

function log(...args) {
  try {
    console.log(...args)
  } catch (error) {
    if (error && (error.code === 'EPIPE' || error.code === 'ERR_STREAM_DESTROYED')) return
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'island',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

const SELF = new Set(['electron', 'island', 'islandhelper'])
const NAMES = {
  chrome: 'Chrome',
  msedge: 'Edge',
  firefox: 'Firefox',
  opera: 'Opera',
  brave: 'Brave',
  Code: 'VS Code',
  Cursor: 'Cursor',
  notepad: 'Блокнот',
  explorer: 'Проводник',
  WINWORD: 'Word',
  EXCEL: 'Excel',
  POWERPNT: 'PowerPoint',
  Telegram: 'Telegram',
  Discord: 'Discord',
  Spotify: 'Spotify',
  Figma: 'Figma',
  Antigravity: 'Antigravity',
  Lightshot: 'Lightshot',
  ShareX: 'ShareX',
  SnippingTool: 'Ножницы',
  ScreenClippingHost: 'Снимок экрана',
  Photoshop: 'Photoshop',
  Notion: 'Notion',
  Obsidian: 'Obsidian',
  WindowsTerminal: 'Терминал',
  cmd: 'Командная строка',
  powershell: 'PowerShell',
  ApplicationFrameHost: 'Windows',
}

let win
let tray
let helper
let helperQueue = []
let helperPending = null
let clips = []
let groups = []
let settings = {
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
let paused = false
let phones = 0
let shortcut = 'Ctrl+Alt+V'
let muteUntil = 0
let ignoreText = ''
let readingClipboard = false
let clipboardQueued = false
let lastHwnd = 0
let lastExternalName = 'Windows'
let dragLock = 0
let islandDrag = false
let colorPicking = false
let suppressBlurUntil = 0
let hitRect = null
let pointerOver = null
let pickerWin = null
let pickerResolve = null
let pickerPng = null
let quitting = false
let forceCapture = false
let captureTimer = null
let pointerTimer = null
let gazeTimer = null
let captureBusy = false
let token = ''
let port = 0
let phoneUrl = ''
let qrData = ''
let qrFor = ''
let imagesDir = ''
let historyPath = ''
let groupsPath = ''
let settingsPath = ''
let pairPath = ''
let persistTimer = null
let pollTimer = null
const phonePage = fs.readFileSync(path.join(__dirname, 'phone.html'))

function pretty(name) {
  if (!name) return 'Windows'
  return NAMES[name] || name
}

function parseColor(text) {
  const value = text.trim()
  let match = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i)
  if (match) {
    let hex = match[1]
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
    if (hex.length === 8) hex = hex.slice(0, 6)
    return '#' + hex.toUpperCase()
  }
  match = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i)
  if (!match) return ''
  const hex = [match[1], match[2], match[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
    .join('')
  return '#' + hex.toUpperCase()
}

function isLink(text) {
  return /^https?:\/\/\S+$/i.test(text.trim())
}

function isSvgMarkup(text) {
  const t = String(text || '').trim()
  return /^(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>][\s\S]*<\/svg>\s*$/i.test(t)
}

function isFigmaHtml(html) {
  if (!html) return false
  return html.includes('(figmeta)') || html.includes('data-metadata=') && html.includes('figma')
}

function looksLikeCode(text) {
  const lines = text.split('\n')
  if (lines.length < 2 && text.length < 48) return false
  return /[{};]|=>|\b(function|const|let|import|class|def|SELECT|FROM)\b|<\/?[a-z][\s\S]*>/i.test(text)
}

function isSensitive(text) {
  if (/-----BEGIN [A-Z ]+PRIVATE KEY-----/.test(text)) return true
  if (/\b(api[_-]?key|secret|password|passwd|token)\b\s*[:=]/i.test(text)) return true
  if (/\b(?:sk|rk)_(live|test)_[0-9a-z]{16,}\b/i.test(text)) return true
  if (/\b(?:\d[ -]?){13,19}\b/.test(text)) return true
  return false
}

function makeTitle(kind, text, color) {
  if (kind === 'color') return color || text
  if (kind === 'link') {
    try { return new URL(text).hostname.replace(/^www\./, '') } catch { return text.slice(0, 80) }
  }
  if (kind === 'image') return 'Картинка'
  if (kind === 'svg') {
    const labelMatch = String(text || '').match(/(?:aria-label|data-name|id)=["']([^"']{2,40})["']/i)
    if (labelMatch) return `${labelMatch[1].replace(/[^\w.-]+/g, '_')}.svg`
    return 'vector_snippet.svg'
  }
  if (kind === 'figma') {
    const clean = String(text || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean)
    return (clean && clean.slice(0, 80)) || 'Figma Component'
  }
  if (kind === 'file') {
    return path.basename(String(text || '')) || 'Файл'
  }
  const line = text.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || ''
  return line.slice(0, 80)
}

function toPublic(clip) {
  return {
    id: clip.id,
    kind: clip.kind,
    text: clip.text || '',
    title: clip.title || '',
    color: clip.color || '',
    imageUrl: clip.file ? 'island://local/' + clip.id + '.jpg' : '',
    figmaHtml: clip.figmaHtml || '',
    filePath: clip.filePath || '',
    fileSize: clip.fileSize || 0,
    source: clip.source || 'Windows',
    origin: clip.origin || 'pc',
    device: clip.device || '',
    createdAt: clip.createdAt,
    sensitive: !!clip.sensitive,
    favorite: !!clip.favorite,
    bytes: clip.bytes || 0,
  }
}

function publish() {
  if (!win || win.isDestroyed()) return
  win.webContents.send('state', {
    clips: clips.map(toPublic),
    groups,
    settings,
    paused,
    phones,
    shortcut,
  })
}

function pulse(id) {
  publish()
  if (!win || win.isDestroyed()) return
  win.webContents.send('pulse', id)
}

function persistNow() {
  if (!historyPath) return
  const data = clips.map((clip) => ({
    id: clip.id,
    kind: clip.kind,
    text: clip.text || '',
    title: clip.title || '',
    color: clip.color || '',
    file: clip.file || '',
    figmaHtml: clip.figmaHtml || '',
    filePath: clip.filePath || '',
    fileSize: clip.fileSize || 0,
    source: clip.source || '',
    origin: clip.origin || 'pc',
    device: clip.device || '',
    createdAt: clip.createdAt,
    sensitive: !!clip.sensitive,
    favorite: !!clip.favorite,
    bytes: clip.bytes || 0,
    hash: clip.hash || '',
  }))
  fs.writeFileSync(historyPath, JSON.stringify(data))
  if (groupsPath) fs.writeFileSync(groupsPath, JSON.stringify(groups))
  if (settingsPath) fs.writeFileSync(settingsPath, JSON.stringify(settings))
}

function persistSoon() {
  clearTimeout(persistTimer)
  persistTimer = setTimeout(persistNow, 200)
}

function loadHistory() {
  try {
    const raw = fs.readFileSync(historyPath, 'utf8')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) clips = parsed
  } catch {
    clips = []
  }
  try {
    if (groupsPath && fs.existsSync(groupsPath)) {
      const parsed = JSON.parse(fs.readFileSync(groupsPath, 'utf8'))
      if (Array.isArray(parsed)) groups = parsed
    }
  } catch {
    groups = []
  }
  try {
    if (settingsPath && fs.existsSync(settingsPath)) {
      const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
      if (parsed && typeof parsed === 'object') settings = { ...settings, ...parsed }
    }
  } catch { /* keep defaults */ }
}

function trim() {
  const limit = Number(settings.historyLimit)
  if (!limit || limit <= 0) return
  while (clips.length > limit) {
    let idx = -1
    for (let i = clips.length - 1; i >= 0; i--) {
      if (!clips[i].favorite) {
        idx = i
        break
      }
    }
    if (idx < 0) break
    const [old] = clips.splice(idx, 1)
    if (old && old.file) fs.unlink(path.join(imagesDir, old.file), () => {})
  }
}

function pushClip(clip) {
  const idx = clips.findIndex((item) => {
    if (clip.hash && item.hash) return item.hash === clip.hash
    return item.kind === clip.kind && item.text === clip.text && item.origin === clip.origin
  })
  let id = clip.id
  if (idx === 0) {
    if (Date.now() - clips[0].createdAt < 1500) return
    clips[0].createdAt = clip.createdAt
    clips[0].source = clip.source
    id = clips[0].id
  } else if (idx > 0) {
    const [old] = clips.splice(idx, 1)
    old.createdAt = clip.createdAt
    old.source = clip.source
    clips.unshift(old)
    id = old.id
  } else {
    clips.unshift(clip)
  }
  trim()
  persistSoon()
  pulse(id)
  console.log('[island] clip', clip.kind, clip.origin)
}

function addTextClip({ text, source, origin, device, figmaHtml }) {
  const trimmed = String(text || '').replace(/\u0000/g, '').trim()
  const html = figmaHtml ? String(figmaHtml).slice(0, 220000) : ''
  if (!trimmed && !html) return
  if (isSvgMarkup(trimmed)) {
    pushClip({
      id: crypto.randomUUID(),
      kind: 'svg',
      text: trimmed.slice(0, 120000),
      title: makeTitle('svg', trimmed, ''),
      color: '',
      source,
      origin,
      device: device || '',
      createdAt: Date.now(),
      sensitive: false,
      bytes: Buffer.byteLength(trimmed),
      hash: crypto.createHash('sha1').update('svg:' + trimmed).digest('hex'),
      file: '',
    })
    return
  }
  if (settings.figmaHtml && isFigmaHtml(html)) {
    pushClip({
      id: crypto.randomUUID(),
      kind: 'figma',
      text: (trimmed || 'Figma Component').slice(0, 80000),
      figmaHtml: html,
      title: makeTitle('figma', trimmed || 'Figma Component', ''),
      color: '',
      source: 'Figma',
      origin,
      device: device || '',
      createdAt: Date.now(),
      sensitive: false,
      bytes: Buffer.byteLength(html),
      hash: crypto.createHash('sha1').update('figma:' + html).digest('hex'),
      file: '',
    })
    return
  }
  const color = parseColor(trimmed)
  const kind = color ? 'color' : isLink(trimmed) ? 'link' : looksLikeCode(trimmed) ? 'code' : 'text'
  pushClip({
    id: crypto.randomUUID(),
    kind,
    text: trimmed.slice(0, 100000),
    title: makeTitle(kind, trimmed, color),
    color,
    source,
    origin,
    device: device || '',
    createdAt: Date.now(),
    sensitive: isSensitive(trimmed),
    bytes: Buffer.byteLength(trimmed),
    hash: '',
    file: '',
  })
}

function addFileClip({ filePath, source, origin }) {
  if (!filePath) return
  let stat = null
  try { stat = fs.statSync(filePath) } catch { return }
  if (!stat || stat.isDirectory()) return
  pushClip({
    id: crypto.randomUUID(),
    kind: 'file',
    text: filePath,
    filePath,
    fileSize: stat.size || 0,
    title: path.basename(filePath),
    color: '',
    source,
    origin,
    device: '',
    createdAt: Date.now(),
    sensitive: false,
    bytes: stat.size || Buffer.byteLength(filePath),
    hash: crypto.createHash('sha1').update('file:' + filePath + ':' + stat.mtimeMs).digest('hex'),
    file: '',
  })
}

function addImageClip({ image, source, origin, device }) {
  if (!image || image.isEmpty()) return
  const size = image.getSize()
  if (size.width < 16 || size.height < 16) return
  let scaled = image
  if (size.width > 960) scaled = image.resize({ width: 960 })
  const jpeg = scaled.toJPEG(76)
  const hash = crypto.createHash('sha1').update(jpeg).digest('hex')
  const known = clips.find((item) => item.hash === hash)
  if (known) {
    pushClip({ ...known, createdAt: Date.now(), source, origin, device: device || '', hash })
    return
  }
  const id = crypto.randomUUID()
  const file = id + '.jpg'
  fs.writeFileSync(path.join(imagesDir, file), jpeg)
  pushClip({
    id,
    kind: 'image',
    text: '',
    title: 'Картинка',
    color: '',
    source,
    origin,
    device: device || '',
    createdAt: Date.now(),
    sensitive: false,
    bytes: jpeg.length,
    hash,
    file,
  })
}

function rememberMute(text) {
  muteUntil = Date.now() + 2000
  if (typeof text === 'string') ignoreText = text
}

function currentSource() {
  return pretty(lastExternalName)
}

function asText(value) {
  if (typeof value === 'string') return value
  if (Buffer.isBuffer(value)) return value.toString('utf8')
  if (value == null) return ''
  return ''
}

async function readClipboardImage() {
  const items = await clipboard.read()
  for (const item of items || []) {
    const type = (item.types || []).find((entry) => String(entry).startsWith('image/'))
    if (!type) continue
    const payload = await item.getType(type)
    if (!payload || typeof payload.arrayBuffer !== 'function') continue
    const bytes = Buffer.from(await payload.arrayBuffer())
    const image = nativeImage.createFromBuffer(bytes)
    if (!image.isEmpty()) return image
  }
  return null
}

function onClipboard() {
  if (readingClipboard) {
    clipboardQueued = true
    return
  }
  readingClipboard = true
  consumeClipboard().catch((error) => {
    console.error('[island] clipboard', error)
  }).finally(() => {
    readingClipboard = false
    if (clipboardQueued) {
      clipboardQueued = false
      onClipboard()
    }
  })
}

function armCapture() {
  forceCapture = true
  clearTimeout(captureTimer)
  captureTimer = setTimeout(() => {
    forceCapture = false
  }, 2600)
}

function accompaniesImage(text) {
  if (!text) return true
  if (/^https?:\/\/\S+$/i.test(text)) return true
  return /^[\w .()-]{1,120}\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(text)
}

function readClipboardFile() {
  try {
    if (clipboard.has('FileNameW')) {
      const buf = clipboard.readBuffer('FileNameW')
      if (buf && buf.length >= 4) {
        const raw = buf.toString('utf16le').replace(/\u0000+$/g, '').trim()
        if (raw && fs.existsSync(raw)) return raw
      }
    }
  } catch { /* ignore unsupported format */ }
  return ''
}

function isExcludedSource() {
  const src = String(lastExternalName || '').toLowerCase()
  return (settings.excludedApps || []).some((appName) => {
    const clean = String(appName || '').trim().toLowerCase()
    return clean && src.includes(clean)
  })
}

async function consumeClipboard() {
  const force = forceCapture
  if (force) {
    forceCapture = false
    clearTimeout(captureTimer)
  }
  if (!force && (paused || Date.now() < muteUntil || isExcludedSource())) return
  const copiedFile = readClipboardFile()
  if (copiedFile) {
    addFileClip({ filePath: copiedFile, source: currentSource(), origin: 'pc' })
    return
  }
  const raw = await clipboard.readText()
  const text = asText(raw).replace(/\u0000/g, '').trim()
  if (!force && text && text === ignoreText) {
    ignoreText = ''
    return
  }
  let html = ''
  try { html = asText(clipboard.readHTML()) } catch { html = '' }
  if (text && !isSvgMarkup(text) && !isFigmaHtml(html) && /^[A-Za-z]:\\[^\n<>|"?*]+\.\w{1,8}$/.test(text) && fs.existsSync(text)) {
    addFileClip({ filePath: text, source: currentSource(), origin: 'pc' })
    return
  }
  const image = await readClipboardImage()
  if (image && (!text || accompaniesImage(text))) {
    addImageClip({ image, source: currentSource(), origin: 'pc' })
    return
  }
  if (text || isFigmaHtml(html)) {
    if (text && text === ignoreText) {
      ignoreText = ''
      return
    }
    addTextClip({ text, figmaHtml: html, source: currentSource(), origin: 'pc' })
    return
  }
  if (image) addImageClip({ image, source: currentSource(), origin: 'pc' })
  if (text && text === ignoreText) ignoreText = ''
}

function clipPlain(clip) {
  if (!clip) return ''
  if (clip.kind === 'color') return clip.color || clip.text || ''
  if (clip.kind === 'image') return ''
  if (clip.kind === 'file') return clip.filePath || clip.text || ''
  return clip.text || ''
}

async function writeClip(clip, opts) {
  const text = clipPlain(clip)
  rememberMute(text)
  if (clip.kind === 'image' && clip.file) {
    const bytes = fs.readFileSync(path.join(imagesDir, clip.file))
    const blob = new Blob([bytes], { type: 'image/jpeg' })
    await clipboard.write([new ClipboardItem({ 'image/jpeg': blob })])
    return
  }
  if (clip.kind === 'figma' && clip.figmaHtml && !(opts && opts.plain)) {
    await clipboard.write({ text: text || clip.title || 'Figma', html: clip.figmaHtml })
    return
  }
  await clipboard.writeText(text)
}

function findClip(id) {
  return clips.find((clip) => clip.id === id)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pumpHelper() {
  if (helperPending || !helperQueue.length || !helper) return
  helperPending = helperQueue.shift()
  helper.stdin.write(helperPending.cmd + '\n')
}

function askHelper(cmd, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!helper) {
      resolve('')
      return
    }
    let settled = false
    const entry = {
      cmd,
      resolve: (line) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(line)
      },
    }
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      const queued = helperQueue.indexOf(entry)
      if (queued >= 0) helperQueue.splice(queued, 1)
      if (helperPending === entry) {
        helperPending = null
        pumpHelper()
      }
      resolve('')
    }, timeoutMs)
    helperQueue.push(entry)
    pumpHelper()
  })
}

function onHelperLine(line) {
  if (line.startsWith('seq\t')) {
    try {
      onClipboard()
    } catch (error) {
      console.error('[island] clipboard', error)
    }
    return
  }
  if (line.startsWith('cursor\t')) {
    syncPointer()
    pokeGaze()
    return
  }
  if (line.startsWith('btn\t')) {
    onScreenClick(line.slice(4))
    return
  }
  if (line.startsWith('pick\t')) {
    const hex = parseColor(line.slice(5))
    finishPick(hex)
    return
  }
  if (!helperPending) return
  const pending = helperPending
  helperPending = null
  pending.resolve(line)
  pumpHelper()
}

async function refreshForeground() {
  const line = await askHelper('fg')
  if (!line.startsWith('fg\t')) return
  const parts = line.split('\t')
  const hwnd = Number(parts[1] || 0)
  const name = parts.slice(2).join('\t')
  if (!hwnd || SELF.has(String(name).toLowerCase())) return
  lastHwnd = hwnd
  lastExternalName = name || lastExternalName
}

function ensureHelperExe() {
  const dir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Island')
  fs.mkdirSync(dir, { recursive: true })
  const exe = path.join(dir, 'IslandHelper.exe')
  const source = path.join(__dirname, 'IslandHelper.cs')
  const stale = !fs.existsSync(exe) || fs.statSync(source).mtimeMs > fs.statSync(exe).mtimeMs
  if (!stale) return exe
  const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'
  const compiled = spawnSync(csc, ['/nologo', '/optimize+', '/target:exe', '/out:' + exe, source], {
    windowsHide: true,
  })
  if (compiled.status !== 0) {
    console.error('[island] helper compile failed')
    console.error(String(compiled.stdout || ''))
    console.error(String(compiled.stderr || ''))
    return fs.existsSync(exe) ? exe : ''
  }
  return exe
}

function startHelper() {
  const exe = ensureHelperExe()
  if (!exe) {
    pollTimer = setInterval(onClipboard, 800)
  } else {
    helper = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    const rl = readline.createInterface({ input: helper.stdout })
    rl.on('line', onHelperLine)
    helper.stderr.on('data', (buf) => console.error('[helper]', String(buf)))
    helper.on('exit', () => {
      helper = null
      if (!pollTimer) pollTimer = setInterval(onClipboard, 800)
    })
  }
  setInterval(() => { refreshForeground().catch(() => {}) }, 1000)
  if (pointerTimer) clearInterval(pointerTimer)
  pointerTimer = setInterval(() => {
    if (quitting) return
    syncPointer()
    pokeGaze()
  }, 32)
  refreshForeground().catch(() => {})
}

function lanIP() {
  const found = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) found.push(item.address)
    }
  }
  const score = (ip) => {
    if (ip.startsWith('192.168.')) return 3
    if (ip.startsWith('10.')) return 2
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 1
    return 0
  }
  found.sort((a, b) => score(b) - score(a))
  return found[0] || '127.0.0.1'
}

function loadToken() {
  try {
    token = JSON.parse(fs.readFileSync(pairPath, 'utf8')).token
  } catch {
    token = ''
  }
  if (!token) {
    token = crypto.randomBytes(16).toString('hex')
    fs.writeFileSync(pairPath, JSON.stringify({ token }))
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('too big'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function acceptPhoneText(text, device) {
  const clean = String(device || 'Телефон').replace(/[\r\n\t]/g, ' ').trim().slice(0, 40) || 'Телефон'
  addTextClip({ text, source: clean, origin: 'phone', device: clean })
}

function acceptPhoneImage(dataUrl, device) {
  const match = String(dataUrl || '').match(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([a-z0-9+/=\s]+)$/i)
  if (!match) return false
  const clean = String(device || 'Телефон').replace(/[\r\n\t]/g, ' ').trim().slice(0, 40) || 'Телефон'
  const buffer = Buffer.from(match[1].replace(/\s/g, ''), 'base64')
  const image = nativeImage.createFromBuffer(buffer)
  if (image.isEmpty()) return false
  addImageClip({ image, source: clean, origin: 'phone', device: clean })
  return true
}

function startPhoneServer() {
  loadToken()
  const { WebSocketServer } = require('ws')
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(phonePage)
      return
    }
    if (req.method === 'GET' && url.pathname === '/manifest.json') {
      const start = '/?t=' + encodeURIComponent(url.searchParams.get('t') || '')
      res.writeHead(200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({
        name: 'Island',
        short_name: 'Island',
        display: 'standalone',
        background_color: '#0c0c0e',
        theme_color: '#0c0c0e',
        start_url: start,
      }))
      return
    }
    if (req.method === 'POST' && url.pathname === '/clip') {
      if (url.searchParams.get('t') !== token) {
        res.writeHead(401)
        res.end('no')
        return
      }
      try {
        const body = await readBody(req, 8_000_000)
        const type = String(req.headers['content-type'] || '')
        if (type.includes('application/json')) {
          const data = JSON.parse(body.toString('utf8'))
          if (data.kind === 'image') acceptPhoneImage(data.dataUrl, data.device)
          else acceptPhoneText(data.text, data.device || 'Телефон')
        } else {
          acceptPhoneText(body.toString('utf8'), 'Телефон')
        }
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('ok')
      } catch {
        res.writeHead(400)
        res.end('bad')
      }
      return
    }
    res.writeHead(404)
    res.end('no')
  })
  const wss = new WebSocketServer({ server, path: '/ws' })
  wss.on('connection', (socket, req) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (url.searchParams.get('t') !== token) {
      socket.close()
      return
    }
    phones += 1
    publish()
    socket.on('close', () => {
      phones = Math.max(0, phones - 1)
      publish()
    })
    socket.on('message', (buf) => {
      let data
      try { data = JSON.parse(buf.toString()) } catch { return }
      if (data.kind === 'image') {
        const ok = acceptPhoneImage(data.dataUrl, data.device)
        if (ok) socket.send(JSON.stringify({ ok: true, preview: 'Картинка' }))
        return
      }
      const text = String(data.text || '').trim()
      if (!text) return
      acceptPhoneText(text, data.device)
      socket.send(JSON.stringify({ ok: true, preview: text.slice(0, 180) }))
    })
  })
  const begin = (candidate) => {
    server.listen(candidate, '0.0.0.0', () => {
      port = candidate
      phoneUrl = 'http://' + lanIP() + ':' + port + '/?t=' + token
      console.log('[island] phone', phoneUrl)
    })
  }
  server.on('error', () => {
    if (!port) begin(47321 + Math.floor(Math.random() * 20))
  })
  begin(47321)
}

async function phoneInfo() {
  phoneUrl = 'http://' + lanIP() + ':' + port + '/?t=' + token
  if (qrFor !== phoneUrl) {
    const QRCode = require('qrcode')
    qrData = await QRCode.toDataURL(phoneUrl, {
      margin: 1,
      width: 280,
      color: { dark: '#111111', light: '#ffffff' },
    })
    qrFor = phoneUrl
  }
  return { url: phoneUrl, qr: qrData, ip: lanIP() }
}

let lightboxMode = false

function place() {
  if (!win || colorPicking || lightboxMode) return
  const display = screen.getPrimaryDisplay().bounds
  const width = Math.round(Math.max(640, display.width))
  const height = Math.round(Math.min(display.height, 780))
  const apply = (x, y) => {
    win.setBounds({ x, y, width, height })
  }
  apply(Math.round(display.x), Math.round(display.y))
  const got = win.getContentBounds()
  const dx = got.x - display.x
  const dy = got.y - display.y
  if (dx !== 0 || dy !== 0) apply(Math.round(display.x - dx), Math.round(display.y - dy))
  console.log('[island] place', {
    display,
    bounds: win.getBounds(),
    content: win.getContentBounds(),
  })
}

function createWindow() {
  win = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    fullscreenable: false,
    hasShadow: false,
    roundedCorners: false,
    thickFrame: false,
    focusable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.removeMenu()
  place()
  win.once('ready-to-show', () => {
    place()
    win.setIgnoreMouseEvents(true, { forward: true })
    win.showInactive()
  })
  win.webContents.session.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'microphone') callback(true)
    else callback(false)
  })
  win.on('close', (event) => {
    if (!quitting) event.preventDefault()
  })
  win.on('blur', () => {
    if (dragLock > 0 || colorPicking || lightboxMode || Date.now() < suppressBlurUntil) return
    if (win.isDestroyed()) return
    win.setFocusable(false)
    win.webContents.send('blur')
    pointerOver = null
    syncPointer()
  })
  const dev = process.env.ISLAND_DEV === '1'
  if (dev) win.loadURL('http://127.0.0.1:5173')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  win.webContents.on('did-finish-load', () => publish())
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
}

function toggleFromShortcut() {
  refreshForeground().finally(() => {
    if (!win || win.isDestroyed()) return
    win.webContents.send('toggle')
  })
}

function createTray() {
  tray = new Tray(nativeImage.createFromBuffer(pngIcon(32)))
  tray.setToolTip('Island — Ctrl+C кладёт копию в полку')
  const menu = Menu.buildFromTemplate([
    { label: 'Открыть', click: toggleFromShortcut },
    { label: 'Положить буфер в полку', click: () => { captureIntoShelf().catch((error) => console.error('[island] capture', error)) } },
    {
      label: 'Пауза',
      type: 'checkbox',
      checked: paused,
      click: (item) => {
        paused = item.checked
        publish()
      },
    },
    { type: 'separator' },
    { label: 'Выход', click: () => app.quit() },
  ])
  tray.setContextMenu(menu)
  tray.on('click', toggleFromShortcut)
}

async function captureIntoShelf() {
  if (captureBusy) return
  captureBusy = true
  try {
    armCapture()
    await consumeClipboard()
  } catch (error) {
    forceCapture = false
    console.error('[island] capture', error)
  } finally {
    captureBusy = false
  }
}

function registerShortcuts() {
  const primary = 'Control+Alt+V'
  const fallback = 'Alt+Shift+V'
  if (globalShortcut.register(primary, toggleFromShortcut)) shortcut = 'Ctrl+Alt+V'
  else if (globalShortcut.register(fallback, toggleFromShortcut)) shortcut = 'Alt+Shift+V'
  if (globalShortcut.register('Control+Shift+C', () => {
    captureIntoShelf().catch((error) => console.error('[island] capture', error))
  })) console.log('[island] shortcut Ctrl+Shift+C')
  else console.error('[island] shortcut Ctrl+Shift+C is busy')
  if (globalShortcut.register('Control+Shift+I', () => {
    if (!win || win.isDestroyed()) return
    win.webContents.send('color:pick-hotkey')
  })) console.log('[island] shortcut Ctrl+Shift+I pipette')
  else console.error('[island] shortcut Ctrl+Shift+I is busy')
  globalShortcut.register('Control+Alt+Q', () => app.quit())
  publish()
}

let stopRightCtrl = null

function registerRightCtrlVoice() {
  if (stopRightCtrl) {
    try { stopRightCtrl() } catch { /* */ }
    stopRightCtrl = null
  }
  stopRightCtrl = startRightCtrlWatch({
    onDown: () => {
      if (!win || win.isDestroyed()) return
      win.webContents.send('voice:hold', true)
    },
    onUp: () => {
      if (!win || win.isDestroyed()) return
      win.webContents.send('voice:hold', false)
    },
  })
  console.log('[island] shortcut Right Ctrl voice')
}

function dragFile(clip) {
  if (!clip) return ''
  if (clip.kind === 'image' && clip.file) {
    const source = path.join(imagesDir, clip.file)
    if (!fs.existsSync(source)) return ''
    const dir = path.join(app.getPath('temp'), 'Island')
    fs.mkdirSync(dir, { recursive: true })
    const safe = String(clip.id || 'image').replace(/[^\w-]/g, '').slice(0, 8) || 'image'
    const dest = path.join(dir, 'Island-' + safe + '.jpg')
    fs.copyFileSync(source, dest)
    return dest
  }
  if (clip.kind === 'svg' && clip.text) {
    const dir = path.join(app.getPath('temp'), 'Island')
    fs.mkdirSync(dir, { recursive: true })
    const rawName = (clip.title || 'vector').replace(/\.svg$/i, '').replace(/[^\w.-]+/g, '_')
    const dest = path.join(dir, (rawName || 'vector') + '.svg')
    fs.writeFileSync(dest, clip.text, 'utf8')
    return dest
  }
  if (clip.kind === 'file' && clip.filePath && fs.existsSync(clip.filePath)) {
    return clip.filePath
  }
  return ''
}

function dragIcon(file) {
  const image = nativeImage.createFromPath(file)
  if (image.isEmpty()) return nativeImage.createFromBuffer(pngIcon(32))
  const width = Math.min(128, Math.max(32, image.getSize().width))
  const resized = image.resize({ width })
  return resized.isEmpty() ? image : resized
}

function pokeGaze() {
  if (!win || win.isDestroyed() || colorPicking) return
  const point = screen.getCursorScreenPoint()
  const bounds = win.getBounds()
  win.webContents.send('gaze', { x: point.x - bounds.x, y: point.y - bounds.y })
}

function pointerLocal() {
  const content = win.getContentBounds()
  const point = screen.getCursorScreenPoint()
  return { x: point.x - content.x, y: point.y - content.y }
}

function covers(pad) {
  const rect = hitRect
  if (!rect || rect.width <= 1 || rect.height <= 1) return false
  const { x, y } = pointerLocal()
  const left = rect.x - pad
  const top = Math.min(rect.y, 0) - pad
  const right = rect.x + rect.width + pad
  const bottom = rect.y + rect.height + pad
  return x >= left && y >= top && x <= right && y <= bottom
}

function inFace() {
  if (!hitRect) return false
  const { x, y } = pointerLocal()
  const top = Math.min(hitRect.y, 0)
  return x >= hitRect.x - 8 && x <= hitRect.x + hitRect.width + 8 && y >= top - 8 && y <= top + 52
}

function noteIslandDrag(on) {
  islandDrag = !!on
  if (!win || win.isDestroyed()) return
  if (islandDrag) win.setIgnoreMouseEvents(false)
  else syncPointer(true)
}

function onScreenClick(kind) {
  if (!win || win.isDestroyed() || colorPicking || dragLock > 0 || lightboxMode) return
  if (kind === 'up' || kind === 'release') noteIslandDrag(false)
  if (kind === 'release') {
    win.webContents.send('settle')
    return
  }
  if (inFace()) {
    if (kind === 'up') win.webContents.send('face')
    return
  }
  if (kind !== 'down') return
  if (!hitRect || hitRect.height < 80) return
  if (covers(6)) return
  log('[island] dismiss')
  win.webContents.send('dismiss')
}

function applyPointer(over) {
  if (!win || win.isDestroyed()) return
  if (over) win.setIgnoreMouseEvents(false)
  else win.setIgnoreMouseEvents(true, { forward: true })
}

function syncPointer(force) {
  if (!win || win.isDestroyed() || colorPicking || dragLock > 0) return
  if (lightboxMode || islandDrag) {
    win.setIgnoreMouseEvents(false)
    return
  }
  const tuck = !hitRect || hitRect.height < 80
  const over = covers(pointerOver ? 48 : (tuck ? 28 : 10))
  if (!force && over === pointerOver) {
    if (over) applyPointer(true)
    return
  }
  pointerOver = over
  applyPointer(over)
}

async function captureDisplay(display) {
  const width = Math.max(1, Math.round(display.bounds.width * display.scaleFactor))
  const height = Math.max(1, Math.round(display.bounds.height * display.scaleFactor))
  for (let attempt = 0; attempt < 2; attempt++) {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height },
    })
    const source = sources.find((item) => String(item.display_id) === String(display.id)) || sources[0]
    const image = source && source.thumbnail
    if (image && !image.isEmpty()) return image
    await sleep(200)
  }
  return null
}

function finishPick(hex) {
  if (!colorPicking && !pickerResolve) return
  const resolve = pickerResolve
  pickerResolve = null
  colorPicking = false
  suppressBlurUntil = Date.now() + 800
  pickerPng = null
  if (helper && helper.stdin && helper.stdin.writable) {
    try { helper.stdin.write('pickcancel\n') } catch { /* helper gone */ }
  }
  const picker = pickerWin
  pickerWin = null
  if (picker && !picker.isDestroyed()) {
    picker.removeAllListeners('closed')
    picker.close()
  }
  if (!quitting && win && !win.isDestroyed()) {
    try { win.webContents.send('pick:end') } catch { /* gone */ }
    place()
    win.setAlwaysOnTop(true, 'pop-up-menu')
    win.setFocusable(false)
    try { win.blur() } catch { /* focus race */ }
    pointerOver = null
    syncPointer(true)
    setTimeout(() => {
      pointerOver = null
      syncPointer(true)
    }, 80)
    setTimeout(() => {
      pointerOver = null
      syncPointer(true)
    }, 400)
  }
  log('[island] pick done', hex || 'cancel')
  if (resolve) resolve(hex || '')
}

async function startPick() {
  if (colorPicking) return ''
  if (!win || win.isDestroyed()) return ''
  colorPicking = true
  suppressBlurUntil = Date.now() + 60000
  try {
    const display = screen.getDisplayMatching(win.getBounds())
    const image = await captureDisplay(display)
    if (!image) {
      console.error('[island] pick empty')
      finishPick('')
      return ''
    }
    pickerPng = image.toPNG()
    const bounds = display.bounds
    win.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    })
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setFocusable(true)
    win.setIgnoreMouseEvents(false)
    pointerOver = true
    log('[island] pick loupe', image.getSize())
    return await new Promise((resolve) => {
      pickerResolve = resolve
      win.webContents.send('pick:start', { png: pickerPng.toString('base64') })
      win.focus()
      setTimeout(() => {
        if (pickerResolve === resolve) finishPick('')
      }, 60000)
    })
  } catch (error) {
    console.error('[island] pick', error)
    finishPick('')
    return ''
  }
}

function wireIpc() {
  ipcMain.handle('state:get', () => ({
    clips: clips.map(toPublic),
    groups,
    settings,
    paused,
    phones,
    shortcut,
  }))
  ipcMain.handle('color:pick', () => startPick())
  ipcMain.handle('color:add', (_event, text) => {
    const color = parseColor(String(text || ''))
    if (!color) return { ok: false }
    addTextClip({ text: color, source: 'Пипетка', origin: 'pc' })
    return { ok: true, color }
  })
  ipcMain.handle('voice:status', () => ({
    ok: voskVoice.available(),
    engine: voskVoice.available() ? 'vosk' : 'none',
  }))
  ipcMain.handle('voice:transcribe', async (_event, payload) => {
    if (!voskVoice.available()) return { ok: false, text: '', error: 'Vosk не установлен' }
    try {
      let text = ''
      if (payload && payload.wavBase64) {
        const wav = Buffer.from(String(payload.wavBase64), 'base64')
        if (wav.length < 44 + 3200) return { ok: false, text: '', error: 'Слишком коротко' }
        text = await voskVoice.transcribeWavBuffer(wav)
      } else if (payload && payload.wav) {
        const wav = Buffer.from(payload.wav)
        if (wav.length < 44 + 3200) return { ok: false, text: '', error: 'Слишком коротко' }
        text = await voskVoice.transcribeWavBuffer(wav)
      } else {
        const samples = payload && payload.samples
        const rate = Number(payload && payload.sampleRate) || 16000
        if (!Array.isArray(samples) || samples.length < Math.floor(rate * 0.2)) {
          return { ok: false, text: '', error: 'Слишком коротко' }
        }
        text = await voskVoice.transcribeFloat32(samples, rate)
      }
      if (!text) return { ok: false, text: '', error: 'Пусто — говори чуть дольше и громче' }
      console.log('[island] voice ok', text.slice(0, 80))
      addTextClip({ text, source: 'Голос', origin: 'pc' })
      rememberMute(text)
      await clipboard.writeText(text)
      if (win && !win.isDestroyed() && win.isFocused()) {
        win.blur()
        win.setFocusable(false)
        await sleep(70)
      }
      let pasted = false
      if (helper) {
        await refreshForeground()
        pasted = (await askHelper('paste\t' + String(lastHwnd || 0), 4000)) === 'ok'
      }
      return { ok: true, text, pasted }
    } catch (error) {
      console.error('[island] voice', error)
      return { ok: false, text: '', error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.on('pick:choose', (_event, hex) => {
    finishPick(parseColor(String(hex || '')))
  })
  ipcMain.on('pick:cancel', () => finishPick(''))
  ipcMain.handle('picker:shot', () => ({
    png: pickerPng ? pickerPng.toString('base64') : '',
  }))
  ipcMain.on('picker:painted', () => {
    if (!pickerWin || pickerWin.isDestroyed()) return
    pickerWin.show()
    pickerWin.focus()
  })
  ipcMain.on('picker:choose', (_event, hex) => {
    finishPick(parseColor(String(hex || '')))
  })
  ipcMain.on('picker:cancel', () => finishPick(''))
  ipcMain.handle('clipboard:text', async (_event, text) => {
    const value = String(text || '')
    rememberMute(value)
    await clipboard.writeText(value)
    return { ok: true }
  })
  ipcMain.handle('clipboard:png', async (_event, dataUrl) => {
    const img = nativeImage.createFromDataURL(String(dataUrl || ''))
    if (img.isEmpty()) return { ok: false }
    rememberMute('')
    clipboard.writeImage(img)
    return { ok: true }
  })
  ipcMain.handle('clip:copy', async (_event, id, opts) => {
    const clip = findClip(id)
    if (!clip) return { ok: false }
    await writeClip(clip, opts)
    return { ok: true }
  })
  ipcMain.handle('clip:paste', async (_event, id, opts) => {
    const clip = findClip(id)
    if (!clip) return { ok: false, pasted: false }
    await writeClip(clip, opts)
    if (win && win.isFocused()) {
      win.blur()
      win.setFocusable(false)
      await sleep(70)
    }
    if (!helper) return { ok: true, pasted: false }
    await refreshForeground()
    const line = await askHelper('paste\t' + String(lastHwnd || 0))
    return { ok: true, pasted: line === 'ok' }
  })
  ipcMain.handle('clip:remove', (_event, id) => {
    const clip = findClip(id)
    clips = clips.filter((item) => item.id !== id)
    groups = groups
      .map((g) => ({ ...g, clipIds: (g.clipIds || []).filter((cid) => cid !== id) }))
      .filter((g) => g.clipIds.length > 0)
    if (clip && clip.file) fs.unlink(path.join(imagesDir, clip.file), () => {})
    persistSoon()
    publish()
  })
  ipcMain.handle('clip:favorite', (_event, id, value) => {
    const clip = findClip(id)
    if (!clip) return { ok: false }
    clip.favorite = value == null ? !clip.favorite : !!value
    if (!clip.favorite) {
      groups = groups
        .map((g) => ({ ...g, clipIds: (g.clipIds || []).filter((cid) => cid !== id) }))
        .filter((g) => g.clipIds.length > 0)
    }
    persistSoon()
    publish()
    return { ok: true, favorite: !!clip.favorite }
  })
  ipcMain.handle('groups:save', (_event, nextGroups) => {
    groups = Array.isArray(nextGroups) ? nextGroups : []
    persistSoon()
    publish()
    return { ok: true }
  })
  ipcMain.handle('settings:update', (_event, patch) => {
    if (patch && typeof patch === 'object') {
      settings = { ...settings, ...patch }
      if ('launchAtLogin' in patch) {
        try { app.setLoginItemSettings({ openAtLogin: !!settings.launchAtLogin }) } catch { /* dev mode */ }
      }
      if ('historyLimit' in patch) trim()
      persistSoon()
      publish()
    }
    return { ok: true, settings }
  })
  ipcMain.handle('history:clear', () => {
    for (const clip of clips) {
      if (clip.file) fs.unlink(path.join(imagesDir, clip.file), () => {})
    }
    clips = []
    groups = []
    persistNow()
    publish()
    return { ok: true }
  })
  ipcMain.handle('clip:open', async (_event, id) => {
    const clip = findClip(id)
    if (!clip || !clip.filePath) return { ok: false }
    const err = await shell.openPath(clip.filePath)
    return { ok: !err }
  })
  ipcMain.handle('clip:reveal', (_event, id) => {
    const clip = findClip(id)
    if (!clip || !clip.filePath) return { ok: false }
    shell.showItemInFolder(clip.filePath)
    return { ok: true }
  })
  ipcMain.handle('external:open', async (_event, url) => {
    if (url && /^https?:\/\//i.test(String(url))) await shell.openExternal(String(url))
  })
  ipcMain.handle('capture:pause', (_event, value) => {
    paused = !!value
    publish()
  })
  ipcMain.handle('phone:info', () => phoneInfo())
  ipcMain.handle('image:data', (_event, id) => {
    const clip = findClip(id)
    if (!clip || !clip.file) return ''
    try {
      const buffer = fs.readFileSync(path.join(imagesDir, clip.file))
      return 'data:image/jpeg;base64,' + buffer.toString('base64')
    } catch {
      return ''
    }
  })
  ipcMain.on('clip:drag', (event, id) => {
    const clip = findClip(id)
    const file = clip ? dragFile(clip) : ''
    if (!file) return
    const icon = dragIcon(file)
    dragLock += 1
    if (win && !win.isDestroyed()) {
      win.setFocusable(true)
      win.setIgnoreMouseEvents(true, { forward: true })
    }
    try {
      event.sender.startDrag({ file, files: [file], icon })
    } catch (error) {
      console.error('[island] drag', error)
    } finally {
      if (win && !win.isDestroyed()) win.setFocusable(false)
      dragLock = Math.max(0, dragLock - 1)
      pointerOver = null
      syncPointer()
    }
  })
  ipcMain.on('island:rect', (_event, rect) => {
    const x = Number(rect && rect.x)
    const y = Number(rect && rect.y)
    const width = Number(rect && rect.width)
    const height = Number(rect && rect.height)
    if (![x, y, width, height].every(Number.isFinite)) return
    hitRect = { x, y, width, height }
    syncPointer()
  })
  ipcMain.on('window:drag', (_event, on) => noteIslandDrag(on))
  ipcMain.on('window:ignore', (_event, ignore) => {
    if (!win || dragLock > 0 || colorPicking || lightboxMode || islandDrag) return
    pointerOver = !ignore
    if (ignore) win.setIgnoreMouseEvents(true, { forward: true })
    else win.setIgnoreMouseEvents(false)
  })
  ipcMain.on('window:focus', () => {
    if (!win || win.isDestroyed() || colorPicking) return
    win.setFocusable(true)
    win.focus()
  })
  ipcMain.on('window:blur', () => {
    if (!win || win.isDestroyed() || lightboxMode) return
    win.blur()
    win.setFocusable(false)
    syncPointer()
  })
  ipcMain.handle('window:lightbox', (_event, on) => {
    if (!win || win.isDestroyed()) return
    lightboxMode = !!on
    if (lightboxMode) {
      const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds
      win.setBounds({
        x: Math.round(display.x),
        y: Math.round(display.y),
        width: Math.round(display.width),
        height: Math.round(display.height),
      })
      win.setIgnoreMouseEvents(false)
      win.setFocusable(true)
      win.focus()
    } else {
      place()
      win.setFocusable(true)
      win.focus()
      syncPointer()
    }
  })
  ipcMain.on('app:quit', () => app.quit())
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ CRC[(c ^ buf[i]) & 0xff]
  }
  return (c ^ 0xffffffff) >>> 0
}

const CRC = (() => {
  const table = []
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function pngIcon(size) {
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    for (let x = 0; x < size; x++) {
      const dx = (x - size / 2 + 0.5) / (size * 0.42)
      const dy = (y - size / 2 + 0.5) / (size * 0.22)
      const inside = dx * dx + dy * dy <= 1
      const offset = 1 + x * 4
      if (!inside) continue
      row[offset] = 76
      row[offset + 1] = 141
      row[offset + 2] = 255
      row[offset + 3] = 255
    }
    rows.push(row)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function start() {
  const userData = app.getPath('userData')
  imagesDir = path.join(userData, 'images')
  historyPath = path.join(userData, 'history.json')
  groupsPath = path.join(userData, 'groups.json')
  settingsPath = path.join(userData, 'settings.json')
  pairPath = path.join(userData, 'pair.json')
  fs.mkdirSync(imagesDir, { recursive: true })
  loadHistory()
  protocol.handle('island', async (request) => {
    try {
      const id = String(request.url.split('/').pop() || '').replace(/\.jpg$/, '')
      if (!/^[\w-]+$/.test(id)) return new Response('no', { status: 400 })
      const data = await fs.promises.readFile(path.join(imagesDir, id + '.jpg'))
      return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/jpeg' } })
    } catch {
      return new Response('no', { status: 404 })
    }
  })
  wireIpc()
  createWindow()
  createTray()
  registerShortcuts()
  if (voskVoice.VOICE_ENABLED && voskVoice.available()) {
    registerRightCtrlVoice()
    voskVoice.preload().catch(() => {})
    try {
      const ruPunct = require('./ru-punct.cjs')
      if (ruPunct.available()) ruPunct.punctuate('привет').catch(() => {})
    } catch { /* optional */ }
  } else {
    console.log('[island] voice off')
  }
  startHelper()
  startPhoneServer()
  screen.on('display-metrics-changed', place)
  console.log('[island] ready')
}

process.on('unhandledRejection', (error) => {
  if (error && (error.code === 'EPIPE' || error.code === 'ERR_STREAM_DESTROYED')) return
  try { console.error('[island] rejection', error) } catch { /* stdout closed */ }
})

process.on('uncaughtException', (error) => {
  if (error && (error.code === 'EPIPE' || error.code === 'ERR_STREAM_DESTROYED')) return
  try { console.error('[island] crash', error) } catch { /* stdout closed */ }
})

if (gotLock) {
  app.setAppUserModelId('com.island.clipboard')
  app.on('second-instance', () => toggleFromShortcut())
  app.whenReady().then(start)
  app.on('before-quit', () => {
    quitting = true
    if (pointerTimer) clearInterval(pointerTimer)
    pointerTimer = null
    if (stopRightCtrl) {
      try { stopRightCtrl() } catch { /* */ }
      stopRightCtrl = null
    }
    finishPick('')
    persistNow()
    try { voskVoice.killWorker() } catch { /* */ }
    if (helper) helper.kill()
  })
  app.on('window-all-closed', () => {
    if (win && !win.isDestroyed()) return
    app.quit()
  })
}
