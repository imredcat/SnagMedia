import type { Session, WebContents, WebFrameMain } from 'electron';
import { createHash } from 'crypto';
import type { DetectedMediaItem, SniffedMediaType } from '../shared/types';

const STREAM_EXTS = ['.m3u8', '.mpd'];
const VIDEO_EXTS = ['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.flv'];
const AUDIO_EXTS = ['.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac', '.opus'];
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg', '.bmp'];

function getHeader(
  headers: Record<string, string[]> | undefined,
  name: string
): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [key, values] of Object.entries(headers)) {
    if (key.toLowerCase() === target && values.length > 0) {
      return values[0] ?? '';
    }
  }
  return '';
}

function extractPathExtension(rawUrl: string): string {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    const dotIdx = pathname.lastIndexOf('.');
    return dotIdx >= 0 ? pathname.slice(dotIdx) : '';
  } catch {
    return '';
  }
}

function deriveFilename(rawUrl: string, type: SniffedMediaType): string {
  try {
    const parsed = new URL(rawUrl);
    if (type === 'page') {
      const host = parsed.hostname.toLowerCase();
      if (host.endsWith('youtube.com') || host === 'youtu.be') {
        const v = parsed.searchParams.get('v');
        if (v) return `youtube-${v}.mp4`;
        const seg = parsed.pathname.split('/').filter(Boolean).pop();
        if (seg) return `youtube-${seg}.mp4`;
      }
    }
    const segment = parsed.pathname.split('/').filter(Boolean).pop();
    if (segment && segment.length <= 120) {
      return decodeURIComponent(segment);
    }
  } catch {
    // Fallback below
  }
  return `media-${type}-${Date.now()}`;
}

function isMediaSegmentChunk(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('googlevideo.com') && parsed.pathname.includes('/videoplayback')) {
      return true;
    }
  } catch {
    // Ignore parse error
  }
  return false;
}

function classifyMedia(
  url: string,
  mimeType: string
): { type: SniffedMediaType; normalizedMime: string } | null {
  const mime = mimeType.split(';')[0].trim().toLowerCase();
  const ext = extractPathExtension(url);

  // Skip HLS transport stream segments to avoid flooding the list
  if (ext === '.ts' || mime === 'video/mp2t') {
    return null;
  }

  if (
    mime === 'application/vnd.apple.mpegurl' ||
    mime === 'application/x-mpegurl' ||
    mime === 'application/dash+xml' ||
    STREAM_EXTS.includes(ext)
  ) {
    return { type: 'stream', normalizedMime: mime || 'application/x-mpegurl' };
  }

  if (mime.startsWith('video/') || VIDEO_EXTS.includes(ext)) {
    return { type: 'video', normalizedMime: mime || 'video/mp4' };
  }

  if (mime.startsWith('audio/') || AUDIO_EXTS.includes(ext)) {
    return { type: 'audio', normalizedMime: mime || 'audio/mpeg' };
  }

  if (mime.startsWith('image/') || IMAGE_EXTS.includes(ext)) {
    return { type: 'image', normalizedMime: mime || 'image/jpeg' };
  }

  return null;
}

export class MediaSniffer {
  private readonly wcToTabId = new Map<number, string>();
  private readonly detectedByTab = new Map<string, Map<string, DetectedMediaItem>>();
  private readonly onDetected: (item: DetectedMediaItem) => void;
  private attached = false;

  constructor(onDetected: (item: DetectedMediaItem) => void) {
    this.onDetected = onDetected;
  }

  attachSession(browserSession: Session): void {
    if (this.attached) return;
    this.attached = true;

    browserSession.webRequest.onResponseStarted((details) => {
      if (!details.webContentsId || details.statusCode >= 400) return;
      const tabId = this.wcToTabId.get(details.webContentsId);
      if (!tabId) return;
      if (!details.url.startsWith('http://') && !details.url.startsWith('https://')) return;
      if (isMediaSegmentChunk(details.url)) return;

      const contentTypeHeader = getHeader(details.responseHeaders, 'content-type');
      const contentLengthHeader = getHeader(details.responseHeaders, 'content-length');

      const classified = classifyMedia(details.url, contentTypeHeader);
      if (!classified) return;

      const size = contentLengthHeader ? Number(contentLengthHeader) : null;
      // Ignore tiny tracking pixels (< 1KB images)
      if (classified.type === 'image' && size !== null && size > 0 && size < 1024) {
        return;
      }

      this.recordItem({
        tabId,
        url: details.url,
        type: classified.type,
        mimeType: classified.normalizedMime,
        size: Number.isFinite(size) ? size : null,
        source: 'network',
        frameId: details.frame?.frameTreeNodeId
      });
    });
  }

  registerTab(webContentsId: number, tabId: string): void {
    this.wcToTabId.set(webContentsId, tabId);
    if (!this.detectedByTab.has(tabId)) {
      this.detectedByTab.set(tabId, new Map());
    }
  }

  unregisterTab(webContentsId: number, tabId: string): void {
    this.wcToTabId.delete(webContentsId);
    this.detectedByTab.delete(tabId);
  }

  getItems(tabId: string): DetectedMediaItem[] {
    const map = this.detectedByTab.get(tabId);
    if (!map) return [];
    return Array.from(map.values()).sort((a, b) => b.detectedAt - a.detectedAt);
  }

  clearItems(tabId: string): void {
    this.detectedByTab.get(tabId)?.clear();
  }

  private getDomScanScript(): string {
    return `(() => {
      const results = [];
      const seen = new Set();
      const push = (url, type, mime) => {
        if (!url || !url.startsWith('http') || seen.has(url)) return;
        seen.add(url);
        results.push({ url, type, mime });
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
            return { type: 'page', mime: 'video/mp4' };
          }
          if (/\\.(m3u8|mpd)$/.test(pathname)) return { type: 'stream', mime: 'application/x-mpegurl' };
          if (/\\.(mp4|webm|mkv|mov|m4v|flv)$/.test(pathname)) return { type: 'video', mime: 'video/mp4' };
          if (/\\.(mp3|m4a|aac|ogg|wav|flac|opus)$/.test(pathname)) return { type: 'audio', mime: 'audio/mpeg' };
        } catch {}
        return null;
      };

      const currentPageMedia = inferDirectMediaType(location.href);
      if (currentPageMedia) {
        push(location.href, currentPageMedia.type, currentPageMedia.mime);
      }

      document.querySelectorAll('video, video source').forEach((el) => {
        const src = el.currentSrc || el.src || el.getAttribute('data-src');
        if (src) push(src, src.includes('.m3u8') || src.includes('.mpd') ? 'stream' : 'video', 'video/mp4');
        if (el.tagName === 'VIDEO' && el.poster) {
          push(el.poster, 'image', 'image/jpeg');
        }
      });

      document.querySelectorAll('audio, audio source').forEach((el) => {
        const src = el.currentSrc || el.src || el.getAttribute('data-src');
        if (src) push(src, 'audio', 'audio/mpeg');
      });

      document.querySelectorAll('picture source[srcset]').forEach((source) => {
        const best = pickFromSrcset(source.getAttribute('srcset'));
        if (best) {
          try {
            push(new URL(best, location.href).href, 'image', 'image/unknown');
          } catch {}
        }
      });

      document.querySelectorAll('img').forEach((img) => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const src =
          img.currentSrc ||
          img.src ||
          img.getAttribute('data-src') ||
          img.getAttribute('data-original') ||
          pickFromSrcset(img.getAttribute('srcset'));
        if (src && ((w >= 48 && h >= 48) || (!img.complete && (img.getAttribute('data-src') || img.getAttribute('data-original'))))) {
          try {
            push(new URL(src, location.href).href, 'image', 'image/unknown');
          } catch {}
        }
      });

      document.querySelectorAll('a[href]').forEach((a) => {
        const href = a.href;
        const matched = inferDirectMediaType(href);
        if (matched) {
          push(href, matched.type, matched.mime);
        }
      });

      document.querySelectorAll('*').forEach((el) => {
        try {
          const bg = getComputedStyle(el).backgroundImage;
          if (bg && bg !== 'none') {
            for (const m of bg.matchAll(/url\\(["']?(https?:[^"')]+)["']?\\)/g)) {
              push(m[1], 'image', 'image/unknown');
            }
          }
        } catch {}
      });

      return results;
    })();`;
  }

  private async scanFrames(tabId: string, frames: WebFrameMain[]): Promise<void> {
    const script = this.getDomScanScript();
    for (const frame of frames) {
      try {
        const rawItems = (await frame.executeJavaScript(script)) as Array<{
          url: string;
          type: SniffedMediaType;
          mime: string;
        }>;

        for (const raw of rawItems) {
          this.recordItem({
            tabId,
            url: raw.url,
            type: raw.type,
            mimeType: raw.mime,
            size: null,
            source: 'dom',
            frameId: frame.frameTreeNodeId
          });
        }
      } catch {
        // Ignore frames that are not ready or restricted
      }
    }
  }

  async scanDom(tabId: string, webContents: WebContents): Promise<DetectedMediaItem[]> {
    await this.scanFrames(tabId, webContents.mainFrame.framesInSubtree);
    return this.getItems(tabId);
  }

  async scanFrame(tabId: string, frame: WebFrameMain): Promise<DetectedMediaItem[]> {
    const targetFrames = frame.framesInSubtree;
    await this.scanFrames(tabId, targetFrames);
    const frameIds = new Set(targetFrames.map((f) => f.frameTreeNodeId));
    return this.getItems(tabId).filter(
      (item) => item.frameId !== undefined && frameIds.has(item.frameId)
    );
  }

  recordItem(input: {
    tabId: string;
    url: string;
    type: SniffedMediaType;
    mimeType: string;
    size: number | null;
    source: 'network' | 'dom';
    frameId?: number;
  }): DetectedMediaItem {
    let tabMap = this.detectedByTab.get(input.tabId);
    if (!tabMap) {
      tabMap = new Map();
      this.detectedByTab.set(input.tabId, tabMap);
    }

    const existing = tabMap.get(input.url);
    if (existing) {
      if (existing.frameId === undefined && input.frameId !== undefined) {
        existing.frameId = input.frameId;
      }
      return existing;
    }

    const id = createHash('sha1').update(`${input.tabId}:${input.url}`).digest('hex').slice(0, 12);
    const item: DetectedMediaItem = {
      id,
      tabId: input.tabId,
      url: input.url,
      type: input.type,
      mimeType: input.mimeType,
      size: input.size,
      source: input.source,
      filename: deriveFilename(input.url, input.type),
      detectedAt: Date.now(),
      ...(input.frameId !== undefined ? { frameId: input.frameId } : {})
    };

    tabMap.set(input.url, item);
    this.onDetected(item);
    return item;
  }
}
