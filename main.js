const { app, BrowserWindow } = require('electron')
const path = require('path')
const { spawn } = require('child_process')

let flaskProcess = null

function createWindow () {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#000000',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  })

  // Load the Flask app
  win.loadURL('http://127.0.0.1:5000')
}

function startFlask() {
  flaskProcess = spawn('python3', ['app.py'], {
    cwd: __dirname,
    shell: true
  })

  flaskProcess.stdout.on('data', (data) => {
    console.log(`Flask: ${data}`)
  })

  flaskProcess.stderr.on('data', (data) => {
    console.error(`Flask Error: ${data}`)
  })
}

app.whenReady().then(() => {
  startFlask()
  // Give Flask a moment to start
  setTimeout(createWindow, 2000)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
  if (flaskProcess) {
    flaskProcess.kill()
  }
})

app.on('will-quit', () => {
    if (flaskProcess) {
        flaskProcess.kill()
    }
})
