import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { registerAuthHandlers } from './ipc/auth';
import { registerProjectHandlers } from './ipc/projects';
import { registerSteganographyHandlers } from './ipc/steganography';
import { registerEncryptionHandlers } from './ipc/encryption';
import { registerFileHandlers } from './ipc/files';
import { registerSettingsHandlers } from './ipc/settings';

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 20 },
    backgroundColor: '#0A0A0B',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    icon: path.join(__dirname, '../build/icon.png'),
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Forward window state events to renderer
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window-state-changed', 'maximized');
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window-state-changed', 'normal');
  });
  mainWindow.on('focus', () => {
    mainWindow?.webContents.send('window-focused');
  });
}

app.whenReady().then(() => {
  // Ensure data directory exists
  const userDataPath = app.getPath('userData');
  const projectsDir = path.join(userDataPath, 'projects');
  const carriersDir = path.join(userDataPath, 'carriers');
  const outputDir = path.join(userDataPath, 'output');
  [projectsDir, carriersDir, outputDir].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });

  createWindow();

  // Register all IPC handlers
  registerAuthHandlers(ipcMain);
  registerProjectHandlers(ipcMain, app);
  registerSteganographyHandlers(ipcMain, app);
  registerEncryptionHandlers(ipcMain);
  registerFileHandlers(ipcMain, app);
  registerSettingsHandlers(ipcMain);

  // Window control handlers
  ipcMain.handle('window-minimize', () => mainWindow?.minimize());
  ipcMain.handle('window-maximize', () => {
    if (mainWindow?.isMaximized()) mainWindow.unmaximize();
    else mainWindow?.maximize();
  });
  ipcMain.handle('window-close', () => mainWindow?.close());
  ipcMain.handle('window-is-maximized', () => mainWindow?.isMaximized());

  // Shell handlers
  ipcMain.handle('shell-open-external', async (_evt, url: string) => {
    await shell.openExternal(url);
  });
  ipcMain.handle('shell-show-item', async (_evt, filePath: string) => {
    shell.showItemInFolder(filePath);
  });
  ipcMain.handle('get-app-version', () => app.getVersion());
  ipcMain.handle('get-user-data-path', () => app.getPath('userData'));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
