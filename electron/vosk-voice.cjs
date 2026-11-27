const fs = require('fs')
const path = require('path')
const os = require('os')
const { spawn } = require('child_process')
const readline = require('readline')
const ruPunct = require('./ru-punct.cjs')

/** Локальный голос выключен: тяжёлая модель на этом ПК слишком медленная. Файлы на D: не трогаем. */
const VOICE_ENABLED = false

function voskRoot() {
  return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Island', 'vosk')
}

/** Большие модели — на D: (на C мало места). */
function modelRuDir() {
  return path.join('D:', 'Island', 'vosk', 'model-ru')
}

function modelDir() {
  // По умолчанию лёгкая модель; тяжёлую model-ru не подхватываем автоматически
  return path.join(voskRoot(), 'model')
}

function available() {
  if (!VOICE_ENABLED) return false
  const root = voskRoot()
  return fs.existsSync(path.join(root, 'VoskTranscribe.exe'))
    && fs.existsSync(path.join(root, 'libvosk.dll'))
    && fs.existsSync(path.join(modelDir(), 'am', 'final.mdl'))
}

function encodeWavMono16(float32, sampleRate) {
  const samples = float32.length
  const buffer = Buffer.alloc(44 + samples * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples * 2, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) {
    const sample = Math.max(-1, Math.min(1, float32[i]))
    buffer.writeInt16LE((sample < 0 ? sample * 0x8000 : sample * 0x7fff) | 0, 44 + i * 2)
  }
  return buffer
}

function downsample(float32, fromRate, toRate) {
  if (!fromRate || !toRate || fromRate === toRate) return float32
  const ratio = fromRate / toRate
  const length = Math.max(1, Math.floor(float32.length / ratio))
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) out[i] = float32[Math.min(float32.length - 1, Math.floor(i * ratio))] || 0
  return out
}

/** Типичные ослышки Vosk → нужное написание (до пунктуации). */
const LEXICON = [
  { re: /\b(?:и\s*и|ай\s*ай|а\s*и|и\s*ай)\s*шн(ый|ая|ое|ые|ого|ому|ым|ом|ой|ую|ыми|ых)\b/gi, to: 'ИИшн$1' },
  { re: /\b(?:ии|айи|аи|йи|ийи)шн(ый|ая|ое|ые|ого|ому|ым|ом|ой|ую|ыми|ых)\b/gi, to: 'ИИшн$1' },
  { re: /\b(?:и\s+шн|ишн)(ый|ая|ое|ые|ого|ому|ым|ом|ой|ую|ыми|ых)\b/gi, to: 'ИИшн$1' },
  { re: /\b(?:аишн|айшн|иишн|йишн)(ый|ая|ое|ые|ого|ому|ым|ом|ой|ую|ыми|ых)\b/gi, to: 'ИИшн$1' },
  { re: /\bи\s+и\b/gi, to: 'ИИ' },
  { re: /\bай\s*ай\b/gi, to: 'ИИ' },
]

function applyLexicon(text) {
  let value = String(text || '').replace(/\s+/g, ' ').trim()
  if (!value) return ''
  for (const rule of LEXICON) value = value.replace(rule.re, rule.to)
  return value.replace(/\s+/g, ' ').trim()
}

function polishRuFallback(text) {
  let value = applyLexicon(text)
  if (!value) return ''
  value = value.charAt(0).toUpperCase() + value.slice(1)
  if (!/[.!?…]$/.test(value)) value += '.'
  return value
}

async function polishRu(text) {
  const value = applyLexicon(text)
  if (!value) return ''
  if (ruPunct.available()) {
    const nice = await ruPunct.punctuate(value)
    if (nice) return nice
  }
  return polishRuFallback(value)
}

let worker = null
let workerModel = ''
let workerReady = null
let workerQueue = Promise.resolve()

function killWorker() {
  if (!worker) return
  try { worker.child.stdin.end() } catch { /* */ }
  try { worker.child.kill() } catch { /* */ }
  worker = null
  workerModel = ''
  workerReady = null
}

function ensureWorker() {
  const model = modelDir()
  if (worker && workerModel === model && worker.child.exitCode == null) {
    return workerReady
  }
  killWorker()
  const root = voskRoot()
  const exe = path.join(root, 'VoskTranscribe.exe')
  console.log('[island] vosk warm', path.basename(model))
  const started = Date.now()
  const child = spawn(exe, [model, '--serve'], {
    cwd: root,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const pending = []
  const rl = readline.createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    const job = pending.shift()
    if (!job) return
    clearTimeout(job.timer)
    if (line.startsWith('ERR\t')) job.reject(new Error(line.slice(4) || 'vosk failed'))
    else job.resolve(line)
  })
  child.on('exit', () => {
    while (pending.length) {
      const job = pending.shift()
      clearTimeout(job.timer)
      job.reject(new Error('vosk worker exited'))
    }
    if (worker && worker.child === child) {
      worker = null
      workerModel = ''
      workerReady = null
    }
  })
  child.on('error', (error) => {
    console.error('[island] vosk worker', error.message || error)
  })

  workerReady = new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      killWorker()
      reject(new Error('vosk model load timeout'))
    }, 180000)
    child.stderr.on('data', (buf) => {
      const text = String(buf)
      if (!settled && /\bready\b/.test(text)) {
        settled = true
        clearTimeout(timer)
        console.log('[island] vosk ready', path.basename(model), (Date.now() - started) + 'ms')
        resolve()
      }
    })
    child.on('exit', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new Error('vosk worker failed to start (' + code + ')'))
    })
  })

  worker = {
    child,
    ask(wavPath) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('vosk timeout'))
        }, 60000)
        pending.push({ resolve, reject, timer })
        try {
          child.stdin.write(wavPath + '\n')
        } catch (error) {
          clearTimeout(timer)
          pending.pop()
          reject(error)
        }
      })
    },
  }
  workerModel = model
  return workerReady
}

async function transcribeWav(wavPath) {
  await ensureWorker()
  if (!worker) throw new Error('vosk worker missing')
  const started = Date.now()
  const raw = await worker.ask(path.resolve(wavPath))
  console.log('[island] vosk decode', (Date.now() - started) + 'ms')
  return polishRu(String(raw || '').trim())
}

async function transcribeFloat32(samples, sampleRate) {
  const inputRate = sampleRate || 16000
  const float32 = downsample(Float32Array.from(samples), inputRate, 16000)
  const wav = encodeWavMono16(float32, 16000)
  return transcribeWavBuffer(wav)
}

async function transcribeWavBuffer(wav) {
  const file = path.join(os.tmpdir(), 'island-voice-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.wav')
  fs.writeFileSync(file, Buffer.from(wav))
  try {
    // Serialize requests — one recognizer job at a time on the warm process
    const run = workerQueue.then(() => transcribeWav(file))
    workerQueue = run.then(() => {}, () => {})
    return await run
  } finally {
    fs.unlink(file, () => {})
  }
}

function preload() {
  if (!VOICE_ENABLED || !available()) return Promise.resolve(false)
  return ensureWorker().then(() => true).catch((error) => {
    console.error('[island] vosk preload', error.message || error)
    return false
  })
}

module.exports = {
  available,
  modelDir,
  transcribeFloat32,
  transcribeWav,
  transcribeWavBuffer,
  encodeWavMono16,
  downsample,
  voskRoot,
  preload,
  killWorker,
  VOICE_ENABLED,
}
