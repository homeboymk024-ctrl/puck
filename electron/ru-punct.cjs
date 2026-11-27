const fs = require('fs')
const path = require('path')
const os = require('os')
const ort = require('onnxruntime-node')

const MAX_LEN = 256

function punctRoot() {
  return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Island', 'punct')
}

function candidateFiles() {
  const root = punctRoot()
  return [
    {
      name: 'big',
      model: path.join(root, 'rupunct_big_int8.onnx'),
      tokenizer: path.join(root, 'rupunct_big_tokenizer.json'),
      meta: path.join(root, 'rupunct_big_model.json'),
    },
    {
      name: 'small',
      model: path.join(root, 'rupunct_small_int8.onnx'),
      tokenizer: path.join(root, 'tokenizer.json'),
      meta: path.join(root, 'model.json'),
    },
  ].filter((item) => {
    try {
      if (!fs.existsSync(item.model) || !fs.existsSync(item.tokenizer) || !fs.existsSync(item.meta)) return false
      // Incomplete HuggingFace downloads often leave a truncated ONNX that ORT rejects.
      const size = fs.statSync(item.model).size
      if (item.name === 'big' && size < 170_000_000) return false
      if (item.name === 'small' && size < 20_000_000) return false
      return true
    } catch {
      return false
    }
  })
}

function pickFiles() {
  const list = candidateFiles()
  return list[0] || null
}

function available() {
  return !!pickFiles()
}

function loadWordPiece(tokenizerPath) {
  const raw = JSON.parse(fs.readFileSync(tokenizerPath, 'utf8'))
  const vocab = raw.model && raw.model.vocab ? raw.model.vocab : {}
  const unk = vocab['[UNK]'] != null ? '[UNK]' : Object.keys(vocab).find((k) => k.includes('UNK')) || '[UNK]'
  const cls = vocab['[CLS]'] != null ? '[CLS]' : '[CLS]'
  const sep = vocab['[SEP]'] != null ? '[SEP]' : '[SEP]'
  const pad = vocab['[PAD]'] != null ? '[PAD]' : '[PAD]'

  function encodeWord(word) {
    const text = String(word).toLowerCase()
    if (!text) return []
    if (vocab[text] != null) return [text]
    const pieces = []
    let start = 0
    while (start < text.length) {
      let end = text.length
      let found = null
      while (start < end) {
        let piece = text.slice(start, end)
        if (start > 0) piece = '##' + piece
        if (vocab[piece] != null) {
          found = piece
          break
        }
        end -= 1
      }
      if (!found) {
        pieces.push(unk)
        break
      }
      pieces.push(found)
      start = end
    }
    return pieces
  }

  function id(token) {
    return vocab[token] != null ? vocab[token] : (vocab[unk] != null ? vocab[unk] : 1)
  }

  return { encodeWord, id, cls, sep, pad, unk, vocab }
}

function parseLabel(name) {
  const label = String(name || 'LOWER_O')
  if (label.startsWith('UPPER_TOTAL_')) return { casing: 'UPPER_TOTAL', mark: label.slice('UPPER_TOTAL_'.length) }
  if (label.startsWith('UPPER_')) return { casing: 'UPPER', mark: label.slice('UPPER_'.length) }
  if (label.startsWith('LOWER_')) return { casing: 'LOWER', mark: label.slice('LOWER_'.length) }
  return { casing: 'LOWER', mark: 'O' }
}

function applyCase(word, casing) {
  if (casing === 'UPPER_TOTAL') return word.toUpperCase()
  if (casing === 'UPPER') return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  return word.toLowerCase()
}

function splitWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

let cached = null
let loading = null

async function loadSession(files) {
  const session = await ort.InferenceSession.create(files.model, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all',
  })
  const wp = loadWordPiece(files.tokenizer)
  const meta = JSON.parse(fs.readFileSync(files.meta, 'utf8'))
  return { session, wp, meta, files }
}

async function ensure() {
  if (cached) return cached
  if (loading) return loading
  loading = (async () => {
    const list = candidateFiles()
    if (!list.length) throw new Error('punct model missing')
    let lastError = null
    for (const files of list) {
      try {
        cached = await loadSession(files)
        console.log('[island] punct model', files.name)
        return cached
      } catch (error) {
        lastError = error
        console.error('[island] punct load', files.name, error && error.message ? error.message : error)
        try {
          if (files.name === 'big' && fs.existsSync(files.model)) fs.unlinkSync(files.model)
        } catch { /* ignore */ }
      }
    }
    throw lastError || new Error('punct model missing')
  })()
  try {
    return await loading
  } finally {
    loading = null
  }
}

async function runPunct(plain, bundle) {
  const { session, wp, meta } = bundle
  const marks = meta.marks || {}
  const id2label = meta.id2label || {}
  const words = splitWords(plain)
  if (!words.length) return plain

  const pieces = []
  const owner = []
  pieces.push(wp.cls)
  owner.push(-1)
  for (let wi = 0; wi < words.length; wi++) {
    const parts = wp.encodeWord(words[wi])
    for (let pi = 0; pi < parts.length; pi++) {
      pieces.push(parts[pi])
      owner.push(pi === 0 ? wi : -1)
    }
  }
  pieces.push(wp.sep)
  owner.push(-1)

  if (pieces.length > MAX_LEN) {
    pieces.length = MAX_LEN
    owner.length = MAX_LEN
    pieces[MAX_LEN - 1] = wp.sep
    owner[MAX_LEN - 1] = -1
  }

  const ids = BigInt64Array.from(pieces.map((token) => BigInt(wp.id(token))))
  const mask = BigInt64Array.from(pieces.map(() => 1n))
  const types = BigInt64Array.from(pieces.map(() => 0n))

  const feeds = {
    input_ids: new ort.Tensor('int64', ids, [1, ids.length]),
    attention_mask: new ort.Tensor('int64', mask, [1, mask.length]),
    token_type_ids: new ort.Tensor('int64', types, [1, types.length]),
  }
  const out = await session.run(feeds)
  const logits = out.logits
  const dims = logits.dims
  const seq = dims[1]
  const classes = dims[2]
  const data = logits.data
  const wordLabel = new Array(words.length).fill('LOWER_O')

  for (let t = 0; t < seq; t++) {
    const wi = owner[t]
    if (wi < 0) continue
    let best = 0
    let bestScore = -Infinity
    const base = t * classes
    for (let c = 0; c < classes; c++) {
      const score = Number(data[base + c])
      if (score > bestScore) {
        bestScore = score
        best = c
      }
    }
    wordLabel[wi] = id2label[String(best)] || id2label[best] || 'LOWER_O'
  }

  const parts = []
  for (let i = 0; i < words.length; i++) {
    const { casing, mark } = parseLabel(wordLabel[i])
    const token = applyCase(words[i], casing)
    const markText = marks[mark] || ''
    if (markText === '-') parts.push(token + markText)
    else {
      parts.push(token)
      if (markText) parts.push(markText)
    }
  }

  let result = ''
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (!part) continue
    if (/^[.,!?;:…—\-?!]+$/.test(part) || part === '...' || part === '?!') result += part
    else if (!result) result = part
    else result += ' ' + part
  }
  return result.replace(/\s+([.,!?;:…])/g, '$1').replace(/\s+/g, ' ').trim()
}

async function punctuate(text) {
  const plain = String(text || '').replace(/\s+/g, ' ').trim()
  if (!plain) return ''
  if (!available()) return plain

  try {
    const bundle = await ensure()
    return await runPunct(plain, bundle)
  } catch (error) {
    console.error('[island] punct', error)
    cached = null
    return plain
  }
}

module.exports = {
  available,
  punctuate,
  punctRoot,
}
