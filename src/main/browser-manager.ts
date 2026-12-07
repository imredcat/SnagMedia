import { BrowserWindow, WebContentsView, session } from 'electron';
import { randomUUID } from 'crypto';
import type {
  BrowserBounds,
  BrowserTabInfo,
  DetectedMediaItem,
  SniffedMediaType
} from '../shared/types';
import { MediaSniffer } from './media-sniffer';

export interface PickedMediaPayload {
  url: string;
  type: SniffedMediaType;
  pageUrl: string;
}

interface ManagedTab {
  id: string;
  view: WebContentsView;
  title: string;
  url: string;
  isLoading: boolean;
}

const DEFAULT_HOME_URL = 'https://www.google.com';

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return DEFAULT_HOME_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

export class BrowserManager {
  private readonly mainWindow: BrowserWindow;
  private readonly sniffer: MediaSniffer;
  private readonly onPickedMedia?: (items: PickedMediaPayload[]) => void;
  private readonly tabs = new Map<string, ManagedTab>();
  private activeTabId: string | null = null;
  private captureTabId: string | null = null;
  private currentBounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 };
  private isVisible = false;

  constructor(
    mainWindow: BrowserWindow,
    onPickedMedia?: (items: PickedMediaPayload[]) => void
  ) {
    this.mainWindow = mainWindow;
    this.onPickedMedia = onPickedMedia;
    const browserSession = session.fromPartition('persist:snagmedia-browser');

    this.sniffer = new MediaSniffer((item) => {
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('browser:media-detected', item);
      }
    });
    this.sniffer.attachSession(browserSession);
  }

  createTab(initialUrl?: string): BrowserTabInfo[] {
    const id = randomUUID().slice(0, 8);
    const targetUrl = normalizeUrl(initialUrl ?? DEFAULT_HOME_URL);

    const view = new WebContentsView({
      webPreferences: {
        partition: 'persist:snagmedia-browser',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    const tab: ManagedTab = {
      id,
      view,
      title: '새 탭',
      url: targetUrl,
      isLoading: true
    };

    this.tabs.set(id, tab);
    this.mainWindow.contentView.addChildView(view);
    this.sniffer.registerTab(view.webContents.id, id);

    this.bindTabEvents(tab);
    this.switchTab(id);
    view.webContents.loadURL(targetUrl).catch(() => {});

    return this.getTabsSnapshot();
  }

  closeTab(tabId: string): BrowserTabInfo[] {
    const tab = this.tabs.get(tabId);
    if (!tab) return this.getTabsSnapshot();

    this.sniffer.unregisterTab(tab.view.webContents.id, tabId);
    this.mainWindow.contentView.removeChildView(tab.view);
    tab.view.webContents.close();
    this.tabs.delete(tabId);

    if (this.activeTabId === tabId) {
      const remaining = Array.from(this.tabs.keys());
      this.activeTabId = remaining.length > 0 ? remaining[remaining.length - 1] : null;
      this.syncActiveViewLayout();
    }

    this.emitTabsUpdated();
    return this.getTabsSnapshot();
  }

  switchTab(tabId: string): void {
    if (!this.tabs.has(tabId)) return;
    this.activeTabId = tabId;
    this.syncActiveViewLayout();
    this.emitTabsUpdated();
  }

  navigateTab(tabId: string, rawUrl: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    const url = normalizeUrl(rawUrl);
    tab.view.webContents.loadURL(url).catch(() => {});
  }

  goBack(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab?.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  goForward(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab?.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  reloadTab(tabId: string): void {
    this.tabs.get(tabId)?.view.webContents.reload();
  }

  setBounds(bounds: BrowserBounds): void {
    this.currentBounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height))
    };
    this.syncActiveViewLayout();
  }

  setVisible(visible: boolean): void {
    this.isVisible = visible;
    this.syncActiveViewLayout();
  }

  async scanDomMedia(tabId: string): Promise<DetectedMediaItem[]> {
    const tab = this.tabs.get(tabId);
    if (!tab) return [];
    return this.sniffer.scanDom(tabId, tab.view.webContents);
  }

  getDetectedMedia(tabId: string): DetectedMediaItem[] {
    return this.sniffer.getItems(tabId);
  }

  clearDetectedMedia(tabId: string): void {
    this.sniffer.clearItems(tabId);
  }

  prepareAudioCapture(tabId: string): boolean {
    if (!this.tabs.has(tabId)) return false;
    this.captureTabId = tabId;
    return true;
  }

  getCaptureFrame(): Electron.WebFrameMain | null {
    const targetId = this.captureTabId ?? this.activeTabId;
    if (!targetId) return null;
    const tab = this.tabs.get(targetId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    return tab.view.webContents.mainFrame;
  }

  async setElementPicker(tabId: string, enabled: boolean): Promise<void> {
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    if (!enabled) {
      await tab.view.webContents
        .executeJavaScript(`window.__snagmediaPickerCleanup?.();`)
        .catch(() => {});
      this.emitPickerState(tabId, false);
      return;
    }

    const script = `(() => {
      if (window.__snagmediaPickerCleanup) {
        window.__snagmediaPickerCleanup();
      }

      const overlay = document.createElement('div');
      overlay.id = '__snagmedia_picker_overlay__';
      Object.assign(overlay.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483647',
        border: '2px solid #4f8cff',
        background: 'rgba(79, 140, 255, 0.18)',
        borderRadius: '4px',
        boxSizing: 'border-box',
        transition: 'all 0.05s ease-out',
        display: 'none'
      });

      const badge = document.createElement('div');
      badge.id = '__snagmedia_picker_badge__';
      Object.assign(badge.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483647',
        background: '#171a23',
        color: '#e6e9ef',
        border: '1px solid #4f8cff',
        borderRadius: '4px',
        padding: '3px 8px',
        fontSize: '11px',
        fontFamily: 'system-ui, sans-serif',
        boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
        display: 'none'
      });

      document.documentElement.appendChild(overlay);
      document.documentElement.appendChild(badge);

      const extractFromElement = (root) => {
        if (!root) return [];
        const results = [];
        const seen = new Set();
        const add = (url, type) => {
          if (!url || !url.startsWith('http') || seen.has(url)) return;
          seen.add(url);
          results.push({ url, type });
        };

        const pickFromSrcset = (srcset) => {
          if (!srcset) return null;
          const candidates = srcset
            .split(',')
            .map((part) => part.trim().split(/\\s+/)[0])
            .filter(Boolean);
          return candidates.length > 0 ? candidates[candidates.length - 1] : null;
        };

        const inferDirectMediaType = (href) => {
          try {
            const pathname = new URL(href).pathname.toLowerCase();
            if (/\\.(m3u8|mpd)$/.test(pathname)) return 'stream';
            if (/\\.(mp4|webm|mkv|mov|m4v|flv)$/.test(pathname)) return 'video';
            if (/\\.(mp3|m4a|aac|ogg|wav|flac|opus)$/.test(pathname)) return 'audio';
          } catch {}
          return null;
        };

        const scanDoc = (docRoot) => {
          const nodes = [docRoot, ...docRoot.querySelectorAll('*')];
          for (const el of nodes) {
            const tag = el.tagName;
            if (tag === 'IMG') {
              const src =
                el.currentSrc ||
                el.src ||
                el.getAttribute('data-src') ||
                el.getAttribute('data-original') ||
                pickFromSrcset(el.getAttribute('srcset'));
              if (src) {
                try {
                  add(new URL(src, location.href).href, 'image');
                } catch {}
              }
            } else if (tag === 'VIDEO') {
              const src = el.currentSrc || el.src || el.getAttribute('data-src');
              if (src) add(src, src.includes('.m3u8') || src.includes('.mpd') ? 'stream' : 'video');
              if (el.poster) add(el.poster, 'image');
            } else if (tag === 'AUDIO') {
              const src = el.currentSrc || el.src || el.getAttribute('data-src');
              if (src) add(src, 'audio');
            } else if (tag === 'SOURCE') {
              const parentTag = el.parentElement?.tagName;
              if (parentTag === 'PICTURE') {
                const best = pickFromSrcset(el.getAttribute('srcset'));
                if (best) {
                  try {
                    add(new URL(best, location.href).href, 'image');
                  } catch {}
                }
              } else {
                const src = el.src;
                if (src) {
                  if (parentTag === 'AUDIO') add(src, 'audio');
                  else add(src, src.includes('.m3u8') || src.includes('.mpd') ? 'stream' : 'video');
                }
              }
            } else if (tag === 'A' && el.href) {
              const mediaType = inferDirectMediaType(el.href);
              if (mediaType) add(el.href, mediaType);
            } else if (tag === 'IFRAME') {
              try {
                if (el.contentDocument?.documentElement) {
                  scanDoc(el.contentDocument.documentElement);
                }
              } catch {}
            }

            try {
              const bg = getComputedStyle(el).backgroundImage;
              if (bg && bg !== 'none') {
                const matches = bg.matchAll(/url\\(["']?(https?:[^"')]+)["']?\\)/g);
                for (const m of matches) {
                  add(m[1], 'image');
                }
              }
            } catch {}
          }
        };

        scanDoc(root);
        return results;
      };

      const collectIframeUrls = (root) => {
        if (!root) return [];
        const urls = [];
        if (root.tagName === 'IFRAME' && root.src) urls.push(root.src);
        root.querySelectorAll('iframe').forEach((f) => {
          if (f.src) urls.push(f.src);
        });
        return urls;
      };

      let lastTarget = null;

      const onMove = (e) => {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (!el || el === overlay || el === badge) return;
        lastTarget = el;
        const rect = el.getBoundingClientRect();
        overlay.style.display = 'block';
        overlay.style.left = rect.left + 'px';
        overlay.style.top = rect.top + 'px';
        overlay.style.width = rect.width + 'px';
        overlay.style.height = rect.height + 'px';

        const media = extractFromElement(el);
        const iframeCount = collectIframeUrls(el).length;
        badge.style.display = 'block';
        badge.style.left = Math.max(8, Math.min(window.innerWidth - 260, rect.left)) + 'px';
        badge.style.top = Math.max(8, rect.top - 26) + 'px';
        badge.textContent = el.tagName === 'IFRAME'
          ? '<iframe> 클릭 시 프레임 내부 미디어 추출'
          : '<' + el.tagName.toLowerCase() + '> 미디어 ' + media.length + '개' + (iframeCount > 0 ? ' + iframe ' + iframeCount + '개' : '');
      };

      const cleanup = () => {
        document.removeEventListener('mousemove', onMove, true);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
        overlay.remove();
        badge.remove();
        delete window.__snagmediaPickerCleanup;
      };

      const onClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const target = lastTarget || document.elementFromPoint(e.clientX, e.clientY);
        const items = extractFromElement(target);
        const iframeUrls = collectIframeUrls(target);
        cleanup();
        console.debug('__SNAGMEDIA_PICKED__:' + JSON.stringify({ items, iframeUrls }));
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cleanup();
          console.debug('__SNAGMEDIA_PICKER_CANCEL__');
        }
      };

      window.__snagmediaPickerCleanup = cleanup;
      document.addEventListener('mousemove', onMove, true);
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKeyDown, true);
    })();`;

    await tab.view.webContents.executeJavaScript(script).catch(() => {});
    this.emitPickerState(tabId, true);
  }

  private emitPickerState(tabId: string, active: boolean, pickedCount?: number): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('browser:picker-state', { tabId, active, pickedCount });
    }
  }

  private bindTabEvents(tab: ManagedTab): void {
    const wc = tab.view.webContents;

    wc.setWindowOpenHandler((details) => {
      this.createTab(details.url);
      return { action: 'deny' };
    });

    wc.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) {
        this.sniffer.clearItems(tab.id);
        this.emitPickerState(tab.id, false);
      }
    });

    wc.on('did-start-loading', () => {
      tab.isLoading = true;
      this.emitTabsUpdated();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      tab.url = wc.getURL();
      tab.title = wc.getTitle() || tab.url;
      this.emitTabsUpdated();
    });

    wc.on('page-title-updated', (_e, title) => {
      tab.title = title || tab.url;
      this.emitTabsUpdated();
    });

    wc.on('did-navigate', (_e, url) => {
      tab.url = url;
      this.emitTabsUpdated();
    });

    wc.on('did-navigate-in-page', (_e, url) => {
      tab.url = url;
      this.emitTabsUpdated();
    });

    wc.on('console-message', async (details) => {
      const message = details.message;
      if (message === '__SNAGMEDIA_PICKER_CANCEL__') {
        this.emitPickerState(tab.id, false, 0);
        return;
      }
      if (message.startsWith('__SNAGMEDIA_PICKED__:')) {
        try {
          const parsed = JSON.parse(message.slice('__SNAGMEDIA_PICKED__:'.length)) as {
            items: Array<{ url: string; type: SniffedMediaType }>;
            iframeUrls?: string[];
          };
          const seenUrls = new Set<string>();
          const payload: PickedMediaPayload[] = [];

          for (const item of parsed.items ?? []) {
            if (!seenUrls.has(item.url)) {
              seenUrls.add(item.url);
              payload.push({ url: item.url, type: item.type, pageUrl: wc.getURL() });
            }
          }

          const iframeUrls = parsed.iframeUrls ?? [];
          if (iframeUrls.length > 0) {
            const frameItems = await this.extractMediaFromIframes(wc, iframeUrls);
            for (const item of frameItems) {
              if (!seenUrls.has(item.url)) {
                seenUrls.add(item.url);
                payload.push(item);
              }
            }
          }

          if (payload.length > 0) {
            for (const item of payload) {
              this.sniffer.recordItem({
                tabId: tab.id,
                url: item.url,
                type: item.type,
                mimeType:
                  item.type === 'video'
                    ? 'video/mp4'
                    : item.type === 'audio'
                      ? 'audio/mpeg'
                      : item.type === 'stream'
                        ? 'application/x-mpegurl'
                        : 'image/unknown',
                size: null,
                source: 'dom'
              });
            }
            this.onPickedMedia?.(payload);
          }
          this.emitPickerState(tab.id, false, payload.length);
        } catch {
          this.emitPickerState(tab.id, false, 0);
        }
      }
    });
  }

  private async extractMediaFromIframes(
    wc: Electron.WebContents,
    iframeUrls: string[]
  ): Promise<PickedMediaPayload[]> {
    const script = `(() => {
      const results = [];
      const seen = new Set();
      const add = (url, type) => {
        if (!url || !url.startsWith('http') || seen.has(url)) return;
        seen.add(url);
        results.push({ url, type });
      };
      document.querySelectorAll('video, video source').forEach((el) => {
        const src = el.currentSrc || el.src;
        if (src) add(src, src.includes('.m3u8') ? 'stream' : 'video');
      });
      document.querySelectorAll('audio, audio source').forEach((el) => {
        const src = el.currentSrc || el.src;
        if (src) add(src, 'audio');
      });
      document.querySelectorAll('img').forEach((img) => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w >= 24 && h >= 24) add(img.currentSrc || img.src, 'image');
      });
      document.querySelectorAll('*').forEach((el) => {
        try {
          const bg = getComputedStyle(el).backgroundImage;
          if (bg && bg !== 'none') {
            for (const m of bg.matchAll(/url\\(["']?(https?:[^"')]+)["']?\\)/g)) {
              add(m[1], 'image');
            }
          }
        } catch {}
      });
      return results;
    })();`;

    const collected: PickedMediaPayload[] = [];
    const targetFrames = wc.mainFrame.framesInSubtree.filter((frame) => {
      if (frame === wc.mainFrame) return false;
      const fUrl = frame.url;
      return iframeUrls.some((u) => fUrl === u || fUrl.startsWith(u) || u.startsWith(fUrl));
    });

    for (const frame of targetFrames) {
      try {
        const items = (await frame.executeJavaScript(script)) as Array<{
          url: string;
          type: SniffedMediaType;
        }>;
        for (const item of items) {
          collected.push({
            url: item.url,
            type: item.type,
            pageUrl: frame.url || wc.getURL()
          });
        }
      } catch {
        // Ignore restricted or unloaded frames
      }
    }
    return collected;
  }

  private syncActiveViewLayout(): void {
    for (const [id, tab] of this.tabs.entries()) {
      const shouldShow =
        this.isVisible &&
        id === this.activeTabId &&
        this.currentBounds.width > 0 &&
        this.currentBounds.height > 0;

      tab.view.setVisible(shouldShow);
      if (shouldShow) {
        tab.view.setBounds(this.currentBounds);
      }
    }
  }

  private getTabsSnapshot(): BrowserTabInfo[] {
    return Array.from(this.tabs.values()).map((t) => ({
      id: t.id,
      title: t.title,
      url: t.url,
      isLoading: t.isLoading,
      canGoBack: t.view.webContents.navigationHistory.canGoBack(),
      canGoForward: t.view.webContents.navigationHistory.canGoForward()
    }));
  }

  private emitTabsUpdated(): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('browser:tabs-updated', {
        tabs: this.getTabsSnapshot(),
        activeTabId: this.activeTabId
      });
    }
  }
}
