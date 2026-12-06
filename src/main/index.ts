import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { renameSync } from 'fs';
import { dirname, join } from 'path';
import { getNativeInfo, listDirectory, sanitizeFilename } from 'snagmedia-native';
import type { BrowserBounds, DownloadRequest } from '../shared/types';
import { BrowserManager } from './browser-manager';
import { addBookmark, listBookmarks, removeBookmark } from './bookmarks';
import { DownloadManager } from './download-manager';
import { registerMediaProtocolHandler, registerMediaProtocolScheme } from './media-protocol';
import { extractAudioWithFfmpeg } from './ytdlp-runner';

registerMediaProtocolScheme();

let browserManager: BrowserManager | null = null;
let downloadManager: DownloadManager | null = null;

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'SnagMedia',
    backgroundColor: '#0f1117',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  downloadManager = new DownloadManager(mainWindow);
  browserManager = new BrowserManager(mainWindow, (items) => {
    for (const item of items) {
      downloadManager?.startDownload({
        url: item.url,
        mediaType: item.type,
        referer: item.pageUrl
      });
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    browserManager = null;
    downloadManager = null;
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('native:info', () => getNativeInfo());
  ipcMain.handle('fs:default-downloads', () => app.getPath('downloads'));
  ipcMain.handle('fs:quick-directories', () => [
    { label: '다운로드', path: app.getPath('downloads') },
    { label: '바탕화면', path: app.getPath('desktop') },
    { label: '문서', path: app.getPath('documents') },
    { label: '홈', path: app.getPath('home') }
  ]);
  ipcMain.handle('fs:select-directory', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory']
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle('fs:list-directory', async (_e, dirPath: string) => listDirectory(dirPath));
  ipcMain.handle('fs:rename-file', (_e, oldPath: string, newName: string) => {
    const safeName = sanitizeFilename(newName);
    const nextPath = join(dirname(oldPath), safeName);
    renameSync(oldPath, nextPath);
    return nextPath;
  });
  ipcMain.handle('fs:trash-file', async (_e, filePath: string) => {
    await shell.trashItem(filePath);
  });
  ipcMain.handle('fs:parent-dir', (_e, dirPath: string) => dirname(dirPath));
  ipcMain.handle('media:extract-audio', async (_e, videoPath: string) =>
    extractAudioWithFfmpeg(videoPath)
  );
  ipcMain.handle('bookmarks:list', () => listBookmarks());
  ipcMain.handle('bookmarks:add', (_e, title: string, url: string) => addBookmark(title, url));
  ipcMain.handle('bookmarks:remove', (_e, idOrUrl: string) => removeBookmark(idOrUrl));

  ipcMain.handle('browser:create-tab', (_e, url?: string) => browserManager?.createTab(url) ?? []);
  ipcMain.handle('browser:close-tab', (_e, tabId: string) => browserManager?.closeTab(tabId) ?? []);
  ipcMain.handle('browser:switch-tab', (_e, tabId: string) => browserManager?.switchTab(tabId));
  ipcMain.handle('browser:navigate', (_e, tabId: string, url: string) =>
    browserManager?.navigateTab(tabId, url)
  );
  ipcMain.handle('browser:go-back', (_e, tabId: string) => browserManager?.goBack(tabId));
  ipcMain.handle('browser:go-forward', (_e, tabId: string) => browserManager?.goForward(tabId));
  ipcMain.handle('browser:reload', (_e, tabId: string) => browserManager?.reloadTab(tabId));
  ipcMain.handle('browser:set-bounds', (_e, bounds: BrowserBounds) =>
    browserManager?.setBounds(bounds)
  );
  ipcMain.handle('browser:set-visible', (_e, visible: boolean) =>
    browserManager?.setVisible(visible)
  );
  ipcMain.handle('browser:scan-dom', (_e, tabId: string) =>
    browserManager ? browserManager.scanDomMedia(tabId) : []
  );
  ipcMain.handle('browser:set-element-picker', (_e, tabId: string, enabled: boolean) =>
    browserManager?.setElementPicker(tabId, enabled)
  );
  ipcMain.handle('browser:get-media', (_e, tabId: string) =>
    browserManager ? browserManager.getDetectedMedia(tabId) : []
  );
  ipcMain.handle('browser:clear-media', (_e, tabId: string) =>
    browserManager?.clearDetectedMedia(tabId)
  );

  ipcMain.handle('download:start', (_e, request: DownloadRequest) => {
    if (!downloadManager) throw new Error('DownloadManager not initialized');
    return downloadManager.startDownload(request);
  });
  ipcMain.handle('download:cancel', (_e, taskId: string) =>
    downloadManager?.cancelTask(taskId)
  );
  ipcMain.handle('download:list', () => downloadManager?.listTasks() ?? []);
  ipcMain.handle('download:clear-completed', () => downloadManager?.clearCompleted());
  ipcMain.handle('fs:show-item-in-folder', (_e, filePath: string) => {
    if (filePath) shell.showItemInFolder(filePath);
  });
}

app.whenReady().then(() => {
  registerMediaProtocolHandler();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
