const { spawn } = require('child_process')
const readline = require('readline')

const VK_RCONTROL = 0xA3

/** Удержание правого Ctrl → onDown / onUp (как VoiceKey). */
function startRightCtrlWatch({ onDown, onUp }) {
  const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class IslandRCtrl {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
}
"@
$prev = $false
while ($true) {
  $down = ([IslandRCtrl]::GetAsyncKeyState(${VK_RCONTROL}) -band 0x8000) -ne 0
  if ($down -ne $prev) {
    if ($down) { [Console]::Out.WriteLine('down') } else { [Console]::Out.WriteLine('up') }
    [Console]::Out.Flush()
    $prev = $down
  }
  Start-Sleep -Milliseconds 28
}
`.trim()

  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  )

  const rl = readline.createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    const value = String(line || '').trim()
    if (value === 'down') onDown?.()
    else if (value === 'up') onUp?.()
  })

  child.stderr?.on('data', () => {})
  child.on('error', (error) => {
    console.error('[island] right ctrl watch', error.message || error)
  })

  return () => {
    try { rl.close() } catch { /* */ }
    try { child.kill() } catch { /* */ }
  }
}

module.exports = { startRightCtrlWatch }
