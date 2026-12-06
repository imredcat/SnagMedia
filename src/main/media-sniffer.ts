import type { Session, WebContents } from 'electron';
import { createHash } from 'crypto';
import type { DetectedMediaItem, SniffedMediaType } from '../shared/types';

const STREAM_EXTS = ['.m3u8', '.mpd'];
const VIDEO_EXTS = ['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.flv'];
const AUDIO_EXTS = ['.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac', '.opus'];
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg', '.bmp'];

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
    const segment = parsed.pathname.split('/').filter(Boolean).pop();
    if (segment && segment.length <= 120) {
      return decodeURIComponent(segment);
    }
  } catch {
    // Fallback below
  }
  return `media-${type}-${Date.now()}`;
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

      const contentTypeHeader =
        details.responseHeaders?.['content-type']?.[0] ??
        details.responseHeaders?.['Content-Type']?.[0] ??
        '';
      const contentLengthHeader =
        details.responseHeaders?.['content-length']?.[0] ??
        details.responseHeaders?.['Content-Length']?.[0];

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
        source: 'network'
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

  async scanDom(tabId: string, webContents: WebContents): Promise<DetectedMediaItem[]> {
    const script = `(() => {
      const results = [];
      const seen = new Set();
      const push = (url, type, mime) => {
        if (!url || !url.startsWith('http') || seen.has(url)) return;
        seen.add(url);
        results.push({ url, type, mime });
      };

      document.querySelectorAll('video, video source').forEach((el) => {
        const src = el.currentSrc || el.src;
        if (src) push(src, src.includes('.m3u8') ? 'stream' : 'video', 'video/mp4');
      });

      document.querySelectorAll('audio, audio source').forEach((el) => {
        const src = el.currentSrc || el.src;
        if (src) push(src, 'audio', 'audio/mpeg');
      });

      document.querySelectorAll('img').forEach((img) => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w >= 48 && h >= 48) {
          push(img.currentSrc || img.src, 'image', 'image/unknown');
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

    const frames = webContents.mainFrame.framesInSubtree;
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
            source: 'dom'
          });
        }
      } catch {
        // Ignore frames that are not ready or restricted
      }
    }

    return this.getItems(tabId);
  }

  private recordItem(input: {
    tabId: string;
    url: string;
    type: SniffedMediaType;
    mimeType: string;
    size: number | null;
    source: 'network' | 'dom';
  }): void {
    let tabMap = this.detectedByTab.get(input.tabId);
    if (!tabMap) {
      tabMap = new Map();
      this.detectedByTab.set(input.tabId, tabMap);
    }

    if (tabMap.has(input.url)) {
      return;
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
      detectedAt: Date.now()
    };

    tabMap.set(input.url, item);
    this.onDetected(item);
  }
}
