/**
 * Spring motion for Island.
 *
 * One tiny engine for every animation in the renderer: a semi-implicit Euler
 * integrator, one requestAnimationFrame loop with fixed substeps, and named
 * stiffness/damping presets. Springs move from the current value with the
 * current velocity, so any motion can be interrupted, re-targeted or reversed
 * mid-flight without a jump — that is what CSS transitions and keyframes
 * cannot do.
 *
 * Presets follow the motion tokens the design references use (a stiff value
 * for whatever the pointer is holding, a softer one for large surfaces, two
 * different stiffnesses for the leading and trailing edges of a stretched
 * highlight).
 */

export type Spring = {
  /** Current value. */
  x: number
  /** Current velocity. */
  v: number
  /** Target value. */
  t: number
  /** Stiffness. */
  k: number
  /** Damping. */
  c: number
}

export type Preset = readonly [stiffness: number, damping: number]

export const SPRINGS = {
  /** Something the pointer holds: no lag, no overshoot. */
  follow: [900, 50],
  /** Letting go and landing on a value: one small overshoot. */
  settle: [280, 22],
  /** Large surfaces: panels, sheets, the whole island shifting. */
  soft: [260, 24],
  /** Edge of a highlight that leads the move. */
  lead: [620, 36],
  /** Edge that lags behind — stiffness gap is what makes the stretch. */
  trail: [190, 19],
  /** Icon or number popping on select. */
  pop: [520, 16],
  /** Opacity and small slides. */
  fade: [420, 32],
  /** Island body: width and height opening into the shelf. */
  gait: [300, 26],
  /** Dragging while the pointer is down. */
  drag: [1100, 56],
} as const satisfies Record<string, Preset>

/** Milliseconds between items entering one after another. */
export const STAGGER = 45

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function spring(value: number, preset: Preset = SPRINGS.soft): Spring {
  return { x: value, v: 0, t: value, k: preset[0], c: preset[1] }
}

/** Re-target with a different preset, keeping the current value and velocity. */
export function tune(current: Spring, preset: Preset): Spring {
  const [k, c] = preset
  current.k = k
  current.c = prefersReducedMotion() ? 2 * Math.sqrt(k) : c
  return current
}

/** Hand the pointer's velocity to the spring so drag and animation share one motion. */
export function release(current: Spring, velocity: number, preset?: Preset): Spring {
  if (preset) tune(current, preset)
  current.v = velocity
  return current
}

export function to(current: Spring, target: number): void {
  current.t = target
}

export function snap(current: Spring, target: number): void {
  current.x = target
  current.v = 0
  current.t = target
}

export function step(current: Spring, dt: number): void {
  const accel = -current.k * (current.x - current.t) - current.c * current.v
  current.v += accel * dt
  current.x += current.v * dt
}

export function settle(current: Spring, epsilon = 0.02): boolean {
  if (Math.abs(current.x - current.t) > epsilon || Math.abs(current.v) > epsilon) return false
  current.x = current.t
  current.v = 0
  return true
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Apple's momentum projection: where a released gesture would come to rest.
 * Used to pick a snap point instead of the raw release position.
 */
export function project(velocity: number, deceleration = 0.998): number {
  return (velocity / 1000) * deceleration / (1 - deceleration)
}

type Frame = {
  frame(dt: number): void
  render(): void
}

const SUBSTEPS = 4
const MAX_DT = 1 / 30

const frames = new Set<Frame>()
const timers = new Set<{ left: number; fn: () => void }>()
let handle = 0
let last = 0

function tick(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_DT)
  last = now
  for (const timer of [...timers]) {
    timer.left -= dt
    if (timer.left <= 0) {
      timers.delete(timer)
      timer.fn()
    }
  }
  for (let i = 0; i < SUBSTEPS; i += 1) {
    for (const item of frames) item.frame(dt / SUBSTEPS)
  }
  for (const item of frames) item.render()
  if (frames.size > 0 || timers.size > 0) {
    handle = requestAnimationFrame(tick)
  } else {
    handle = 0
  }
}

function ensureLoop(): void {
  if (handle) return
  last = performance.now()
  handle = requestAnimationFrame(tick)
}

/** Add a component to the shared loop. Returns its unsubscribe function. */
export function register(item: Frame): () => void {
  frames.add(item)
  ensureLoop()
  return () => {
    frames.delete(item)
  }
}

/** Run `fn` after `seconds` of loop time, in step with the springs. */
export function after(seconds: number, fn: () => void): () => void {
  const timer = { left: seconds, fn }
  timers.add(timer)
  ensureLoop()
  return () => {
    timers.delete(timer)
  }
}
