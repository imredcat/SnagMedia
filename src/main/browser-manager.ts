import { app, BrowserWindow, nativeImage, WebContentsView, session } from 'electron';
import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { sanitizeFilename } from 'snagmedia-native';
import type {
  BrowserBounds,
  BrowserTabInfo,
  CaptureResult,
  DetectedMediaItem,
  IframeInfo,
  PageConnectionInfo,
  SniffedMediaType
} from '../shared/types';
import { MediaSniffer } from './media-sniffer';
import { getSettings } from './settings';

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
    const defaultUrl = getSettings().startPage || DEFAULT_HOME_URL;
    const targetUrl = normalizeUrl(initialUrl ?? defaultUrl);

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
            const parsed = new URL(href);
            const host = parsed.hostname.toLowerCase();
            const pathname = parsed.pathname.toLowerCase();
            if (
              ((host === 'youtube.com' || host.endsWith('.youtube.com')) &&
                ((pathname === '/watch' && parsed.searchParams.has('v')) ||
                  pathname.startsWith('/shorts/') ||
                  pathname.startsWith('/live/'))) ||
              (host === 'youtu.be' && pathname.length > 1)
            ) {
              return 'page';
            }
            if (/\\.(m3u8|mpd)$/.test(pathname)) return 'stream';
            if (/\\.(mp4|webm|mkv|mov|m4v|flv)$/.test(pathname)) return 'video';
            if (/\\.(mp3|m4a|aac|ogg|wav|flac|opus)$/.test(pathname)) return 'audio';
          } catch {}
          return null;
        };

        const scanDoc = (docRoot) => {
          const ancestorLink = docRoot.closest ? docRoot.closest('a[href]') : null;
          if (ancestorLink && ancestorLink.href) {
            const linkType = inferDirectMediaType(ancestorLink.href);
            if (linkType) add(ancestorLink.href, linkType);
          }
          const nodes = [docRoot, ...docRoot.querySelectorAll('*')];
          for (const el of nodes) {
            const tag = el.tagName;
            if (tag === 'IMG') {
              const parentLink = el.closest ? el.closest('a[href]') : null;
              if (parentLink && parentLink.href) {
                const linkType = inferDirectMediaType(parentLink.href);
                if (linkType) add(parentLink.href, linkType);
              }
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
              if (src && src.startsWith('http')) {
                add(src, src.includes('.m3u8') || src.includes('.mpd') ? 'stream' : 'video');
              } else {
                const pageType = inferDirectMediaType(location.href);
                if (pageType) add(location.href, pageType);
              }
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
        if (results.length === 0) {
          const pageType = inferDirectMediaType(location.href);
          if (pageType) add(location.href, pageType);
        }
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

  private emitPickerState(
    tabId: string,
    active: boolean,
    pickedCount?: number,
    pickedItems?: DetectedMediaItem[]
  ): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('browser:picker-state', {
        tabId,
        active,
        pickedCount,
        pickedItems
      });
    }
  }

  async listIframes(tabId: string): Promise<IframeInfo[]> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return [];

    const wc = tab.view.webContents;
    const frames = wc.mainFrame.framesInSubtree;
    const result: IframeInfo[] = [];

    for (const frame of frames) {
      if (frame === wc.mainFrame) continue;
      let title = '';
      let mediaCount: number | undefined;
      try {
        const info = (await frame.executeJavaScript(`(() => {
          const mediaCount = document.querySelectorAll('video, audio, img, source').length;
          return { title: document.title || '', mediaCount };
        })();`)) as { title?: string; mediaCount?: number };
        title = info?.title || '';
        mediaCount = typeof info?.mediaCount === 'number' ? info.mediaCount : undefined;
      } catch {
        // Ignore restricted or unloaded frames
      }

      const url = frame.url || '';
      if ((!url || url === 'about:blank') && !title && !mediaCount) {
        continue;
      }

      result.push({
        frameId: frame.frameTreeNodeId,
        url,
        title,
        name: frame.name || '',
        mediaCount
      });
    }

    return result;
  }

  async scanIframeMedia(tabId: string, frameId: number): Promise<DetectedMediaItem[]> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return [];

    const targetFrame = tab.view.webContents.mainFrame.framesInSubtree.find(
      (f) => f.frameTreeNodeId === frameId
    );
    if (!targetFrame) return [];

    return this.sniffer.scanFrame(tabId, targetFrame);
  }

  async getPageInfo(tabId: string, frameId?: number): Promise<PageConnectionInfo | null> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;

    const wc = tab.view.webContents;
    const targetFrame =
      frameId !== undefined
        ? wc.mainFrame.framesInSubtree.find((f) => f.frameTreeNodeId === frameId)
        : wc.mainFrame;
    if (!targetFrame) return null;

    const url = targetFrame.url || (frameId === undefined ? tab.url : '');
    let referer = '';
    try {
      referer = (await targetFrame.executeJavaScript('document.referrer || ""')) as string;
    } catch {
      // Ignore restricted frames
    }
    if (!referer && frameId !== undefined) {
      referer = targetFrame.parent?.url || wc.getURL() || '';
    }

    let cookie = '';
    let cookieCount = 0;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const cookies = await wc.session.cookies.get({ url });
        cookieCount = cookies.length;
        cookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
      } catch {
        // Ignore cookie lookup error
      }
    }

    return { url, referer, cookie, cookieCount };
  }

  private emitCaptureState(
    tabId: string,
    mode: 'idle' | 'selecting' | 'capturing',
    error?: string
  ): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('browser:capture-state', { tabId, mode, error });
    }
  }

  private saveCapturePng(pngBuffer: Buffer, title: string, suffix: string): CaptureResult {
    const safeTitle = sanitizeFilename(title || 'capture').slice(0, 60) || 'capture';
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `${safeTitle}-${suffix}-${timestamp}.png`;
    const filePath = join(app.getPath('downloads'), filename);
    writeFileSync(filePath, pngBuffer);
    const result: CaptureResult = { filePath, filename };
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('browser:capture-completed', result);
    }
    return result;
  }

  async captureFullPage(tabId: string): Promise<CaptureResult | null> {
    const tab = this.tabs.get(tabId);
    if (!tab) return null;
    const wc = tab.view.webContents;
    this.emitCaptureState(tabId, 'capturing');

    let origX = 0;
    let origY = 0;
    try {
      const metrics = (await wc.executeJavaScript(`(() => {
        const docEl = document.documentElement;
        const body = document.body;
        const scrollHeight = Math.max(
          docEl?.scrollHeight || 0,
          body?.scrollHeight || 0,
          window.innerHeight || 0
        );
        return {
          origX: window.scrollX || 0,
          origY: window.scrollY || 0,
          scrollHeight,
          clientHeight: window.innerHeight || docEl?.clientHeight || 800,
          clientWidth: window.innerWidth || docEl?.clientWidth || 1200
        };
      })()`)) as {
        origX: number;
        origY: number;
        scrollHeight: number;
        clientHeight: number;
        clientWidth: number;
      };

      origX = metrics.origX;
      origY = metrics.origY;
      const maxHeight = Math.min(Math.max(metrics.scrollHeight, metrics.clientHeight), 16000);
      const stepHeight = Math.max(100, metrics.clientHeight);

      let outBuf: Buffer | null = null;
      let physWidth = 0;
      let totalPhysHeight = 0;
      let scale = 1;
      let fixedHidden = false;

      for (let y = 0; y < maxHeight; y += stepHeight) {
        if (y > 0 && !fixedHidden) {
          fixedHidden = true;
          await wc
            .executeJavaScript(
              `(() => {
                const hidden = [];
                document.querySelectorAll('*').forEach((el) => {
                  try {
                    const pos = getComputedStyle(el).position;
                    if (pos === 'fixed' || pos === 'sticky') {
                      hidden.push([el, el.style.getPropertyValue('visibility'), el.style.getPropertyPriority('visibility')]);
                      el.style.setProperty('visibility', 'hidden', 'important');
                    }
                  } catch {}
                });
                window.__snagmediaHiddenFixed = hidden;
              })()`
            )
            .catch(() => {});
        }

        const actualY = (await wc.executeJavaScript(
          `(() => { window.scrollTo(${origX}, ${y}); return window.scrollY || 0; })()`
        )) as number;

        await new Promise((resolve) => setTimeout(resolve, 140));

        const tile = await wc.capturePage();
        const tileSize = tile.getSize();
        const tileBmp = tile.toBitmap();

        if (!outBuf) {
          physWidth = tileSize.width;
          scale = tileSize.height / stepHeight;
          totalPhysHeight = Math.max(1, Math.round(maxHeight * scale));
          outBuf = Buffer.alloc(physWidth * totalPhysHeight * 4);
        }

        const cssOffsetInTile = Math.max(0, y - actualY);
        const cssRowsNeeded = Math.min(stepHeight, maxHeight - y);
        const srcRowStart = Math.round(cssOffsetInTile * scale);
        const dstRowStart = Math.round(y * scale);
        const availableSrcRows = Math.max(0, tileSize.height - srcRowStart);
        const availableDstRows = Math.max(0, totalPhysHeight - dstRowStart);
        const rowsToCopy = Math.min(
          Math.round(cssRowsNeeded * scale),
          availableSrcRows,
          availableDstRows
        );

        if (rowsToCopy > 0) {
          const rowBytes = physWidth * 4;
          const srcByteStart = srcRowStart * rowBytes;
          const dstByteStart = dstRowStart * rowBytes;
          tileBmp.copy(outBuf, dstByteStart, srcByteStart, srcByteStart + rowsToCopy * rowBytes);
        }
      }

      if (!outBuf || physWidth <= 0 || totalPhysHeight <= 0) {
        this.emitCaptureState(tabId, 'idle', '캡쳐할 화면이 없습니다.');
        return null;
      }

      const png = nativeImage
        .createFromBitmap(outBuf, { width: physWidth, height: totalPhysHeight })
        .toPNG();
      const result = this.saveCapturePng(png, tab.title || 'page', 'full');
      this.emitCaptureState(tabId, 'idle');
      return result;
    } catch (err) {
      this.emitCaptureState(
        tabId,
        'idle',
        err instanceof Error ? err.message : '전체 페이지 캡쳐에 실패했습니다.'
      );
      return null;
    } finally {
      await wc
        .executeJavaScript(
          `(() => {
            if (Array.isArray(window.__snagmediaHiddenFixed)) {
              for (const [el, val, prio] of window.__snagmediaHiddenFixed) {
                try {
                  if (val) el.style.setProperty('visibility', val, prio || '');
                  else el.style.removeProperty('visibility');
                } catch {}
              }
              delete window.__snagmediaHiddenFixed;
            }
            window.scrollTo(${origX}, ${origY});
          })()`
        )
        .catch(() => {});
    }
  }

  async startAreaCapture(tabId: string): Promise<void> {
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    await tab.view.webContents
      .executeJavaScript(
        'window.__snagmediaCaptureCleanup && window.__snagmediaCaptureCleanup();'
      )
      .catch(() => {});

    const script = `(() => {
      if (window.__snagmediaCaptureCleanup) window.__snagmediaCaptureCleanup();

      const backdrop = document.createElement('div');
      backdrop.style.cssText = 'position:fixed;inset:0;z-index:2147483646;cursor:crosshair;background:rgba(0,0,0,0.28);user-select:none;';

      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;border:2px solid #4f8cff;background:rgba(79,140,255,0.14);box-shadow:0 0 0 9999px rgba(0,0,0,0.25);pointer-events:none;display:none;z-index:2147483647;';

      const badge = document.createElement('div');
      badge.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;padding:6px 12px;border-radius:999px;background:#111622;color:#fff;font:600 12px/1.3 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.45);';
      badge.textContent = '드래그하여 캡쳐할 영역을 선택하세요 (ESC 취소)';

      document.documentElement.appendChild(backdrop);
      document.documentElement.appendChild(box);
      document.documentElement.appendChild(badge);

      let dragging = false;
      let startX = 0;
      let startY = 0;

      const updateBox = (x1, y1, x2, y2) => {
        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const width = Math.abs(x2 - x1);
        const height = Math.abs(y2 - y1);
        box.style.display = 'block';
        box.style.left = left + 'px';
        box.style.top = top + 'px';
        box.style.width = width + 'px';
        box.style.height = height + 'px';
        badge.textContent = Math.round(width) + ' × ' + Math.round(height) + ' px (놓으면 캡쳐 · ESC 취소)';
        return { x: left, y: top, width, height };
      };

      const cleanup = () => {
        backdrop.removeEventListener('mousedown', onMouseDown, true);
        window.removeEventListener('mousemove', onMouseMove, true);
        window.removeEventListener('mouseup', onMouseUp, true);
        window.removeEventListener('keydown', onKeyDown, true);
        backdrop.remove();
        box.remove();
        badge.remove();
        delete window.__snagmediaCaptureCleanup;
      };

      const onMouseDown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        backdrop.style.background = 'transparent';
        updateBox(startX, startY, startX, startY);
      };

      const onMouseMove = (e) => {
        if (!dragging) return;
        e.preventDefault();
        updateBox(startX, startY, e.clientX, e.clientY);
      };

      const onMouseUp = (e) => {
        if (!dragging) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = false;
        const rect = updateBox(startX, startY, e.clientX, e.clientY);
        cleanup();
        if (rect.width < 6 || rect.height < 6) {
          console.debug('__SNAGMEDIA_CAPTURE_CANCEL__');
          return;
        }
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            console.debug('__SNAGMEDIA_CAPTURE_RECT__:' + JSON.stringify(rect));
          });
        });
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cleanup();
          console.debug('__SNAGMEDIA_CAPTURE_CANCEL__');
        }
      };

      window.__snagmediaCaptureCleanup = cleanup;
      backdrop.addEventListener('mousedown', onMouseDown, true);
      window.addEventListener('mousemove', onMouseMove, true);
      window.addEventListener('mouseup', onMouseUp, true);
      window.addEventListener('keydown', onKeyDown, true);
    })();`;

    await tab.view.webContents.executeJavaScript(script).catch(() => {});
    this.emitCaptureState(tabId, 'selecting');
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
      if (/^https?:\/\//i.test(tab.url)) {
        this.sniffer.scanDom(tab.id, wc).catch(() => {});
      }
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
      if (/^https?:\/\//i.test(url)) {
        this.sniffer.scanDom(tab.id, wc).catch(() => {});
      }
    });

    wc.on('console-message', async (details) => {
      const message = details.message;
      if (message === '__SNAGMEDIA_CAPTURE_CANCEL__') {
        this.emitCaptureState(tab.id, 'idle');
        return;
      }
      if (message.startsWith('__SNAGMEDIA_CAPTURE_RECT__:')) {
        try {
          const rect = JSON.parse(message.slice('__SNAGMEDIA_CAPTURE_RECT__:'.length)) as {
            x: number;
            y: number;
            width: number;
            height: number;
          };
          this.emitCaptureState(tab.id, 'capturing');
          const img = await wc.capturePage({
            x: Math.max(0, Math.round(rect.x)),
            y: Math.max(0, Math.round(rect.y)),
            width: Math.max(1, Math.round(rect.width)),
            height: Math.max(1, Math.round(rect.height))
          });
          this.saveCapturePng(img.toPNG(), tab.title || 'page', 'area');
          this.emitCaptureState(tab.id, 'idle');
        } catch (err) {
          this.emitCaptureState(
            tab.id,
            'idle',
            err instanceof Error ? err.message : '영역 캡쳐에 실패했습니다.'
          );
        }
        return;
      }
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

          const pickedItems: DetectedMediaItem[] = [];
          if (payload.length > 0) {
            for (const item of payload) {
              const recorded = this.sniffer.recordItem({
                tabId: tab.id,
                url: item.url,
                type: item.type,
                mimeType:
                  item.type === 'video' || item.type === 'page'
                    ? 'video/mp4'
                    : item.type === 'audio'
                      ? 'audio/mpeg'
                      : item.type === 'stream'
                        ? 'application/x-mpegurl'
                        : 'image/unknown',
                size: null,
                source: 'dom'
              });
              pickedItems.push(recorded);
            }
            this.onPickedMedia?.(payload);
          }
          this.emitPickerState(tab.id, false, pickedItems.length, pickedItems);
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
