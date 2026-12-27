import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron';
import { existsSync, renameSync, writeFileSync } from 'fs';
import { basename, dirname, extname, join } from 'path';
import {
  cancelNativeRecording,
  floodFillRgba,
  getNativeInfo,
  getNativeRecordingStatus,
  listDirectory,
  magicWandMask,
  processImageRgba,
  sanitizeFilename,
  startNativeRecording,
  stopNativeRecordingAndSave
} from 'snagmedia-native';
import type { AppSettings, BrowserBounds, DownloadRequest, ThemeMode } from '../shared/types';
import { BrowserManager } from './browser-manager';
import { addBookmark, listBookmarks, removeBookmark } from './bookmarks';
import { DownloadManager } from './download-manager';
import { registerMediaProtocolHandler, registerMediaProtocolScheme } from './media-protocol';
import { getSettings, updateSettings } from './settings';
import { AppUpdater } from './updater';
import {
  convertRecordedBufferToMp3,
  decodeMediaFileToWav,
  exportEditedVideoMp4,
  exportWavBufferToMp3,
  extractAudioWithFfmpeg,
  pitchShiftWavBuffer,
  type VideoKeepSegment
} from './ytdlp-runner';

registerMediaProtocolScheme();

let browserManager: BrowserManager | null = null;
let downloadManager: DownloadManager | null = null;
let appUpdater: AppUpdater | null = null;
let mainWindowRef: BrowserWindow | null = null;

function buildRecordingDestPath(destDir: string, title?: string): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  const cleanTitle = sanitizeFilename((title ?? '').trim()).replace(/\.[^.]+$/, '');
  const baseStem = cleanTitle ? `${cleanTitle}-${stamp}` : `recording-${stamp}`;
  let candidate = join(destDir, `${baseStem}.mp3`);
  let idx = 1;
  while (existsSync(candidate)) {
    candidate = join(destDir, `${baseStem}-${idx}.mp3`);
    idx += 1;
  }
  return candidate;
}

function resolveBackgroundColor(theme: ThemeMode): string {
  switch (theme) {
    case 'light':
      return '#f8f9fb';
    case 'beige-warm':
      return '#f5efe6';
    case 'dark-gold':
      return '#121210';
    case 'system':
      return nativeTheme.shouldUseDarkColors ? '#0f1117' : '#f8f9fb';
    case 'dark':
    default:
      return '#0f1117';
  }
}

function applyNativeTheme(theme: ThemeMode): void {
  if (theme === 'light' || theme === 'beige-warm') {
    nativeTheme.themeSource = 'light';
  } else if (theme === 'dark' || theme === 'dark-gold') {
    nativeTheme.themeSource = 'dark';
  } else {
    nativeTheme.themeSource = 'system';
  }
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.setBackgroundColor(resolveBackgroundColor(theme));
  }
}

function resolveAppIconPath(): string | undefined {
  const candidates = [
    join(app.getAppPath(), 'resources/icon.png'),
    join(process.cwd(), 'resources/icon.png'),
    join(process.resourcesPath, 'icon.png')
  ];
  return candidates.find((p) => existsSync(p));
}

function createWindow(): void {
  const iconPath = resolveAppIconPath();
  const initialSettings = getSettings();
  applyNativeTheme(initialSettings.theme);

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'SnagMedia',
    icon: iconPath,
    backgroundColor: resolveBackgroundColor(initialSettings.theme),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindowRef = mainWindow;

  downloadManager = new DownloadManager(mainWindow);
  appUpdater = new AppUpdater(mainWindow);
  browserManager = new BrowserManager(mainWindow, (items) => {
    const videoOrPageItems = items.filter(
      (item) => item.type === 'page' || item.type === 'video' || item.type === 'stream'
    );
    for (const item of videoOrPageItems) {
      downloadManager?.startDownload({
        url: item.url,
        mediaType: item.type,
        referer: item.pageUrl,
        engine: item.type === 'page' || item.type === 'stream' ? 'ytdlp' : undefined
      });
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
    appUpdater?.checkForUpdates(true).catch(() => {});
  });

  mainWindow.on('closed', () => {
    mainWindowRef = null;
    browserManager = null;
    downloadManager = null;
    appUpdater = null;
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  mainWindow.webContents.session.setDisplayMediaRequestHandler((_request, callback) => {
    const frame = browserManager?.getCaptureFrame();
    if (!frame) {
      callback({});
      return;
    }
    callback({
      video: frame,
      audio: frame,
      enableLocalEcho: true
    });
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
  ipcMain.handle('fs:select-media-file', async () => {
    const res = await dialog.showOpenDialog({
      defaultPath: app.getPath('downloads'),
      properties: ['openFile'],
      filters: [
        {
          name: 'Audio & Video',
          extensions: ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac', 'opus', 'mp4', 'webm', 'mov', 'mkv']
        }
      ]
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle('fs:select-image-file', async () => {
    const res = await dialog.showOpenDialog({
      defaultPath: app.getPath('downloads'),
      properties: ['openFile'],
      filters: [
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']
        }
      ]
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

  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:update', (_e, partial: Partial<AppSettings>) => {
    const next = updateSettings(partial);
    applyNativeTheme(next.theme);
    if (mainWindowRef && !mainWindowRef.isDestroyed()) {
      mainWindowRef.webContents.send('settings:updated', next);
    }
    return next;
  });

  ipcMain.handle(
    'browser:show-capture-menu',
    (_e, tabId: string, labels?: { fullPage: string; area: string }) => {
      if (!mainWindowRef || mainWindowRef.isDestroyed()) return;
      const menu = Menu.buildFromTemplate([
        {
          label: labels?.fullPage || '전체 페이지 캡쳐 (스크롤)',
          click: () => {
            browserManager?.captureFullPage(tabId).catch(() => {});
          }
        },
        {
          label: labels?.area || '영역 선택 캡쳐 (드래그)',
          click: () => {
            browserManager?.startAreaCapture(tabId).catch(() => {});
          }
        }
      ]);
      menu.popup({ window: mainWindowRef });
    }
  );
  ipcMain.handle('browser:capture-full-page', (_e, tabId: string) =>
    browserManager ? browserManager.captureFullPage(tabId) : null
  );
  ipcMain.handle('browser:start-area-capture', (_e, tabId: string) =>
    browserManager?.startAreaCapture(tabId)
  );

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
  ipcMain.handle('browser:list-iframes', (_e, tabId: string) =>
    browserManager ? browserManager.listIframes(tabId) : []
  );
  ipcMain.handle('browser:scan-iframe-media', (_e, tabId: string, frameId: number) =>
    browserManager ? browserManager.scanIframeMedia(tabId, frameId) : []
  );
  ipcMain.handle('browser:get-page-info', (_e, tabId: string, frameId?: number) =>
    browserManager ? browserManager.getPageInfo(tabId, frameId) : null
  );
  ipcMain.handle('browser:get-media', (_e, tabId: string) =>
    browserManager ? browserManager.getDetectedMedia(tabId) : []
  );
  ipcMain.handle('browser:clear-media', (_e, tabId: string) =>
    browserManager?.clearDetectedMedia(tabId)
  );
  ipcMain.handle('browser:prepare-audio-capture', (_e, tabId: string) =>
    browserManager?.prepareAudioCapture(tabId) ?? false
  );
  ipcMain.handle('media:save-recorded-audio', async (_e, bytes: Uint8Array, title?: string) => {
    const destDir = app.getPath('downloads');
    return convertRecordedBufferToMp3(bytes, destDir, title);
  });
  ipcMain.handle('media:start-native-recording', () =>
    startNativeRecording(true, (evt) => {
      if (mainWindowRef && !mainWindowRef.isDestroyed()) {
        mainWindowRef.webContents.send('media:record-event', evt);
      }
    })
  );
  ipcMain.handle('media:stop-native-recording', (_e, title?: string) => {
    const destDir = app.getPath('downloads');
    const destPath = buildRecordingDestPath(destDir, title);
    const res = stopNativeRecordingAndSave(destPath);
    return {
      saved: res.saved,
      filePath: res.filePath,
      filename: res.saved ? basename(res.filePath) : ''
    };
  });
  ipcMain.handle('media:cancel-native-recording', () => cancelNativeRecording());
  ipcMain.handle('media:get-native-recording-status', () => getNativeRecordingStatus());
  ipcMain.handle(
    'media:pitch-shift-wav',
    async (_e, wavBytes: Uint8Array, sampleRate: number, semitones: number) =>
      pitchShiftWavBuffer(wavBytes, sampleRate, semitones)
  );
  ipcMain.handle('media:decode-to-wav', async (_e, filePath: string) =>
    decodeMediaFileToWav(filePath)
  );
  ipcMain.handle(
    'media:export-edited-mp3',
    async (_e, wavBytes: Uint8Array, sourcePath?: string) => {
      const baseStem = sourcePath
        ? basename(sourcePath, extname(sourcePath))
        : `edited-${Date.now()}`;
      const defaultPath = join(app.getPath('downloads'), `${sanitizeFilename(baseStem)}-edited.mp3`);
      const res = await dialog.showSaveDialog({
        defaultPath,
        filters: [{ name: 'MP3 Audio', extensions: ['mp3'] }]
      });
      if (res.canceled || !res.filePath) {
        return null;
      }
      return exportWavBufferToMp3(wavBytes, res.filePath);
    }
  );
  ipcMain.handle(
    'media:export-edited-mp4',
    async (
      _e,
      sourceVideoPath: string,
      wavBytes: Uint8Array,
      segments: VideoKeepSegment[]
    ) => {
      const baseStem = basename(sourceVideoPath, extname(sourceVideoPath));
      const defaultPath = join(app.getPath('downloads'), `${sanitizeFilename(baseStem)}-edited.mp4`);
      const res = await dialog.showSaveDialog({
        defaultPath,
        filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
      });
      if (res.canceled || !res.filePath) {
        return null;
      }
      return exportEditedVideoMp4(sourceVideoPath, wavBytes, segments, res.filePath);
    }
  );
  ipcMain.handle(
    'media:save-edited-image',
    async (_e, bytes: Uint8Array, defaultFilename?: string) => {
      const baseName = sanitizeFilename(defaultFilename || `edited-${Date.now()}.png`);
      const defaultPath = join(app.getPath('downloads'), baseName);
      const res = await dialog.showSaveDialog({
        defaultPath,
        filters: [
          { name: 'PNG Image', extensions: ['png'] },
          { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] }
        ]
      });
      if (res.canceled || !res.filePath) {
        return null;
      }
      writeFileSync(res.filePath, Buffer.from(bytes));
      return { filePath: res.filePath, filename: basename(res.filePath) };
    }
  );

  ipcMain.handle(
    'image:process-rgba',
    (
      _e,
      rgba: Uint8Array,
      width: number,
      height: number,
      params: {
        brightness: number;
        contrast: number;
        saturation: number;
        hue: number;
        exposure: number;
        sharpness: number;
        abstractLevel: number;
        curveLut?: number[];
        filterId: string;
      }
    ) => {
      const out = processImageRgba(Buffer.from(rgba), width, height, params);
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    }
  );

  ipcMain.handle(
    'image:flood-fill',
    (
      _e,
      rgba: Uint8Array,
      width: number,
      height: number,
      startX: number,
      startY: number,
      tolerance: number,
      fillRgba: number[],
      mode: string
    ) => {
      const out = floodFillRgba(
        Buffer.from(rgba),
        width,
        height,
        startX,
        startY,
        tolerance,
        fillRgba,
        mode
      );
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    }
  );

  ipcMain.handle(
    'image:magic-wand',
    (
      _e,
      rgba: Uint8Array,
      width: number,
      height: number,
      startX: number,
      startY: number,
      tolerance: number,
      global: boolean
    ) => {
      const out = magicWandMask(Buffer.from(rgba), width, height, startX, startY, tolerance, global);
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    }
  );

  ipcMain.handle('download:start', (_e, request: DownloadRequest) => {
    if (!downloadManager) throw new Error('DownloadManager not initialized');
    return downloadManager.startDownload(request);
  });
  ipcMain.handle('download:cancel', (_e, taskId: string) =>
    downloadManager?.cancelTask(taskId)
  );
  ipcMain.handle('download:list', () => downloadManager?.listTasks() ?? []);
  ipcMain.handle('download:clear-completed', () => downloadManager?.clearCompleted() ?? []);
  ipcMain.handle('download:remove-many', async (_e, taskIds: string[], deleteFiles?: boolean) =>
    downloadManager ? downloadManager.removeTasks(taskIds, deleteFiles) : []
  );
  ipcMain.handle('fs:show-item-in-folder', (_e, filePath: string) => {
    if (filePath) shell.showItemInFolder(filePath);
  });

  ipcMain.handle('updater:get-state', () => appUpdater?.getState() ?? null);
  ipcMain.handle('updater:check', (_e, silent?: boolean) =>
    appUpdater ? appUpdater.checkForUpdates(Boolean(silent)) : null
  );
  ipcMain.handle('updater:install', () => appUpdater?.downloadAndInstall());
}

app.whenReady().then(() => {
  const iconPath = resolveAppIconPath();
  if (process.platform === 'darwin' && app.dock && iconPath) {
    app.dock.setIcon(iconPath);
  }
  registerMediaProtocolHandler();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  try {
    cancelNativeRecording();
  } catch {
    // Ignore cleanup errors on quit
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
