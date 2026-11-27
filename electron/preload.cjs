const { contextBridge, ipcRenderer } = require('electron')

function listen(channel, cb) {
  const listener = (_event, payload) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('island', {
  getState: () => ipcRenderer.invoke('state:get'),
  subscribe: (cb) => listen('state', cb),
  onPulse: (cb) => listen('pulse', cb),
  onToggle: (cb) => listen('toggle', cb),
  onBlur: (cb) => listen('blur', cb),
  onDismiss: (cb) => listen('dismiss', cb),
  onFace: (cb) => listen('face', cb),
  onSettle: (cb) => listen('settle', cb),
  onGaze: (cb) => listen('gaze', cb),
  onPickStart: (cb) => listen('pick:start', cb),
  onPickEnd: (cb) => listen('pick:end', cb),
  onVoiceToggle: (cb) => listen('voice:toggle', cb),
  onVoiceHold: (cb) => listen('voice:hold', cb),
  onPickHotkey: (cb) => listen('color:pick-hotkey', cb),
  writeText: (text) => ipcRenderer.invoke('clipboard:text', text),
  writeImagePng: (dataUrl) => ipcRenderer.invoke('clipboard:png', dataUrl),
  pickColor: () => ipcRenderer.invoke('color:pick'),
  addColor: (hex) => ipcRenderer.invoke('color:add', hex),
  choosePick: (hex) => ipcRenderer.send('pick:choose', hex),
  cancelPick: () => ipcRenderer.send('pick:cancel'),
  voiceStatus: () => ipcRenderer.invoke('voice:status'),
  voiceTranscribe: (payload) => ipcRenderer.invoke('voice:transcribe', payload),
  copy: (id, opts) => ipcRenderer.invoke('clip:copy', id, opts),
  paste: (id, opts) => ipcRenderer.invoke('clip:paste', id, opts),
  remove: (id) => ipcRenderer.invoke('clip:remove', id),
  favorite: (id, value) => ipcRenderer.invoke('clip:favorite', id, value),
  saveGroups: (groups) => ipcRenderer.invoke('groups:save', groups),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  openClipFile: (id) => ipcRenderer.invoke('clip:open', id),
  revealClipFile: (id) => ipcRenderer.invoke('clip:reveal', id),
  openExternal: (url) => ipcRenderer.invoke('external:open', url),
  pause: (value) => ipcRenderer.invoke('capture:pause', value),
  phoneInfo: () => ipcRenderer.invoke('phone:info'),
  image: (id) => ipcRenderer.invoke('image:data', id),
  drag: (id) => ipcRenderer.send('clip:drag', id),
  setIgnore: (ignore) => ipcRenderer.send('window:ignore', ignore),
  setIslandDrag: (on) => ipcRenderer.send('window:drag', !!on),
  setHitRect: (rect) => ipcRenderer.send('island:rect', rect),
  setLightbox: (on) => ipcRenderer.invoke('window:lightbox', !!on),
  focusWindow: () => ipcRenderer.send('window:focus'),
  blurWindow: () => ipcRenderer.send('window:blur'),
  quit: () => ipcRenderer.send('app:quit'),
})
