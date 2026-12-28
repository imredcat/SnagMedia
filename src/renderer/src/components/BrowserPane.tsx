import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Plus,
  X,
  Trash2,
  Copy,
  Download,
  Music,
  Play,
  PanelRightClose,
  PanelRightOpen,
  Star,
  Bookmark,
  Disc,
  Square,
  CornerDownLeft,
  ClipboardPaste,
  Camera,
  MousePointerClick,
  Layers,
  Info
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowserTabInfo,
  DetectedMediaItem,
  DownloadTask,
  IframeInfo,
  PageConnectionInfo,
  SniffedMediaType
} from '@shared/types';
import type { AppMessages } from '../i18n';

type MediaFilter = 'all' | 'video' | 'audio' | 'image';

type RecordMode = 'idle' | 'armed' | 'recording' | 'saving';

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function BrowserPane({
  isActive,
  downloads,
  t,
  onPlayDownloaded,
  onRecordingSaved,
  onCaptureSaved
}: {
  isActive: boolean;
  downloads: DownloadTask[];
  t: AppMessages;
  onPlayDownloaded: (task: DownloadTask) => void;
  onRecordingSaved?: (filePath: string) => void;
  onCaptureSaved?: (filePath: string) => void;
}) {
  const [tabs, setTabs] = useState<BrowserTabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [mediaMap, setMediaMap] = useState<Record<string, DetectedMediaItem[]>>({});
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelMode, setPanelMode] = useState<'media' | 'iframes' | 'page-info'>('media');
  const [bookmarkSidebarOpen, setBookmarkSidebarOpen] = useState(false);
  const [pickerActive, setPickerActive] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [iframes, setIframes] = useState<IframeInfo[]>([]);
  const [loadingIframes, setLoadingIframes] = useState(false);
  const [selectedIframe, setSelectedIframe] = useState<IframeInfo | null>(null);
  const [iframeMedia, setIframeMedia] = useState<DetectedMediaItem[]>([]);
  const [iframeInfo, setIframeInfo] = useState<PageConnectionInfo | null>(null);
  const [loadingIframeMedia, setLoadingIframeMedia] = useState(false);
  const [pageInfo, setPageInfo] = useState<PageConnectionInfo | null>(null);
  const [loadingPageInfo, setLoadingPageInfo] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [startedId, setStartedId] = useState<string | null>(null);
  const [scanningDom, setScanningDom] = useState(false);
  const [captureMode, setCaptureMode] = useState<'idle' | 'selecting' | 'capturing'>('idle');
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
  const [recordMode, setRecordMode] = useState<RecordMode>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordNotice, setRecordNotice] = useState<string | null>(null);

  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const initializedRef = useRef(false);
  const activeTabTitleRef = useRef<string>('');
  const onCaptureSavedRef = useRef(onCaptureSaved);
  onCaptureSavedRef.current = onCaptureSaved;
  const onRecordingSavedRef = useRef(onRecordingSaved);
  onRecordingSavedRef.current = onRecordingSaved;
  const recordSessionRef = useRef<{
    timerId: number;
    unsubEvent: (() => void) | null;
    mode: RecordMode;
    startedAt: number;
    recordingTitle: string;
    stopping: boolean;
  } | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  // Subscribe to tab and media events from main process
  useEffect(() => {
    const unsubTabs = window.snagmedia.onTabsUpdated(({ tabs: nextTabs, activeTabId: nextId }) => {
      setTabs(nextTabs);
      setActiveTabId(nextId);
    });

    const unsubMedia = window.snagmedia.onMediaDetected((item) => {
      setMediaMap((prev) => {
        const list = prev[item.tabId] ?? [];
        if (list.some((existing) => existing.url === item.url)) {
          return prev;
        }
        return {
          ...prev,
          [item.tabId]: [item, ...list]
        };
      });
    });

    const unsubPicker = window.snagmedia.onPickerStateChanged(
      ({ tabId, active, pickedCount, pickedItems }) => {
        setPickerActive(active);
        if (!active && typeof pickedCount === 'number') {
          setPickerNotice(
            pickedCount > 0 ? t.browser.elementPickedCount(pickedCount) : t.browser.elementPickEmpty
          );
          setTimeout(() => setPickerNotice(null), 2500);
          if (pickedCount > 0) {
            if (pickedItems && pickedItems.length > 0) {
              setMediaMap((prev) => {
                const existing = prev[tabId] ?? [];
                const pickedUrls = new Set(pickedItems.map((item) => item.url));
                const rest = existing.filter((item) => !pickedUrls.has(item.url));
                return {
                  ...prev,
                  [tabId]: [...pickedItems, ...rest]
                };
              });
            }
            setPanelMode('media');
            setPanelOpen(true);
          }
        }
      }
    );

    const unsubCaptureState = window.snagmedia.onCaptureStateChanged(({ mode, error }) => {
      setCaptureMode(mode);
      if (error) {
        setCaptureNotice(error);
        setTimeout(() => setCaptureNotice(null), 3000);
      }
    });

    const unsubCaptureDone = window.snagmedia.onCaptureCompleted(({ filePath, filename }) => {
      setCaptureNotice(t.browser.captureSaved(filename));
      setTimeout(() => setCaptureNotice(null), 3000);
      onCaptureSavedRef.current?.(filePath);
    });

    return () => {
      unsubTabs();
      unsubMedia();
      unsubPicker();
      unsubCaptureState();
      unsubCaptureDone();
    };
  }, []);

  useEffect(() => {
    window.snagmedia.listBookmarks().then(setBookmarks).catch(() => {});
  }, []);

  // Create initial tab once when browser pane becomes active for the first time
  useEffect(() => {
    if (isActive && !initializedRef.current) {
      initializedRef.current = true;
      window.snagmedia.createTab();
    }
    window.snagmedia.setBrowserVisible(isActive);
  }, [isActive]);

  // Sync URL bar when switching tabs or navigating
  useEffect(() => {
    if (activeTab) {
      setUrlInput(activeTab.url);
      activeTabTitleRef.current = activeTab.title || '';
    }
  }, [activeTab?.id, activeTab?.url, activeTab?.title]);

  const cleanupRecordSession = () => {
    const session = recordSessionRef.current;
    if (!session) return;
    window.clearInterval(session.timerId);
    session.unsubEvent?.();
    recordSessionRef.current = null;
  };

  const finalizeNativeRecording = async () => {
    const session = recordSessionRef.current;
    if (!session || session.stopping) return;
    session.stopping = true;
    session.mode = 'saving';
    window.clearInterval(session.timerId);
    session.unsubEvent?.();
    session.unsubEvent = null;
    setRecordMode('saving');

    try {
      const saved = await window.snagmedia.stopNativeRecording(session.recordingTitle);
      if (saved.saved && saved.filePath) {
        setRecordNotice(t.browser.captureSaved(saved.filename));
        setTimeout(() => setRecordNotice(null), 3500);
        onRecordingSavedRef.current?.(saved.filePath);
      } else {
        setRecordNotice(t.browser.recordTooShort);
        setTimeout(() => setRecordNotice(null), 2500);
      }
    } catch (err) {
      setRecordNotice(t.browser.recordSaveFailed(err instanceof Error ? err.message : undefined));
      setTimeout(() => setRecordNotice(null), 3500);
    } finally {
      if (recordSessionRef.current === session) {
        recordSessionRef.current = null;
      }
      setRecordMode('idle');
      setRecordSeconds(0);
    }
  };

  const stopAutoRecorder = async () => {
    const session = recordSessionRef.current;
    if (!session) return;
    cleanupRecordSession();
    try {
      await window.snagmedia.cancelNativeRecording();
    } catch {
      // Ignore cancel error
    }
    setRecordMode('idle');
    setRecordSeconds(0);
  };

  useEffect(() => {
    return () => {
      const session = recordSessionRef.current;
      if (session) {
        cleanupRecordSession();
        window.snagmedia.cancelNativeRecording().catch(() => {});
      }
    };
  }, []);

  const handleToggleAutoRecord = async () => {
    if (!activeTabId) return;

    if (recordMode === 'armed') {
      await stopAutoRecorder();
      return;
    }

    if (recordMode === 'recording') {
      await finalizeNativeRecording();
      return;
    }

    if (recordMode === 'saving') return;

    try {
      const sessionState = {
        timerId: 0,
        unsubEvent: null as (() => void) | null,
        mode: 'armed' as RecordMode,
        startedAt: 0,
        recordingTitle: activeTabTitleRef.current,
        stopping: false
      };
      recordSessionRef.current = sessionState;

      sessionState.unsubEvent = window.snagmedia.onNativeRecordEvent((evt) => {
        if (recordSessionRef.current !== sessionState) return;
        if (evt.kind === 'auto-started' && sessionState.mode === 'armed') {
          sessionState.mode = 'recording';
          sessionState.startedAt = Date.now();
          sessionState.recordingTitle = activeTabTitleRef.current;
          setRecordMode('recording');
          setRecordSeconds(0);
        } else if (evt.kind === 'auto-stopped' && sessionState.mode === 'recording') {
          void finalizeNativeRecording();
        }
      });

      await window.snagmedia.startNativeRecording();
      setRecordMode('armed');
      setRecordSeconds(0);

      sessionState.timerId = window.setInterval(() => {
        if (recordSessionRef.current !== sessionState) return;
        if (sessionState.mode === 'recording') {
          setRecordSeconds(Math.floor((Date.now() - sessionState.startedAt) / 1000));
        }
      }, 250);
    } catch (err) {
      cleanupRecordSession();
      window.snagmedia.cancelNativeRecording().catch(() => {});
      setRecordMode('idle');
      setRecordSeconds(0);
      setRecordNotice(t.browser.recordStartFailed(err instanceof Error ? err.message : undefined));
      setTimeout(() => setRecordNotice(null), 3000);
    }
  };

  // Load existing detected media when switching tabs or navigating
  useEffect(() => {
    setPickerActive(false);
    setSelectedIframe(null);
    setIframeMedia([]);
    setIframeInfo(null);
    if (!activeTabId) {
      setIframes([]);
      setPageInfo(null);
      return;
    }
    window.snagmedia.getDetectedMedia(activeTabId).then((items) => {
      setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
    });
    if (panelOpen && panelMode === 'iframes') {
      void loadIframes(activeTabId);
    } else if (panelOpen && panelMode === 'page-info') {
      void loadPageInfo(activeTabId);
    }
  }, [activeTabId, activeTab?.url]);

  // Sync WebContentsView bounds with the host div
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;

    const updateBounds = () => {
      const rect = host.getBoundingClientRect();
      window.snagmedia.setBrowserBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      });
    };

    updateBounds();
    const observer = new ResizeObserver(updateBounds);
    observer.observe(host);
    window.addEventListener('resize', updateBounds);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [panelOpen, bookmarkSidebarOpen, isActive]);

  useEffect(() => {
    if (!activeTabId) return;
    tabRefs.current[activeTabId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId, tabs.length]);

  const currentMedia = activeTabId ? mediaMap[activeTabId] ?? [] : [];
  const filteredMedia = useMemo(() => {
    if (filter === 'all') return currentMedia;
    if (filter === 'video') {
      return currentMedia.filter(
        (m) => m.type === 'video' || m.type === 'stream' || m.type === 'page'
      );
    }
    return currentMedia.filter((m) => m.type === (filter as SniffedMediaType));
  }, [currentMedia, filter]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTabId || !urlInput.trim()) return;
    window.snagmedia.navigateTab(activeTabId, urlInput);
  };

  const handlePasteAndGo = async () => {
    if (!activeTabId) return;
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return;
      setUrlInput(text);
      window.snagmedia.navigateTab(activeTabId, text);
    } catch {
      // Ignore clipboard read error
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 1200);
  };

  const handleCopyUrl = (item: DetectedMediaItem) => handleCopyText(item.id, item.url);

  const handleDownloadMedia = async (item: DetectedMediaItem, audioOnly = false) => {
    await window.snagmedia.startDownload({
      url: item.url,
      filename: item.filename,
      mediaType: item.type,
      referer: activeTab?.url,
      engine: item.type === 'page' || item.type === 'stream' ? 'ytdlp' : undefined,
      audioOnly
    });
    setStartedId(item.id);
    setTimeout(() => setStartedId((curr) => (curr === item.id ? null : curr)), 1500);
  };

  const isBookmarked = Boolean(activeTab?.url && bookmarks.some((b) => b.url === activeTab.url));

  const handleToggleBookmark = async () => {
    if (!activeTab?.url) return;
    if (isBookmarked) {
      const next = await window.snagmedia.removeBookmark(activeTab.url);
      setBookmarks(next);
    } else {
      const next = await window.snagmedia.addBookmark(activeTab.title || activeTab.url, activeTab.url);
      setBookmarks(next);
    }
  };

  const handleDownloadCurrentPage = async () => {
    if (!activeTab?.url) return;
    await window.snagmedia.startDownload({
      url: activeTab.url,
      filename: activeTab.title || 'page-media',
      mediaType: 'page',
      engine: 'ytdlp'
    });
  };

  const handleScanDom = async () => {
    if (!activeTabId || scanningDom) return;
    setScanningDom(true);
    try {
      const items = await window.snagmedia.scanDomMedia(activeTabId);
      setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
    } finally {
      setScanningDom(false);
    }
  };

  const loadIframes = async (tabId: string) => {
    setLoadingIframes(true);
    try {
      const list = await window.snagmedia.listIframes(tabId);
      setIframes(list);
    } finally {
      setLoadingIframes(false);
    }
  };

  const handleToggleIframePanel = () => {
    if (panelOpen && panelMode === 'iframes') {
      setPanelOpen(false);
      return;
    }
    setPanelMode('iframes');
    setPanelOpen(true);
    setSelectedIframe(null);
    setIframeMedia([]);
    if (activeTabId) {
      void loadIframes(activeTabId);
    }
  };

  const handleToggleMediaPanel = () => {
    if (panelOpen && panelMode === 'media') {
      setPanelOpen(false);
      return;
    }
    setPanelMode('media');
    setPanelOpen(true);
  };

  const loadPageInfo = async (tabId: string) => {
    setLoadingPageInfo(true);
    try {
      const info = await window.snagmedia.getPageInfo(tabId);
      setPageInfo(info);
    } finally {
      setLoadingPageInfo(false);
    }
  };

  const handleTogglePageInfoPanel = () => {
    if (panelOpen && panelMode === 'page-info') {
      setPanelOpen(false);
      return;
    }
    setPanelMode('page-info');
    setPanelOpen(true);
    if (activeTabId) {
      void loadPageInfo(activeTabId);
    }
  };

  const handleSelectIframe = async (frame: IframeInfo) => {
    if (!activeTabId) return;
    setSelectedIframe(frame);
    setIframeInfo(null);
    setLoadingIframeMedia(true);
    try {
      const [items, info] = await Promise.all([
        window.snagmedia.scanIframeMedia(activeTabId, frame.frameId),
        window.snagmedia.getPageInfo(activeTabId, frame.frameId)
      ]);
      setIframeMedia(items);
      setIframeInfo(info);
    } finally {
      setLoadingIframeMedia(false);
    }
  };

  const renderConnectionInfo = (
    info: PageConnectionInfo | null,
    prefix: string,
    includeUrl: boolean
  ) => {
    if (!info) return null;
    const rows: Array<{ key: string; label: string; value: string }> = [
      ...(includeUrl ? [{ key: `${prefix}-url`, label: 'URL', value: info.url }] : []),
      { key: `${prefix}-ref`, label: t.browser.refererLabel, value: info.referer },
      { key: `${prefix}-cookie`, label: t.browser.cookieLabel(info.cookieCount), value: info.cookie }
    ];
    return (
      <div className="connection-info-list">
        {rows.map((row) => (
          <div key={row.key} className="connection-info-card">
            <div className="connection-info-head">
              <span className="connection-info-label">{row.label}</span>
              {row.value && (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => void handleCopyText(row.key, row.value)}
                >
                  <Copy size={11} />
                  <span>{copiedId === row.key ? t.browser.copied : t.browser.copyUrl}</span>
                </button>
              )}
            </div>
            <div className="connection-info-value" title={row.value || undefined}>
              {row.value || t.browser.noneLabel}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderMediaItem = (item: DetectedMediaItem) => {
    const task = downloads.find((d) => d.url === item.url);
    return (
      <div key={item.id} className="sniffer-item">
        <div className="sniffer-item-top">
          <span className={`badge badge-${item.type}`}>{item.type}</span>
          <span className="sniffer-filename" title={item.url}>
            {item.filename}
          </span>
        </div>
        <div className="sniffer-item-meta">
          <span>
            {item.source === 'dom' ? t.browser.sourceDom : t.browser.sourceNet} · {item.mimeType}
          </span>
          {item.size ? <span>{formatBytes(item.size)}</span> : null}
        </div>
        <div className="sniffer-item-actions">
          <button className="mini-btn" onClick={() => handleCopyUrl(item)}>
            <Copy size={12} />
            <span>{copiedId === item.id ? t.browser.copied : t.browser.copyUrl}</span>
          </button>

          {(item.type === 'video' || item.type === 'stream' || item.type === 'page') &&
            task?.status !== 'completed' && (
              <button
                className="mini-btn"
                disabled={task?.status === 'downloading'}
                onClick={() => handleDownloadMedia(item, true)}
              >
                <Music size={12} />
                <span>MP3</span>
              </button>
            )}

          {task?.status === 'completed' && task.filePath ? (
            <button
              className="mini-btn mini-btn-play"
              onClick={() => onPlayDownloaded(task)}
            >
              <Play size={12} />
              <span>{t.browser.playView}</span>
            </button>
          ) : (
            <button
              className="mini-btn mini-btn-primary"
              disabled={task?.status === 'downloading'}
              onClick={() => handleDownloadMedia(item)}
              title={task?.status === 'error' ? task.error : undefined}
            >
              <Download size={12} />
              <span>
                {task?.status === 'downloading'
                  ? task.progress > 0
                    ? `${task.progress}%`
                    : task.downloadedBytes > 0
                      ? formatBytes(task.downloadedBytes)
                      : '0%'
                  : startedId === item.id
                    ? t.browser.started
                    : t.browser.download}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (tabs.length === 0) return;
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === null) return;
    e.preventDefault();
    const targetTab = tabs[nextIndex];
    if (targetTab) {
      window.snagmedia.switchTab(targetTab.id);
      tabRefs.current[targetTab.id]?.focus();
    }
  };

  return (
    <section className="browser-pane">
      <div className="browser-tabbar">
        <div
          className="browser-tabs"
          role="tablist"
          aria-label={t.browser.tabsAria}
        >
          {tabs.map((tab, index) => {
            const isTabActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                className={`browser-tab-item ${isTabActive ? 'is-active' : ''}`}
              >
                <button
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  tabIndex={isTabActive ? 0 : -1}
                  className="browser-tab"
                  onClick={() => window.snagmedia.switchTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  title={tab.url}
                >
                  <span className="browser-tab-indicator" aria-hidden="true" />
                  <span className="browser-tab-title">
                    {tab.isLoading ? t.browser.loading : tab.title || t.browser.newTab}
                  </span>
                </button>
                <button
                  type="button"
                  className="browser-tab-close"
                  onClick={() => window.snagmedia.closeTab(tab.id)}
                  aria-label={t.browser.closeTabAria(tab.title || t.browser.newTab)}
                  title={t.browser.closeTabTitle}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => window.snagmedia.createTab()}
          aria-label={t.browser.newTabAria}
          title={t.browser.newTab}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="browser-navbar">
        <button
          type="button"
          className={`icon-btn ${bookmarkSidebarOpen ? 'bookmark-sidebar-toggle-active' : ''}`}
          aria-expanded={bookmarkSidebarOpen}
          aria-controls="bookmark-sidebar"
          aria-label={bookmarkSidebarOpen ? t.browser.bookmarkSidebarCloseAria : t.browser.bookmarkSidebarOpenAria}
          title={t.browser.bookmarkListTitle}
          onClick={() => setBookmarkSidebarOpen((v) => !v)}
        >
          <Bookmark size={14} fill={bookmarkSidebarOpen ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>

        <div className="nav-actions">
          <button
            type="button"
            className="icon-btn"
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTabId && window.snagmedia.goBack(activeTabId)}
            aria-label={t.browser.back}
            title={t.browser.back}
          >
            <ArrowLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTabId && window.snagmedia.goForward(activeTabId)}
            aria-label={t.browser.forward}
            title={t.browser.forward}
          >
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.reloadTab(activeTabId)}
            aria-label={t.browser.reload}
            title={t.browser.reload}
          >
            <RotateCw size={14} className={activeTab?.isLoading ? 'spin' : ''} aria-hidden="true" />
          </button>
        </div>

        <form className="url-form" onSubmit={handleNavigate}>
          <div className="url-input-group">
            <input
              type="text"
              className="url-input"
              aria-label={t.browser.urlPlaceholder}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={t.browser.urlPlaceholder}
            />
            <button
              type="button"
              className={`url-bookmark-btn ${panelOpen && panelMode === 'page-info' ? 'bookmark-btn-active' : ''}`}
              disabled={!activeTab?.url}
              onClick={handleTogglePageInfoPanel}
              aria-pressed={panelOpen && panelMode === 'page-info'}
              aria-label={t.browser.pageInfoBtnTitle}
              title={t.browser.pageInfoBtnTitle}
            >
              <Info size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`url-bookmark-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`}
              disabled={!activeTab?.url}
              onClick={handleToggleBookmark}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? t.browser.bookmarkRemove : t.browser.bookmarkAdd}
              title={isBookmarked ? t.browser.bookmarkRemove : t.browser.bookmarkAdd}
            >
              <Star size={14} fill={isBookmarked ? '#facc15' : 'none'} aria-hidden="true" />
            </button>
          </div>
        </form>

        <button
          type="button"
          className="text-btn"
          disabled={!activeTabId || !urlInput.trim()}
          onClick={() => activeTabId && urlInput.trim() && window.snagmedia.navigateTab(activeTabId, urlInput)}
        >
          <CornerDownLeft size={13} aria-hidden="true" />
          <span>{t.browser.go}</span>
        </button>
        <button
          type="button"
          className="text-btn"
          disabled={!activeTabId}
          onClick={handlePasteAndGo}
        >
          <ClipboardPaste size={13} aria-hidden="true" />
          <span>{t.browser.pasteGo}</span>
        </button>

        <div className="nav-actions">
          <button
            type="button"
            className={`text-btn ${
              recordMode === 'recording'
                ? 'record-btn-recording'
                : recordMode === 'armed'
                  ? 'record-btn-armed'
                  : ''
            }`}
            disabled={!activeTabId || recordMode === 'saving'}
            onClick={handleToggleAutoRecord}
            aria-pressed={recordMode !== 'idle'}
            title={t.browser.autoRecordHint}
          >
            {recordMode === 'recording' ? (
              <Square size={12} fill="currentColor" aria-hidden="true" />
            ) : (
              <Disc size={14} className={recordMode === 'armed' ? 'spin' : ''} aria-hidden="true" />
            )}
            <span>
              {recordNotice ??
                (recordMode === 'recording'
                  ? t.browser.recordActive(formatDuration(recordSeconds))
                  : recordMode === 'armed'
                    ? t.browser.recordArmed
                    : recordMode === 'saving'
                      ? t.browser.recordSaving
                      : t.browser.autoRecord)}
            </span>
          </button>
          <button
            type="button"
            className={`text-btn ${pickerActive ? 'text-btn-active' : ''}`}
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.setElementPicker(activeTabId, !pickerActive)}
            title={t.browser.elementPickTitle}
          >
            <MousePointerClick size={14} aria-hidden="true" />
            <span>
              {pickerNotice ?? (pickerActive ? t.browser.elementPicking : t.browser.elementPick)}
            </span>
          </button>
          <button
            className="text-btn"
            disabled={!activeTab?.url}
            onClick={handleDownloadCurrentPage}
          >
            <Download size={14} />
            <span>{t.browser.pageExtract}</span>
          </button>
          <button
            type="button"
            className={`text-btn ${panelOpen && panelMode === 'iframes' ? 'text-btn-active' : ''}`}
            disabled={!activeTabId}
            onClick={handleToggleIframePanel}
          >
            <Layers size={14} aria-hidden="true" />
            <span>{t.browser.iframeListBtn}</span>
          </button>
          <button
            type="button"
            className={`text-btn ${captureMode !== 'idle' ? 'text-btn-active' : ''}`}
            disabled={!activeTabId || captureMode === 'capturing'}
            onClick={() =>
              activeTabId &&
              window.snagmedia.showCaptureMenu(activeTabId, {
                fullPage: t.browser.captureFull,
                area: t.browser.captureArea
              })
            }
          >
            <Camera size={14} aria-hidden="true" />
            <span>
              {captureNotice
                ? captureNotice
                : captureMode === 'selecting'
                  ? t.browser.captureSelecting
                  : captureMode === 'capturing'
                    ? t.browser.capturing
                    : t.browser.capture}
            </span>
          </button>
          <button
            className={`text-btn ${panelOpen && panelMode === 'media' ? 'text-btn-active' : ''}`}
            onClick={handleToggleMediaPanel}
          >
            {panelOpen && panelMode === 'media' ? (
              <PanelRightClose size={14} />
            ) : (
              <PanelRightOpen size={14} />
            )}
            <span>{t.browser.mediaBtn(currentMedia.length)}</span>
          </button>
        </div>
      </div>

      <div className="browser-body">
        {bookmarkSidebarOpen && (
          <aside
            id="bookmark-sidebar"
            className="bookmark-sidebar"
            aria-label={t.browser.bookmarkSidebarAria}
          >
            <div className="bookmark-sidebar-header">
              <h2 className="bookmark-sidebar-title">
                <Bookmark size={14} aria-hidden="true" />
                <span>{t.browser.bookmarksTitle(bookmarks.length)}</span>
              </h2>
              <button
                type="button"
                className="icon-btn bookmark-sidebar-close"
                onClick={() => setBookmarkSidebarOpen(false)}
                aria-label={t.browser.bookmarkSidebarCloseAria}
                title={t.browser.close}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            {bookmarks.length > 0 ? (
              <ul className="bookmark-sidebar-list" role="list">
                {bookmarks.map((bm) => (
                  <li key={bm.id} className="bookmark-sidebar-item">
                    <button
                      type="button"
                      className="bookmark-sidebar-link"
                      onClick={() => {
                        if (activeTabId) {
                          window.snagmedia.navigateTab(activeTabId, bm.url);
                        } else {
                          window.snagmedia.createTab(bm.url);
                        }
                      }}
                      title={bm.url}
                    >
                      <Star size={12} color="#facc15" fill="#facc15" aria-hidden="true" />
                      <span className="bookmark-sidebar-text">
                        <span className="bookmark-sidebar-name">{bm.title}</span>
                        <span className="bookmark-sidebar-url">{bm.url}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="bookmark-sidebar-delete"
                      onClick={async () => {
                        setBookmarks(await window.snagmedia.removeBookmark(bm.id));
                      }}
                      aria-label={t.browser.deleteBookmarkAria(bm.title)}
                      title={t.browser.deleteBookmarkTitle}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state bookmark-sidebar-empty" style={{ whiteSpace: 'pre-line' }}>
                {t.browser.emptyBookmarks}
              </div>
            )}
          </aside>
        )}

        <div ref={viewportHostRef} className="browser-viewport-host">
          {tabs.length === 0 && (
            <div className="empty-state">{t.browser.emptyTabs}</div>
          )}
        </div>

        {panelOpen && panelMode === 'media' && (
          <aside className="sniffer-panel">
            <div className="sniffer-header">
              <div className="sniffer-filters">
                {(
                  [
                    ['all', t.browser.filters.all],
                    ['video', t.browser.filters.video],
                    ['audio', t.browser.filters.audio],
                    ['image', t.browser.filters.image]
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={filter === key ? 'active' : ''}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="sniffer-header-actions">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!activeTabId || scanningDom}
                  onClick={handleScanDom}
                  title={t.browser.scanRefreshTitle}
                  aria-label={t.browser.scanRefreshTitle}
                >
                  <RotateCw size={13} className={scanningDom ? 'spin' : ''} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!activeTabId || currentMedia.length === 0}
                  onClick={() => {
                    if (!activeTabId) return;
                    window.snagmedia.clearDetectedMedia(activeTabId);
                    setMediaMap((prev) => ({ ...prev, [activeTabId]: [] }));
                  }}
                  title={t.browser.clearListTitle}
                  aria-label={t.browser.clearListTitle}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="sniffer-list">
              {filteredMedia.map(renderMediaItem)}
              {filteredMedia.length === 0 && (
                <div className="empty-state" style={{ whiteSpace: 'pre-line' }}>
                  {t.browser.emptyMedia}
                </div>
              )}
            </div>
          </aside>
        )}

        {panelOpen && panelMode === 'iframes' && (
          <aside className="sniffer-panel">
            {selectedIframe === null ? (
              <>
                <div className="sniffer-header">
                  <span className="iframe-panel-title">
                    {t.browser.iframeListTitle(iframes.length)}
                  </span>
                  <div className="sniffer-header-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={!activeTabId || loadingIframes}
                      onClick={() => activeTabId && void loadIframes(activeTabId)}
                      title={t.browser.iframeRefreshTitle}
                      aria-label={t.browser.iframeRefreshTitle}
                    >
                      <RotateCw
                        size={13}
                        className={loadingIframes ? 'spin' : ''}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                <div className="sniffer-list">
                  {iframes.map((frame) => {
                    let hostLabel = frame.url;
                    try {
                      if (frame.url) hostLabel = new URL(frame.url).hostname || frame.url;
                    } catch {
                      // Keep raw url
                    }
                    const displayTitle = frame.title || frame.name || hostLabel || 'iframe';
                    const copyKey = `iframe-${frame.frameId}`;
                    return (
                      <div key={frame.frameId} className="iframe-item">
                        <button
                          type="button"
                          className="iframe-item-select"
                          onClick={() => void handleSelectIframe(frame)}
                          title={frame.url}
                        >
                          <div className="iframe-item-top">
                            <span className="iframe-item-title">{displayTitle}</span>
                            {typeof frame.mediaCount === 'number' && (
                              <span className="iframe-item-badge">
                                {t.browser.iframeMediaCount(frame.mediaCount)}
                              </span>
                            )}
                          </div>
                          <span className="iframe-item-url">{frame.url || 'about:blank'}</span>
                        </button>
                        {frame.url && (
                          <div className="iframe-item-actions">
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => void handleCopyText(copyKey, frame.url)}
                              title={frame.url}
                            >
                              <Copy size={12} />
                              <span>{copiedId === copyKey ? t.browser.copied : t.browser.copyUrl}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!loadingIframes && iframes.length === 0 && (
                    <div className="empty-state">{t.browser.iframeEmpty}</div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="sniffer-header">
                  <button
                    type="button"
                    className="iframe-back-btn"
                    onClick={() => {
                      setSelectedIframe(null);
                      setIframeMedia([]);
                      setIframeInfo(null);
                    }}
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                    <span>{t.browser.iframeBackToList}</span>
                  </button>
                  <div className="sniffer-header-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={!activeTabId || loadingIframeMedia}
                      onClick={() => void handleSelectIframe(selectedIframe)}
                      title={t.browser.scanRefreshTitle}
                      aria-label={t.browser.scanRefreshTitle}
                    >
                      <RotateCw
                        size={13}
                        className={loadingIframeMedia ? 'spin' : ''}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
                <div className="iframe-selected-banner" title={selectedIframe.url}>
                  <span className="iframe-selected-banner-text">
                    {selectedIframe.title || selectedIframe.name || selectedIframe.url || 'iframe'}
                  </span>
                  {selectedIframe.url && (
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() =>
                        void handleCopyText(`iframe-sel-${selectedIframe.frameId}`, selectedIframe.url)
                      }
                      title={selectedIframe.url}
                    >
                      <Copy size={12} />
                      <span>
                        {copiedId === `iframe-sel-${selectedIframe.frameId}`
                          ? t.browser.copied
                          : t.browser.copyUrl}
                      </span>
                    </button>
                  )}
                </div>

                <div className="sniffer-list">
                  {renderConnectionInfo(iframeInfo, `iframe-${selectedIframe.frameId}`, false)}
                  {iframeMedia.map(renderMediaItem)}
                  {!loadingIframeMedia && iframeMedia.length === 0 && (
                    <div className="empty-state">{t.browser.iframeEmptyMedia}</div>
                  )}
                </div>
              </>
            )}
          </aside>
        )}

        {panelOpen && panelMode === 'page-info' && (
          <aside className="sniffer-panel">
            <div className="sniffer-header">
              <span className="iframe-panel-title">{t.browser.pageInfoTitle}</span>
              <div className="sniffer-header-actions">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!activeTabId || loadingPageInfo}
                  onClick={() => activeTabId && void loadPageInfo(activeTabId)}
                  title={t.browser.scanRefreshTitle}
                  aria-label={t.browser.scanRefreshTitle}
                >
                  <RotateCw
                    size={13}
                    className={loadingPageInfo ? 'spin' : ''}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
            <div className="sniffer-list">
              {renderConnectionInfo(pageInfo, 'page-info', true)}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
