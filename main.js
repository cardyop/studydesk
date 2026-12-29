const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage } = require('electron')
const path = require('path')

let win = null
let tray = null
let quitting = false
const shown = new Set() // keeps notifications alive so clicking them still works

function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false, // reminders stay on time while the window is hidden
    },
    title: 'StudyDesk',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#f5f0e8',
  })
  win.loadFile(path.join(__dirname, 'index.html'))

  // Closing the window keeps StudyDesk in the tray, so reminders still arrive.
  win.on('close', event => {
    if (quitting) return
    event.preventDefault()
    win.hide()
  })
}

function showWindow() {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 18, height: 18 })
  tray = new Tray(icon)
  tray.setToolTip('StudyDesk')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open StudyDesk', click: showWindow },
    { type: 'separator' },
    { label: 'Quit (stops reminders)', click: () => app.quit() },
  ]))
  tray.on('click', showWindow)
}

ipcMain.on('remind', (event, title, body) => {
  if (!Notification.isSupported()) return
  const note = new Notification({ title, body, icon: path.join(__dirname, 'icon.png') })
  shown.add(note)
  note.on('click', () => { shown.delete(note); showWindow() })
  note.on('close', () => shown.delete(note))
  note.show()
})

// Opening StudyDesk again brings back the copy that is already running.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.setAppUserModelId('com.studydesk.app') // Windows needs this to show notifications
  app.on('second-instance', showWindow)
  app.on('activate', showWindow)
  app.on('before-quit', () => { quitting = true })
  app.whenReady().then(() => {
    createWindow()
    createTray()
    app.setLoginItemSettings({ openAtLogin: true })
  })
}
