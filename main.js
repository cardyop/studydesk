const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, nativeTheme, shell } = require('electron')
const path = require('path')

let win = null
let tray = null
let quitting = false
const shown = new Set() // keeps notifications alive so clicking them still works

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 360,
    minHeight: 480,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false, // reminders stay on time while the window is hidden
    },
    title: 'StudyDesk',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e0f11' : '#fafafa',
  })
  win.loadFile(path.join(__dirname, 'index.html'))

  // Links in notes open in the normal browser, never inside StudyDesk.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', event => event.preventDefault())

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

// Opening at login is the student's choice, changed from the settings on the page.
const canStartAtLogin = process.platform === 'win32' || process.platform === 'darwin'
const startsAtLogin = () => canStartAtLogin ? app.getLoginItemSettings().openAtLogin : null
ipcMain.handle('get-startup', startsAtLogin)
ipcMain.handle('set-startup', (event, on) => {
  if (canStartAtLogin) app.setLoginItemSettings({ openAtLogin: on === true })
  return startsAtLogin()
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
  })
}
