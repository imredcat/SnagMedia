export interface ImageAdjustParams {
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
export interface NativeRuntimeInfo {
    version: string;
    os: string;
    arch: string;
}
export interface ExplorerFileEntry {
    name: string;
    path: string;
    isDir: boolean;
    size: number;
    modifiedMs: number;
    mediaType: string;
}
export type SniffedMediaType = 'video' | 'audio' | 'image' | 'stream' | 'page';
export interface DetectedMediaItem {
    id: string;
    tabId: string;
    url: string;
    type: SniffedMediaType;
    mimeType: string;
    size: number | null;
    source: 'network' | 'dom';
    filename: string;
    detectedAt: number;
    frameId?: number;
}
export interface IframeInfo {
    frameId: number;
    url: string;
    title: string;
    name: string;
    mediaCount?: number;
}
export interface PageConnectionInfo {
    url: string;
    referer: string;
    cookie: string;
    cookieCount: number;
}
export interface BrowserTabInfo {
    id: string;
    title: string;
    url: string;
    isLoading: boolean;
    canGoBack: boolean;
    canGoForward: boolean;
}
export interface BrowserBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}
export type DownloadEngineType = 'rust' | 'ytdlp';
export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'error' | 'canceled';
export interface DownloadRequest {
    url: string;
    filename?: string;
    mediaType?: SniffedMediaType | 'page';
    referer?: string;
    engine?: DownloadEngineType;
    audioOnly?: boolean;
}
export interface DownloadTask {
    id: string;
    url: string;
    filename: string;
    mediaType: SniffedMediaType | 'page';
    engine: DownloadEngineType;
    status: DownloadStatus;
    downloadedBytes: number;
    totalBytes: number;
    speedBps: number;
    progress: number;
    filePath: string;
    error?: string;
    createdAt: number;
}
export interface QuickDirectory {
    label: string;
    path: string;
}
export interface BookmarkItem {
    id: string;
    title: string;
    url: string;
    createdAt: number;
}
export type ThemeMode = 'light' | 'dark' | 'beige-warm' | 'dark-gold' | 'system';
export type LanguageMode = 'system' | 'ko' | 'en' | 'ja' | 'es';
export interface AppSettings {
    startPage: string;
    theme: ThemeMode;
    language: LanguageMode;
}
export interface CaptureResult {
    filePath: string;
    filename: string;
}
export type UpdateStatus = 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'installing' | 'error';
export interface UpdateState {
    status: UpdateStatus;
    currentVersion: string;
    latestVersion?: string;
    releaseNotes?: string;
    releaseUrl?: string;
    downloadUrl?: string;
    assetName?: string;
    progress?: number;
    error?: string;
}
export interface SnagMediaAPI {
    getNativeInfo: () => Promise<NativeRuntimeInfo>;
    getDefaultDownloadsDir: () => Promise<string>;
    getQuickDirectories: () => Promise<QuickDirectory[]>;
    selectDirectory: () => Promise<string | null>;
    selectMediaFile: () => Promise<string | null>;
    selectImageFile: () => Promise<string | null>;
    listDirectory: (dirPath: string) => Promise<ExplorerFileEntry[]>;
    renameFile: (oldPath: string, newName: string) => Promise<string>;
    trashFile: (filePath: string) => Promise<void>;
    getParentDir: (dirPath: string) => Promise<string>;
    extractAudioFromVideo: (videoPath: string) => Promise<string>;
    getPlatform: () => NodeJS.Platform;
    getPathForFile: (file: File) => string;
    listBookmarks: () => Promise<BookmarkItem[]>;
    addBookmark: (title: string, url: string) => Promise<BookmarkItem[]>;
    removeBookmark: (idOrUrl: string) => Promise<BookmarkItem[]>;
    getSettings: () => Promise<AppSettings>;
    updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
    onSettingsUpdated: (callback: (settings: AppSettings) => void) => () => void;
    showCaptureMenu: (tabId: string, labels?: {
        fullPage: string;
        area: string;
    }) => Promise<void>;
    captureFullPage: (tabId: string) => Promise<CaptureResult | null>;
    startAreaCapture: (tabId: string) => Promise<void>;
    onCaptureCompleted: (callback: (result: CaptureResult) => void) => () => void;
    onCaptureStateChanged: (callback: (payload: {
        tabId: string;
        mode: 'idle' | 'selecting' | 'capturing';
        error?: string;
    }) => void) => () => void;
    createTab: (url?: string) => Promise<BrowserTabInfo[]>;
    closeTab: (tabId: string) => Promise<BrowserTabInfo[]>;
    switchTab: (tabId: string) => Promise<void>;
    navigateTab: (tabId: string, url: string) => Promise<void>;
    goBack: (tabId: string) => Promise<void>;
    goForward: (tabId: string) => Promise<void>;
    reloadTab: (tabId: string) => Promise<void>;
    setBrowserBounds: (bounds: BrowserBounds) => Promise<void>;
    setBrowserVisible: (visible: boolean) => Promise<void>;
    scanDomMedia: (tabId: string) => Promise<DetectedMediaItem[]>;
    setElementPicker: (tabId: string, enabled: boolean) => Promise<void>;
    listIframes: (tabId: string) => Promise<IframeInfo[]>;
    scanIframeMedia: (tabId: string, frameId: number) => Promise<DetectedMediaItem[]>;
    getPageInfo: (tabId: string, frameId?: number) => Promise<PageConnectionInfo | null>;
    getDetectedMedia: (tabId: string) => Promise<DetectedMediaItem[]>;
    clearDetectedMedia: (tabId: string) => Promise<void>;
    prepareAudioCapture: (tabId: string) => Promise<boolean>;
    saveRecordedAudio: (bytes: Uint8Array, title?: string) => Promise<{
        filePath: string;
        filename: string;
    }>;
    startNativeRecording: () => Promise<boolean>;
    stopNativeRecording: (title?: string) => Promise<{
        saved: boolean;
        filePath: string;
        filename: string;
    }>;
    cancelNativeRecording: () => Promise<boolean>;
    getNativeRecordingStatus: () => Promise<{
        active: boolean;
        phase: string;
        durationMs: number;
    }>;
    onNativeRecordEvent: (callback: (event: {
        kind: string;
    }) => void) => () => void;
    pitchShiftWav: (wavBytes: Uint8Array, sampleRate: number, semitones: number) => Promise<Uint8Array>;
    decodeMediaToWav: (filePath: string) => Promise<Uint8Array>;
    exportEditedMp3: (wavBytes: Uint8Array, sourcePath?: string) => Promise<{
        filePath: string;
        filename: string;
    } | null>;
    exportEditedMp4: (sourceVideoPath: string, wavBytes: Uint8Array, segments: Array<{
        start: number;
        end: number;
    }>) => Promise<{
        filePath: string;
        filename: string;
    } | null>;
    saveEditedImage: (bytes: Uint8Array, defaultFilename?: string) => Promise<{
        filePath: string;
        filename: string;
    } | null>;
    processImageRgba: (rgba: Uint8Array, width: number, height: number, params: ImageAdjustParams) => Promise<Uint8Array>;
    floodFillRgba: (rgba: Uint8Array, width: number, height: number, startX: number, startY: number, tolerance: number, fillRgba: number[], mode: 'fill' | 'erase-flood' | 'erase-global') => Promise<Uint8Array>;
    magicWandMask: (rgba: Uint8Array, width: number, height: number, startX: number, startY: number, tolerance: number, global: boolean) => Promise<Uint8Array>;
    startDownload: (request: DownloadRequest) => Promise<DownloadTask>;
    cancelDownload: (taskId: string) => Promise<void>;
    listDownloads: () => Promise<DownloadTask[]>;
    clearCompletedDownloads: () => Promise<DownloadTask[]>;
    removeDownloads: (taskIds: string[], deleteFiles?: boolean) => Promise<DownloadTask[]>;
    showItemInFolder: (filePath: string) => Promise<void>;
    onTabsUpdated: (callback: (payload: {
        tabs: BrowserTabInfo[];
        activeTabId: string | null;
    }) => void) => () => void;
    onMediaDetected: (callback: (item: DetectedMediaItem) => void) => () => void;
    onDownloadUpdated: (callback: (task: DownloadTask) => void) => () => void;
    onPickerStateChanged: (callback: (payload: {
        tabId: string;
        active: boolean;
        pickedCount?: number;
        pickedItems?: DetectedMediaItem[];
    }) => void) => () => void;
    getUpdateState: () => Promise<UpdateState>;
    checkForUpdates: (silent?: boolean) => Promise<UpdateState>;
    installUpdate: () => Promise<void>;
    onUpdateStatus: (callback: (state: UpdateState) => void) => () => void;
}
