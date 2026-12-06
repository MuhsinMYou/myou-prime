const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const serve = require('electron-serve').default || require('electron-serve');

const LOCAL_DIST_DIR = 'D:\\TEST\\MYou Prime\\dist';
const INSTALLER_REGEX = /^MYou Prime Setup (\d+\.\d+\.\d+)\.exe$/i;
let updateCheckTimer = null;
let distWatcher = null;
let lastNotifiedVersion = null;

function compareVersions(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function findNewerLocalUpdate() {
  if (!fs.existsSync(LOCAL_DIST_DIR)) return null;
  const currentVersion = app.getVersion();
  let best = null;

  try {
    const files = fs.readdirSync(LOCAL_DIST_DIR);
    for (const file of files) {
      const match = file.match(INSTALLER_REGEX);
      if (!match) continue;
      const version = match[1];
      if (compareVersions(version, currentVersion) > 0) {
        if (!best || compareVersions(version, best.version) > 0) {
          best = {
            version,
            installerPath: path.join(LOCAL_DIST_DIR, file),
          };
        }
      }
    }
  } catch {
    return null;
  }
  return best;
}

function notifyIfUpdateAvailable(force = false) {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const update = findNewerLocalUpdate();
  if (!update) return null;
  if (force || lastNotifiedVersion !== update.version) {
    lastNotifiedVersion = update.version;
    mainWindow.webContents.send('update-available', update);
  }
  return update;
}

const loadURL = serve({ directory: 'out' });

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    frame: false,
    icon: path.join(__dirname, 'public/rounded-icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#0a0a14',
    show: false // Don't show until ready
  });

  // Start maximized (fullscreen-like)
  mainWindow.maximize();
  mainWindow.show();

  const isDev = !app.isPackaged;
  const url = 'http://localhost:3000';

  // In production, we don't run an external server. We load the statically built files.
  if (!isDev) {
    // Do not spawn npm start here.
  }

  // Open DevTools in dev mode
  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'right' });
  }

  // Load the app
  if (!isDev) {
    // Load production static build using electron-serve (handles app:// protocol correctly)
    loadURL(mainWindow);
  } else {
    // Load dev server
    const loadWithRetry = () => {
      if (!mainWindow) return;
      mainWindow.loadURL(url).catch(() => {
        setTimeout(loadWithRetry, 1500);
      });
    };
    loadWithRetry();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (distWatcher) {
      distWatcher.close();
      distWatcher = null;
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    setTimeout(() => notifyIfUpdateAvailable(true), 1500);
  });

  if (!distWatcher && fs.existsSync(LOCAL_DIST_DIR)) {
    try {
      distWatcher = fs.watch(LOCAL_DIST_DIR, () => {
        clearTimeout(updateCheckTimer);
        updateCheckTimer = setTimeout(() => notifyIfUpdateAvailable(false), 3000);
      });
    } catch {
      // Ignore watch errors if folder is inaccessible
    }
  }
}

// IPC Handlers for window controls
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('window-is-maximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

ipcMain.handle('check-local-update', () => {
  return findNewerLocalUpdate();
});

ipcMain.handle('install-local-update', async (_event, installerPath) => {
  if (!installerPath || !fs.existsSync(installerPath)) {
    return { ok: false, error: 'Installer not found' };
  }
  const err = await shell.openPath(installerPath);
  if (err) {
    return { ok: false, error: err };
  }
  setTimeout(() => app.quit(), 400);
  return { ok: true };
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('ready', createWindow);

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
