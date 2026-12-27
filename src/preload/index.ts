import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppSettings,
  BookmarkItem,
  BrowserBounds,
  BrowserTabInfo,
  CaptureResult,
  DetectedMediaItem,
  DownloadRequest,
  DownloadTask,
  SnagMediaAPI,
  UpdateState
} from '../shared/types';

const api: SnagMediaAPI = {
  getNativeInfo: () => ipcRenderer.invoke('native:info'),
  getDefaultDownloadsDir: () => ipcRenderer.invoke('fs:default-downloads'),
  getQuickDirectories: () => ipcRenderer.invoke('fs:quick-directories'),
  selectDirectory: () => ipcRenderer.invoke('fs:select-directory'),
  selectMediaFile: () => ipcRenderer.invoke('fs:select-media-file'),
  selectImageFile: () => ipcRenderer.invoke('fs:select-image-file'),
  listDirectory: (dirPath: string) => ipcRenderer.invoke('fs:list-directory', dirPath),
  renameFile: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('fs:rename-file', oldPath, newName),
  trashFile: (filePath: string) => ipcRenderer.invoke('fs:trash-file', filePath),
  getParentDir: (dirPath: string) => ipcRenderer.invoke('fs:parent-dir', dirPath),
  extractAudioFromVideo: (videoPath: string) =>
    ipcRenderer.invoke('media:extract-audio', videoPath),
  getPlatform: () => process.platform,
  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  listBookmarks: () => ipcRenderer.invoke('bookmarks:list'),
  addBookmark: (title: string, url: string) => ipcRenderer.invoke('bookmarks:add', title, url),
  removeBookmark: (idOrUrl: string) => ipcRenderer.invoke('bookmarks:remove', idOrUrl),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', partial),
  onSettingsUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: AppSettings) =>
      callback(settings);
    ipcRenderer.on('settings:updated', listener);
    return () => ipcRenderer.removeListener('settings:updated', listener);
  },

  showCaptureMenu: (tabId: string, labels?: { fullPage: string; area: string }) =>
    ipcRenderer.invoke('browser:show-capture-menu', tabId, labels),
  captureFullPage: (tabId: string) => ipcRenderer.invoke('browser:capture-full-page', tabId),
  startAreaCapture: (tabId: string) => ipcRenderer.invoke('browser:start-area-capture', tabId),
  onCaptureCompleted: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, result: CaptureResult) =>
      callback(result);
    ipcRenderer.on('browser:capture-completed', listener);
    return () => ipcRenderer.removeListener('browser:capture-completed', listener);
  },
  onCaptureStateChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { tabId: string; mode: 'idle' | 'selecting' | 'capturing'; error?: string }
    ) => callback(payload);
    ipcRenderer.on('browser:capture-state', listener);
    return () => ipcRenderer.removeListener('browser:capture-state', listener);
  },

  createTab: (url?: string) => ipcRenderer.invoke('browser:create-tab', url),
  closeTab: (tabId: string) => ipcRenderer.invoke('browser:close-tab', tabId),
  switchTab: (tabId: string) => ipcRenderer.invoke('browser:switch-tab', tabId),
  navigateTab: (tabId: string, url: string) => ipcRenderer.invoke('browser:navigate', tabId, url),
  goBack: (tabId: string) => ipcRenderer.invoke('browser:go-back', tabId),
  goForward: (tabId: string) => ipcRenderer.invoke('browser:go-forward', tabId),
  reloadTab: (tabId: string) => ipcRenderer.invoke('browser:reload', tabId),
  setBrowserBounds: (bounds: BrowserBounds) => ipcRenderer.invoke('browser:set-bounds', bounds),
  setBrowserVisible: (visible: boolean) => ipcRenderer.invoke('browser:set-visible', visible),
  scanDomMedia: (tabId: string) => ipcRenderer.invoke('browser:scan-dom', tabId),
  setElementPicker: (tabId: string, enabled: boolean) =>
    ipcRenderer.invoke('browser:set-element-picker', tabId, enabled),
  listIframes: (tabId: string) => ipcRenderer.invoke('browser:list-iframes', tabId),
  scanIframeMedia: (tabId: string, frameId: number) =>
    ipcRenderer.invoke('browser:scan-iframe-media', tabId, frameId),
  getPageInfo: (tabId: string, frameId?: number) =>
    ipcRenderer.invoke('browser:get-page-info', tabId, frameId),
  getDetectedMedia: (tabId: string) => ipcRenderer.invoke('browser:get-media', tabId),
  clearDetectedMedia: (tabId: string) => ipcRenderer.invoke('browser:clear-media', tabId),
  prepareAudioCapture: (tabId: string) =>
    ipcRenderer.invoke('browser:prepare-audio-capture', tabId),
  saveRecordedAudio: (bytes: Uint8Array, title?: string) =>
    ipcRenderer.invoke('media:save-recorded-audio', bytes, title),
  startNativeRecording: () => ipcRenderer.invoke('media:start-native-recording'),
  stopNativeRecording: (title?: string) =>
    ipcRenderer.invoke('media:stop-native-recording', title),
  cancelNativeRecording: () => ipcRenderer.invoke('media:cancel-native-recording'),
  getNativeRecordingStatus: () => ipcRenderer.invoke('media:get-native-recording-status'),
  onNativeRecordEvent: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { kind: string }) =>
      callback(payload);
    ipcRenderer.on('media:record-event', listener);
    return () => ipcRenderer.removeListener('media:record-event', listener);
  },
  pitchShiftWav: (wavBytes: Uint8Array, sampleRate: number, semitones: number) =>
    ipcRenderer.invoke('media:pitch-shift-wav', wavBytes, sampleRate, semitones),
  decodeMediaToWav: (filePath: string) => ipcRenderer.invoke('media:decode-to-wav', filePath),
  exportEditedMp3: (wavBytes: Uint8Array, sourcePath?: string) =>
    ipcRenderer.invoke('media:export-edited-mp3', wavBytes, sourcePath),
  exportEditedMp4: (
    sourceVideoPath: string,
    wavBytes: Uint8Array,
    segments: Array<{ start: number; end: number }>
  ) => ipcRenderer.invoke('media:export-edited-mp4', sourceVideoPath, wavBytes, segments),
  saveEditedImage: (bytes: Uint8Array, defaultFilename?: string) =>
    ipcRenderer.invoke('media:save-edited-image', bytes, defaultFilename),
  processImageRgba: (rgba, width, height, params) =>
    ipcRenderer.invoke('image:process-rgba', rgba, width, height, params),
  floodFillRgba: (rgba, width, height, startX, startY, tolerance, fillRgba, mode) =>
    ipcRenderer.invoke('image:flood-fill', rgba, width, height, startX, startY, tolerance, fillRgba, mode),
  magicWandMask: (rgba, width, height, startX, startY, tolerance, global) =>
    ipcRenderer.invoke('image:magic-wand', rgba, width, height, startX, startY, tolerance, global),

  startDownload: (request: DownloadRequest) => ipcRenderer.invoke('download:start', request),
  cancelDownload: (taskId: string) => ipcRenderer.invoke('download:cancel', taskId),
  listDownloads: () => ipcRenderer.invoke('download:list'),
  clearCompletedDownloads: () => ipcRenderer.invoke('download:clear-completed'),
  removeDownloads: (taskIds: string[], deleteFiles?: boolean) =>
    ipcRenderer.invoke('download:remove-many', taskIds, deleteFiles),
  showItemInFolder: (filePath: string) => ipcRenderer.invoke('fs:show-item-in-folder', filePath),

  onTabsUpdated: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { tabs: BrowserTabInfo[]; activeTabId: string | null }
    ) => callback(payload);
    ipcRenderer.on('browser:tabs-updated', listener);
    return () => ipcRenderer.removeListener('browser:tabs-updated', listener);
  },

  onMediaDetected: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, item: DetectedMediaItem) =>
      callback(item);
    ipcRenderer.on('browser:media-detected', listener);
    return () => ipcRenderer.removeListener('browser:media-detected', listener);
  },

  onDownloadUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, task: DownloadTask) => callback(task);
    ipcRenderer.on('download:updated', listener);
    return () => ipcRenderer.removeListener('download:updated', listener);
  },

  onPickerStateChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: {
        tabId: string;
        active: boolean;
        pickedCount?: number;
        pickedItems?: DetectedMediaItem[];
      }
    ) => callback(payload);
    ipcRenderer.on('browser:picker-state', listener);
    return () => ipcRenderer.removeListener('browser:picker-state', listener);
  },

  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: (silent?: boolean) => ipcRenderer.invoke('updater:check', silent),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: UpdateState) => callback(state);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  }
};

contextBridge.exposeInMainWorld('snagmedia', api);
