import { spawn } from 'node:child_process'
import net from 'node:net'
import process from 'node:process'

const nodePath = process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Programs\\nodejs;` : ''
const dshNode = 'C:\\Users\\kamen\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\node\\bin;'
process.env.PATH = `${nodePath}${dshNode}${process.env.PATH || ''}`

function wait(port) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const tick = () => {
      if (Date.now() - started > 30000) {
        reject(new Error('Vite не поднялся на порту 5173'))
        return
      }
      const socket = net.connect({ port, host: '127.0.0.1' }, () => {
        socket.end()
        resolve()
      })
      socket.on('error', () => setTimeout(tick, 250))
    }
    tick()
  })
}

let electron
let stopping = false

const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
})

function kill(child) {
  if (!child?.pid) return
  spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { shell: true, stdio: 'ignore' })
}

function stop() {
  if (stopping) return
  stopping = true
  kill(electron)
  kill(vite)
}

vite.on('exit', (code) => {
  if (!stopping && code) {
    stop()
    process.exit(code)
  }
})

try {
  await wait(5173)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  stop()
  process.exit(1)
}

electron = spawn('npx', ['electron', '.'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ISLAND_DEV: '1' },
})

electron.on('exit', () => {
  stop()
  setTimeout(() => process.exit(0), 200)
})

process.on('SIGINT', () => {
  stop()
  process.exit(0)
})
process.on('SIGTERM', () => {
  stop()
  process.exit(0)
})
