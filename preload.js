const { contextBridge, ipcRenderer } = require('electron')

// The only things the page may ask the desktop app to do.
contextBridge.exposeInMainWorld('studydeskApp', {
  remind: (title, body) => ipcRenderer.send('remind', String(title), String(body)),
  getStartup: () => ipcRenderer.invoke('get-startup'), // true, false, or null if not supported
  setStartup: on => ipcRenderer.invoke('set-startup', on === true),
})
