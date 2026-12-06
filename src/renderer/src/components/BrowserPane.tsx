import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Plus,
  X,
  ScanSearch,
  Trash2,
  Copy,
  Download,
  Music,
  Play,
  PanelRightClose,
  PanelRightOpen,
  MousePointerClick,
  Star
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowserTabInfo,
  DetectedMediaItem,
  DownloadTask,
  SniffedMediaType
} from '@shared/types';

type MediaFilter = 'all' | 'video' | 'audio' | 'image';

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function BrowserPane({
  isActive,
  downloads,
  onPlayDownloaded
}: {
  isActive: boolean;
  downloads: DownloadTask[];
  onPlayDownloaded: (task: DownloadTask) => void;
}) {
  const [tabs, setTabs] = useState<BrowserTabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [mediaMap, setMediaMap] = useState<Record<string, DetectedMediaItem[]>>({});
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [pickerActive, setPickerActive] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [startedId, setStartedId] = useState<string | null>(null);

  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);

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

    const unsubPicker = window.snagmedia.onPickerStateChanged(({ active, pickedCount }) => {
      setPickerActive(active);
      if (!active && typeof pickedCount === 'number' && pickedCount > 0) {
        setPickerNotice(`${pickedCount}개 미디어 다운로드 시작`);
        setTimeout(() => setPickerNotice(null), 2500);
      }
    });

    return () => {
      unsubTabs();
      unsubMedia();
      unsubPicker();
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
    }
  }, [activeTab?.id, activeTab?.url]);

  // Load existing detected media when switching tabs
  useEffect(() => {
    if (!activeTabId) return;
    window.snagmedia.getDetectedMedia(activeTabId).then((items) => {
      setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
    });
  }, [activeTabId]);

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
  }, [panelOpen, isActive, bookmarks.length]);

  const currentMedia = activeTabId ? mediaMap[activeTabId] ?? [] : [];
  const filteredMedia = useMemo(() => {
    if (filter === 'all') return currentMedia;
    if (filter === 'video') {
      return currentMedia.filter((m) => m.type === 'video' || m.type === 'stream');
    }
    return currentMedia.filter((m) => m.type === (filter as SniffedMediaType));
  }, [currentMedia, filter]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTabId || !urlInput.trim()) return;
    window.snagmedia.navigateTab(activeTabId, urlInput);
  };

  const handleCopyUrl = async (item: DetectedMediaItem) => {
    await navigator.clipboard.writeText(item.url);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 1200);
  };

  const handleDownloadMedia = async (item: DetectedMediaItem, audioOnly = false) => {
    await window.snagmedia.startDownload({
      url: item.url,
      filename: item.filename,
      mediaType: item.type,
      referer: activeTab?.url,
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

  return (
    <section className="browser-pane">
      <div className="browser-tabbar">
        <div className="browser-tabs">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`browser-tab ${tab.id === activeTabId ? 'active' : ''}`}
              onClick={() => window.snagmedia.switchTab(tab.id)}
              title={tab.url}
            >
              <span className="browser-tab-title">
                {tab.isLoading ? '로딩 중...' : tab.title || '새 탭'}
              </span>
              <button
                className="browser-tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  window.snagmedia.closeTab(tab.id);
                }}
                title="탭 닫기"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          className="icon-btn"
          onClick={() => window.snagmedia.createTab()}
          title="새 탭"
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="browser-navbar">
        <div className="nav-actions">
          <button
            className="icon-btn"
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTabId && window.snagmedia.goBack(activeTabId)}
            title="뒤로"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            className="icon-btn"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTabId && window.snagmedia.goForward(activeTabId)}
            title="앞으로"
          >
            <ArrowRight size={14} />
          </button>
          <button
            className="icon-btn"
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.reloadTab(activeTabId)}
            title="새로고침"
          >
            <RotateCw size={14} className={activeTab?.isLoading ? 'spin' : ''} />
          </button>
        </div>

        <form className="url-form" onSubmit={handleNavigate}>
          <input
            type="text"
            className="url-input"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="URL을 입력하거나 검색어를 입력하세요..."
          />
        </form>

        <button
          className={`icon-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`}
          disabled={!activeTab?.url}
          onClick={handleToggleBookmark}
          title={isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가'}
        >
          <Star size={14} fill={isBookmarked ? '#facc15' : 'none'} />
        </button>

        <div className="nav-actions">
          <button
            className={`text-btn ${pickerActive ? 'text-btn-active' : ''}`}
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.setElementPicker(activeTabId, !pickerActive)}
            title="웹페이지 영역을 마우스로 선택해 이미지/동영상/음원 추출 (ESC 취소)"
          >
            <MousePointerClick size={14} />
            <span>{pickerNotice ?? (pickerActive ? '선택 중 (ESC)' : '지정 추출')}</span>
          </button>
          <button
            className="text-btn"
            disabled={!activeTab?.url}
            onClick={handleDownloadCurrentPage}
            title="현재 페이지에서 yt-dlp로 영상/오디오 추출 다운로드"
          >
            <Download size={14} />
            <span>페이지 추출</span>
          </button>
          <button
            className="text-btn"
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.scanDomMedia(activeTabId)}
            title="페이지 내 이미지/비디오 요소 직접 스캔"
          >
            <ScanSearch size={14} />
            <span>DOM 스캔</span>
          </button>
          <button
            className={`text-btn ${panelOpen ? 'text-btn-active' : ''}`}
            onClick={() => setPanelOpen((v) => !v)}
            title="감지된 미디어 패널 토글"
          >
            {panelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            <span>미디어 ({currentMedia.length})</span>
          </button>
        </div>
      </div>

      {bookmarks.length > 0 && (
        <div className="bookmark-bar">
          {bookmarks.map((bm) => (
            <div
              key={bm.id}
              className="bookmark-chip"
              onClick={() => activeTabId && window.snagmedia.navigateTab(activeTabId, bm.url)}
              title={bm.url}
            >
              <Star size={11} color="#facc15" fill="#facc15" />
              <span>{bm.title}</span>
              <button
                className="bookmark-remove"
                onClick={async (e) => {
                  e.stopPropagation();
                  setBookmarks(await window.snagmedia.removeBookmark(bm.id));
                }}
                title="즐겨찾기 삭제"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="browser-body">
        <div ref={viewportHostRef} className="browser-viewport-host">
          {tabs.length === 0 && (
            <div className="empty-state">새 탭(+)을 눌러 웹 탐색을 시작하세요.</div>
          )}
        </div>

        {panelOpen && (
          <aside className="sniffer-panel">
            <div className="sniffer-header">
              <div className="sniffer-filters">
                {(
                  [
                    ['all', '전체'],
                    ['video', '비디오'],
                    ['audio', '오디오'],
                    ['image', '이미지']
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
              <button
                className="icon-btn"
                disabled={!activeTabId || currentMedia.length === 0}
                onClick={() => {
                  if (!activeTabId) return;
                  window.snagmedia.clearDetectedMedia(activeTabId);
                  setMediaMap((prev) => ({ ...prev, [activeTabId]: [] }));
                }}
                title="목록 비우기"
              >
                <Trash2 size={13} />
              </button>
            </div>

            <div className="sniffer-list">
              {filteredMedia.map((item) => {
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
                      <span>{item.mimeType}</span>
                      {item.size ? <span>{formatBytes(item.size)}</span> : null}
                    </div>
                    <div className="sniffer-item-actions">
                      <button
                        className="mini-btn"
                        onClick={() => handleCopyUrl(item)}
                        title="URL 복사"
                      >
                        <Copy size={12} />
                        <span>{copiedId === item.id ? '복사됨' : 'URL'}</span>
                      </button>

                      {(item.type === 'video' || item.type === 'stream') &&
                        task?.status !== 'completed' && (
                          <button
                            className="mini-btn"
                            title="음원(MP3)만 추출 다운로드"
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
                          title="다운로드된 파일 바로 재생/보기"
                          onClick={() => onPlayDownloaded(task)}
                        >
                          <Play size={12} />
                          <span>재생 / 보기</span>
                        </button>
                      ) : (
                        <button
                          className="mini-btn mini-btn-primary"
                          title="다운로드 시작"
                          disabled={task?.status === 'downloading'}
                          onClick={() => handleDownloadMedia(item)}
                        >
                          <Download size={12} />
                          <span>
                            {task?.status === 'downloading'
                              ? `${task.progress}%`
                              : startedId === item.id
                                ? '시작됨'
                                : '다운로드'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredMedia.length === 0 && (
                <div className="empty-state">
                  감지된 미디어가 없습니다.
                  <br />
                  페이지를 탐색하거나 [DOM 스캔]을 눌러보세요.
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
