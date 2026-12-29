const { contextBridge, ipcRenderer } = require('electron')

// Lets the page ask the desktop app to show a reminder, and nothing else.
contextBridge.exposeInMainWorld('studydeskApp', {
  remind: (title, body) => ipcRenderer.send('remind', String(title), String(body)),
})
