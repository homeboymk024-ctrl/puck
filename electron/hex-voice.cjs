const fs = require('fs')
const path = require('path')
const http = require('http')
const { spawn } = require('child_process')
const readline = require('readline')

const MODEL = process.env.ISLAND_HEX_MODEL || 'gigaam_v3'
const LANGUAGE = process.env.ISLAND_HEX_LANG || 'ru'

function hexRoots() {
  const support = path.join(process.env.APPDATA || '', 'hex')
  const pointer = path.join(support, 'current-version')
  const version = fs.existsSync(pointer) ? String(fs.readFileSync(pointer, 'utf8')).trim() : ''
  const candidates = []
  if (version) {
    candidates.push(path.join(support, 'versions', version, 'hex.exe'))
    candidates.push(path.join(support, 'versions', version, 'hex.com'))
  }
  candidates.push(path.join(support, 'bin', 'hex.com'))
  candidates.push(path.join(support, 'bin', 'hex.exe'))
  return candidates.filter((item) => fs.existsSync(item))
}

function findHexCommand() {
  const found = hexRoots()
  if (found.length) return found[0]
  return ''
}

function encodeWav(float32, sampleRate) {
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

function requestJson(url, token, method, body, query) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value == null || value === '') continue
        target.searchParams.set(key, String(value))
      }
    }
    const payload = body ? Buffer.from(body) : null
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname + target.search,
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(payload ? {
          'Content-Type': 'audio/wav',
          'Content-Length': payload.length,
        } : {}),
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8')
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error('hex http ' + res.statusCode + ' ' + raw.slice(0, 240)))
          return
        }
        if (!raw) {
          resolve(null)
          return
        }
        try {
          resolve(JSON.parse(raw))
        } catch (error) {
          reject(error)
        }
      })
    })
    req.on('error', reject)
    req.setTimeout(120000, () => {
      req.destroy(new Error('hex timeout'))
    })
    if (payload) req.write(payload)
    req.end()
  })
}

class HexVoice {
  constructor() {
    this.child = null
    this.url = ''
    this.token = ''
    this.ready = null
    this.model = MODEL
    this.language = LANGUAGE
    this.prepared = false
  }

  available() {
    return !!findHexCommand()
  }

  async ensure() {
    if (this.url && this.token && this.child && !this.child.killed) {
      if (!this.prepared) await this.prepare()
      return
    }
    const command = findHexCommand()
    if (!command) throw new Error('Hex не установлен. Поставь с https://anoma.ly/hex')
    await this.start(command)
    await this.prepare()
  }

  start(command) {
    if (this.ready) return this.ready
    this.ready = new Promise((resolve, reject) => {
      const child = spawn(command, ['service', '--embedded'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
      this.child = child
      let settled = false
      const fail = (error) => {
        if (settled) return
        settled = true
        this.ready = null
        reject(error instanceof Error ? error : new Error(String(error)))
      }
      const timer = setTimeout(() => fail(new Error('Hex service не поднялся')), 20000)
      const rl = readline.createInterface({ input: child.stdout })
      rl.on('line', (line) => {
        try {
          const message = JSON.parse(line)
          if (message.type !== 'ready' || !message.url || !message.token) return
          clearTimeout(timer)
          this.url = message.url
          this.token = message.token
          settled = true
          resolve(message)
        } catch {
          /* ignore non-json */
        }
      })
      child.stderr.on('data', (buf) => {
        const text = String(buf)
        if (text.trim()) console.error('[hex]', text.trim())
      })
      child.on('error', fail)
      child.on('exit', (code) => {
        this.child = null
        this.url = ''
        this.token = ''
        this.prepared = false
        this.ready = null
        if (!settled) fail(new Error('Hex service exit ' + code))
      })
    })
    return this.ready
  }

  async prepare() {
    if (!this.url) throw new Error('Hex service offline')
    const models = await requestJson(this.url + '/models', this.token, 'GET', null, { language: this.language })
    const list = Array.isArray(models) ? models : (models && models.models) || []
    const preferred = list.find((item) => item && item.id === this.model)
      || list.find((item) => item && Array.isArray(item.languages) && item.languages.includes(this.language))
      || list.find((item) => item && item.id && String(item.id).includes('whisper'))
      || list[0]
    if (!preferred || !preferred.id) throw new Error('Hex: нет моделей')
    this.model = preferred.id
    await requestJson(this.url + '/models/' + encodeURIComponent(this.model) + '/prepare', this.token, 'POST', null, {
      language: this.language,
    })
    this.prepared = true
    console.log('[island] hex model', this.model)
  }

  async transcribe(wav) {
    await this.ensure()
    const result = await requestJson(this.url + '/transcriptions', this.token, 'POST', wav, {
      model: this.model,
      language: this.language,
    })
    const text = result && (result.transcript || result.text || '')
    return String(text || '').trim()
  }

  close() {
    if (!this.child) return
    try { this.child.stdin.end() } catch { /* gone */ }
    const child = this.child
    setTimeout(() => {
      if (child && !child.killed) {
        try { child.kill() } catch { /* gone */ }
      }
    }, 5000)
    this.child = null
    this.url = ''
    this.token = ''
    this.prepared = false
    this.ready = null
  }
}

module.exports = {
  HexVoice,
  encodeWav,
  findHexCommand,
}
