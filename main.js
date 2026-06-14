/* ============================================
   待办事项桌面应用 — Electron 主进程
   现代简约设计 · 400×600 固定窗口 · 透明支持
   ============================================ */

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 600,
    minWidth: 400,
    maxWidth: 400,
    minHeight: 600,
    maxHeight: 600,
    resizable: false,
    frame: false,
    transparent: true,
    title: '我的待办事项',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    autoHideMenuBar: true,
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ── IPC: 窗口控制 ──────────────────────────────

ipcMain.handle('window:minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('window:close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('window:setOpacity', (_event, value) => {
  if (mainWindow) mainWindow.setOpacity(value);
});

ipcMain.handle('window:getOpacity', () => {
  return mainWindow ? mainWindow.getOpacity() : 1;
});

ipcMain.handle('window:setAlwaysOnTop', (_event, flag) => {
  if (mainWindow) mainWindow.setAlwaysOnTop(flag);
});

ipcMain.handle('window:isAlwaysOnTop', () => {
  return mainWindow ? mainWindow.isAlwaysOnTop() : false;
});

// ── App 生命周期 ──────────────────────────────

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
