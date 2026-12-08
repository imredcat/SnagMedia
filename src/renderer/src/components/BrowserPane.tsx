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
  MousePointerClick,
  Star,
  Bookmark,
  Disc,
  Square,
  CornerDownLeft,
  ClipboardPaste,
  Camera
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowserTabInfo,
  DetectedMediaItem,
  DownloadTask,
  SniffedMediaType
} from '@shared/types';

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
  onPlayDownloaded,
  onRecordingSaved,
  onCaptureSaved
}: {
  isActive: boolean;
  downloads: DownloadTask[];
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
  const [bookmarkSidebarOpen, setBookmarkSidebarOpen] = useState(false);
  const [pickerActive, setPickerActive] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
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
  const recordSessionRef = useRef<{
    stream: MediaStream;
    audioCtx: AudioContext;
    timerId: number;
    recorder: MediaRecorder | null;
    chunks: Blob[];
    keepArmed: boolean;
    mode: RecordMode;
    startedAt: number;
    soundSince: number | null;
    silenceSince: number | null;
    recordingTitle: string;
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

    const unsubPicker = window.snagmedia.onPickerStateChanged(({ active, pickedCount }) => {
      setPickerActive(active);
      if (!active && typeof pickedCount === 'number') {
        setPickerNotice(
          pickedCount > 0 ? `${pickedCount}개 미디어 다운로드 시작` : '미디어 없음'
        );
        setTimeout(() => setPickerNotice(null), 2500);
      }
    });

    const unsubCaptureState = window.snagmedia.onCaptureStateChanged(({ mode, error }) => {
      setCaptureMode(mode);
      if (error) {
        setCaptureNotice(error);
        setTimeout(() => setCaptureNotice(null), 3000);
      }
    });

    const unsubCaptureDone = window.snagmedia.onCaptureCompleted(({ filePath, filename }) => {
      setCaptureNotice(`저장됨: ${filename}`);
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

  const stopAutoRecorder = () => {
    const session = recordSessionRef.current;
    if (!session) return;
    session.keepArmed = false;
    window.clearInterval(session.timerId);
    if (session.recorder && session.recorder.state !== 'inactive') {
      session.recorder.stop();
    } else {
      session.stream.getTracks().forEach((t) => t.stop());
      session.audioCtx.close().catch(() => {});
      recordSessionRef.current = null;
      setRecordMode('idle');
      setRecordSeconds(0);
    }
  };

  useEffect(() => {
    return () => {
      const session = recordSessionRef.current;
      if (session) {
        session.keepArmed = false;
        window.clearInterval(session.timerId);
        if (session.recorder && session.recorder.state !== 'inactive') {
          session.recorder.stop();
        }
        session.stream.getTracks().forEach((t) => t.stop());
        session.audioCtx.close().catch(() => {});
        recordSessionRef.current = null;
      }
    };
  }, []);

  const handleToggleAutoRecord = async () => {
    if (!activeTabId) return;

    if (recordMode === 'armed') {
      stopAutoRecorder();
      return;
    }

    if (recordMode === 'recording') {
      const session = recordSessionRef.current;
      if (session?.recorder && session.recorder.state !== 'inactive') {
        session.keepArmed = false;
        session.recorder.stop();
      }
      return;
    }

    if (recordMode === 'saving') return;

    try {
      const prepared = await window.snagmedia.prepareAudioCapture(activeTabId);
      if (!prepared) {
        setRecordNotice('녹음할 탭을 찾을 수 없습니다');
        setTimeout(() => setRecordNotice(null), 2500);
        return;
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });
      // Stop video track immediately; only audio track is needed
      stream.getVideoTracks().forEach((t) => t.stop());

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setRecordNotice('탭 오디오 트랙을 가져오지 못했습니다');
        setTimeout(() => setRecordNotice(null), 2500);
        return;
      }

      const audioStream = new MediaStream(audioTracks);
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(audioStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      const pcm = new Float32Array(analyser.fftSize);
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      const sessionState = {
        stream: audioStream,
        audioCtx,
        timerId: 0,
        recorder: null as MediaRecorder | null,
        chunks: [] as Blob[],
        keepArmed: true,
        mode: 'armed' as RecordMode,
        startedAt: 0,
        soundSince: null as number | null,
        silenceSince: null as number | null,
        recordingTitle: ''
      };
      recordSessionRef.current = sessionState;
      setRecordMode('armed');
      setRecordSeconds(0);

      const startRecordingSegment = () => {
        if (sessionState.mode !== 'armed') return;
        sessionState.chunks = [];
        sessionState.mode = 'recording';
        sessionState.startedAt = Date.now();
        sessionState.silenceSince = null;
        sessionState.recordingTitle = activeTabTitleRef.current;
        setRecordMode('recording');
        setRecordSeconds(0);

        const recorder = new MediaRecorder(audioStream, { mimeType });
        sessionState.recorder = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) {
            sessionState.chunks.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const durationMs = Date.now() - sessionState.startedAt;
          const recordedChunks = sessionState.chunks;
          sessionState.chunks = [];
          sessionState.recorder = null;

          if (durationMs >= 1500 && recordedChunks.length > 0) {
            sessionState.mode = 'saving';
            setRecordMode('saving');
            try {
              const blob = new Blob(recordedChunks, { type: mimeType });
              const bytes = new Uint8Array(await blob.arrayBuffer());
              const saved = await window.snagmedia.saveRecordedAudio(
                bytes,
                sessionState.recordingTitle
              );
              setRecordNotice(`저장됨: ${saved.filename}`);
              setTimeout(() => setRecordNotice(null), 3500);
              if (onRecordingSaved) {
                sessionState.keepArmed = false;
                onRecordingSaved(saved.filePath);
              }
            } catch (err) {
              setRecordNotice(
                err instanceof Error ? `저장 실패: ${err.message}` : 'MP3 저장 실패'
              );
              setTimeout(() => setRecordNotice(null), 3500);
            }
          }

          if (sessionState.keepArmed && recordSessionRef.current === sessionState) {
            sessionState.mode = 'armed';
            sessionState.soundSince = null;
            sessionState.silenceSince = null;
            setRecordMode('armed');
            setRecordSeconds(0);
          } else {
            window.clearInterval(sessionState.timerId);
            audioStream.getTracks().forEach((t) => t.stop());
            audioCtx.close().catch(() => {});
            if (recordSessionRef.current === sessionState) {
              recordSessionRef.current = null;
            }
            setRecordMode('idle');
            setRecordSeconds(0);
          }
        };

        recorder.start(250);
      };

      const START_RMS = 0.008;
      const START_HOLD_MS = 250;
      const SILENCE_STOP_MS = 2500;

      sessionState.timerId = window.setInterval(() => {
        analyser.getFloatTimeDomainData(pcm);
        let sum = 0;
        for (let i = 0; i < pcm.length; i++) {
          sum += pcm[i] * pcm[i];
        }
        const rms = Math.sqrt(sum / pcm.length);
        const now = Date.now();

        if (sessionState.mode === 'armed') {
          if (rms >= START_RMS) {
            if (sessionState.soundSince === null) sessionState.soundSince = now;
            if (now - sessionState.soundSince >= START_HOLD_MS) {
              startRecordingSegment();
            }
          } else {
            sessionState.soundSince = null;
          }
        } else if (sessionState.mode === 'recording') {
          setRecordSeconds(Math.floor((now - sessionState.startedAt) / 1000));
          if (rms < START_RMS) {
            if (sessionState.silenceSince === null) sessionState.silenceSince = now;
            if (now - sessionState.silenceSince >= SILENCE_STOP_MS) {
              sessionState.recorder?.stop();
            }
          } else {
            sessionState.silenceSince = null;
          }
        }
      }, 100);
    } catch (err) {
      setRecordMode('idle');
      setRecordNotice(err instanceof Error ? `녹음 시작 실패: ${err.message}` : '녹음 시작 실패');
      setTimeout(() => setRecordNotice(null), 3000);
    }
  };

  // Load existing detected media when switching tabs or navigating
  useEffect(() => {
    if (!activeTabId) return;
    window.snagmedia.getDetectedMedia(activeTabId).then((items) => {
      setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
    });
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
      return currentMedia.filter((m) => m.type === 'video' || m.type === 'stream');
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
          aria-label="브라우저 탭"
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
                    {tab.isLoading ? '로딩 중...' : tab.title || '새 탭'}
                  </span>
                </button>
                <button
                  type="button"
                  className="browser-tab-close"
                  onClick={() => window.snagmedia.closeTab(tab.id)}
                  aria-label={`${tab.title || '새 탭'} 탭 닫기`}
                  title="탭 닫기"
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
          aria-label="새 탭 열기"
          title="새 탭"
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
          aria-label={bookmarkSidebarOpen ? '북마크 사이드바 닫기' : '북마크 사이드바 열기'}
          title="북마크 목록"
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
            aria-label="뒤로 가기"
            title="뒤로"
          >
            <ArrowLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTabId && window.snagmedia.goForward(activeTabId)}
            aria-label="앞으로 가기"
            title="앞으로"
          >
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!activeTabId}
            onClick={() => activeTabId && window.snagmedia.reloadTab(activeTabId)}
            aria-label="새로고침"
            title="새로고침"
          >
            <RotateCw size={14} className={activeTab?.isLoading ? 'spin' : ''} aria-hidden="true" />
          </button>
        </div>

        <form className="url-form" onSubmit={handleNavigate}>
          <div className="url-input-group">
            <input
              type="text"
              className="url-input"
              aria-label="주소 또는 검색어 입력"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="URL을 입력하거나 검색어를 입력하세요..."
            />
            <button
              type="button"
              className={`url-bookmark-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`}
              disabled={!activeTab?.url}
              onClick={handleToggleBookmark}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가'}
              title={isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가'}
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
          title="입력한 주소로 이동"
        >
          <CornerDownLeft size={13} aria-hidden="true" />
          <span>이동</span>
        </button>
        <button
          type="button"
          className="text-btn"
          disabled={!activeTabId}
          onClick={handlePasteAndGo}
          title="클립보드의 URL을 붙여넣고 바로 이동"
        >
          <ClipboardPaste size={13} aria-hidden="true" />
          <span>붙여넣기 이동</span>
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
            title="노래가 시작되면 자동으로 녹음을 시작하고 끝나면 MP3로 저장합니다"
          >
            {recordMode === 'recording' ? (
              <Square size={12} fill="currentColor" aria-hidden="true" />
            ) : (
              <Disc size={14} className={recordMode === 'armed' ? 'spin' : ''} aria-hidden="true" />
            )}
            <span>
              {recordNotice ??
                (recordMode === 'recording'
                  ? `녹음 중 ${formatDuration(recordSeconds)}`
                  : recordMode === 'armed'
                    ? '소리 대기 중'
                    : recordMode === 'saving'
                      ? 'MP3 저장 중...'
                      : '자동 녹음')}
            </span>
          </button>
          <button
            type="button"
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
            title="현재 페이지에서 영상·오디오 추출 다운로드"
          >
            <Download size={14} />
            <span>페이지 추출</span>
          </button>
          <button
            type="button"
            className={`text-btn ${captureMode !== 'idle' ? 'text-btn-active' : ''}`}
            disabled={!activeTabId || captureMode === 'capturing'}
            onClick={() => activeTabId && window.snagmedia.showCaptureMenu(activeTabId)}
            title={captureNotice ?? '웹페이지 전체 또는 선택 영역을 이미지로 캡쳐'}
          >
            <Camera size={14} aria-hidden="true" />
            <span>
              {captureNotice
                ? captureNotice
                : captureMode === 'selecting'
                  ? '영역 선택 중'
                  : captureMode === 'capturing'
                    ? '캡쳐 중...'
                    : '화면 캡쳐'}
            </span>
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

      <div className="browser-body">
        {bookmarkSidebarOpen && (
          <aside
            id="bookmark-sidebar"
            className="bookmark-sidebar"
            aria-label="북마크 사이드바"
          >
            <div className="bookmark-sidebar-header">
              <h2 className="bookmark-sidebar-title">
                <Bookmark size={14} aria-hidden="true" />
                <span>북마크 ({bookmarks.length})</span>
              </h2>
              <button
                type="button"
                className="icon-btn bookmark-sidebar-close"
                onClick={() => setBookmarkSidebarOpen(false)}
                aria-label="북마크 사이드바 닫기"
                title="닫기"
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
                      aria-label={`${bm.title} 북마크 삭제`}
                      title="북마크 삭제"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state bookmark-sidebar-empty">
                저장된 북마크가 없습니다.
                <br />
                주소표시줄 오른쪽의 별 아이콘을 눌러 추가하세요.
              </div>
            )}
          </aside>
        )}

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
              <div className="sniffer-header-actions">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!activeTabId || scanningDom}
                  onClick={handleScanDom}
                  title="화면 스캔 (현재 페이지 미디어 새로고침)"
                  aria-label="화면 스캔"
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
                  title="목록 비우기"
                  aria-label="목록 비우기"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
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
                      <span>
                        {item.source === 'dom' ? '화면 스캔' : '자동 감지'} · {item.mimeType}
                      </span>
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
                  페이지를 탐색하거나 상단 새로고침(↻)을 눌러보세요.
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
