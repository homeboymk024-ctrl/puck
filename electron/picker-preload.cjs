const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('picker', {
  shot: () => ipcRenderer.invoke('picker:shot'),
  painted: () => ipcRenderer.send('picker:painted'),
  choose: (hex) => ipcRenderer.send('picker:choose', hex),
  cancel: () => ipcRenderer.send('picker:cancel'),
})
