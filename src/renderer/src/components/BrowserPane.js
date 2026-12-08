import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Plus, X, Trash2, Copy, Download, Music, Play, PanelRightClose, PanelRightOpen, MousePointerClick, Star, Bookmark, Disc, Square, CornerDownLeft, ClipboardPaste, Camera } from 'lucide-react';
function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
function formatBytes(bytes) {
    if (!bytes || bytes <= 0)
        return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
export default function BrowserPane({ isActive, downloads, onPlayDownloaded, onRecordingSaved, onCaptureSaved }) {
    const [tabs, setTabs] = useState([]);
    const [activeTabId, setActiveTabId] = useState(null);
    const [urlInput, setUrlInput] = useState('');
    const [mediaMap, setMediaMap] = useState({});
    const [filter, setFilter] = useState('all');
    const [panelOpen, setPanelOpen] = useState(true);
    const [bookmarkSidebarOpen, setBookmarkSidebarOpen] = useState(false);
    const [pickerActive, setPickerActive] = useState(false);
    const [pickerNotice, setPickerNotice] = useState(null);
    const [bookmarks, setBookmarks] = useState([]);
    const [copiedId, setCopiedId] = useState(null);
    const [startedId, setStartedId] = useState(null);
    const [scanningDom, setScanningDom] = useState(false);
    const [captureMode, setCaptureMode] = useState('idle');
    const [captureNotice, setCaptureNotice] = useState(null);
    const [recordMode, setRecordMode] = useState('idle');
    const [recordSeconds, setRecordSeconds] = useState(0);
    const [recordNotice, setRecordNotice] = useState(null);
    const viewportHostRef = useRef(null);
    const tabRefs = useRef({});
    const initializedRef = useRef(false);
    const activeTabTitleRef = useRef('');
    const onCaptureSavedRef = useRef(onCaptureSaved);
    onCaptureSavedRef.current = onCaptureSaved;
    const recordSessionRef = useRef(null);
    const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) ?? null, [tabs, activeTabId]);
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
                setPickerNotice(pickedCount > 0 ? `${pickedCount}개 미디어 다운로드 시작` : '미디어 없음');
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
        window.snagmedia.listBookmarks().then(setBookmarks).catch(() => { });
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
        if (!session)
            return;
        session.keepArmed = false;
        window.clearInterval(session.timerId);
        if (session.recorder && session.recorder.state !== 'inactive') {
            session.recorder.stop();
        }
        else {
            session.stream.getTracks().forEach((t) => t.stop());
            session.audioCtx.close().catch(() => { });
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
                session.audioCtx.close().catch(() => { });
                recordSessionRef.current = null;
            }
        };
    }, []);
    const handleToggleAutoRecord = async () => {
        if (!activeTabId)
            return;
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
        if (recordMode === 'saving')
            return;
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
                recorder: null,
                chunks: [],
                keepArmed: true,
                mode: 'armed',
                startedAt: 0,
                soundSince: null,
                silenceSince: null,
                recordingTitle: ''
            };
            recordSessionRef.current = sessionState;
            setRecordMode('armed');
            setRecordSeconds(0);
            const startRecordingSegment = () => {
                if (sessionState.mode !== 'armed')
                    return;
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
                            const saved = await window.snagmedia.saveRecordedAudio(bytes, sessionState.recordingTitle);
                            setRecordNotice(`저장됨: ${saved.filename}`);
                            setTimeout(() => setRecordNotice(null), 3500);
                            if (onRecordingSaved) {
                                sessionState.keepArmed = false;
                                onRecordingSaved(saved.filePath);
                            }
                        }
                        catch (err) {
                            setRecordNotice(err instanceof Error ? `저장 실패: ${err.message}` : 'MP3 저장 실패');
                            setTimeout(() => setRecordNotice(null), 3500);
                        }
                    }
                    if (sessionState.keepArmed && recordSessionRef.current === sessionState) {
                        sessionState.mode = 'armed';
                        sessionState.soundSince = null;
                        sessionState.silenceSince = null;
                        setRecordMode('armed');
                        setRecordSeconds(0);
                    }
                    else {
                        window.clearInterval(sessionState.timerId);
                        audioStream.getTracks().forEach((t) => t.stop());
                        audioCtx.close().catch(() => { });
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
                        if (sessionState.soundSince === null)
                            sessionState.soundSince = now;
                        if (now - sessionState.soundSince >= START_HOLD_MS) {
                            startRecordingSegment();
                        }
                    }
                    else {
                        sessionState.soundSince = null;
                    }
                }
                else if (sessionState.mode === 'recording') {
                    setRecordSeconds(Math.floor((now - sessionState.startedAt) / 1000));
                    if (rms < START_RMS) {
                        if (sessionState.silenceSince === null)
                            sessionState.silenceSince = now;
                        if (now - sessionState.silenceSince >= SILENCE_STOP_MS) {
                            sessionState.recorder?.stop();
                        }
                    }
                    else {
                        sessionState.silenceSince = null;
                    }
                }
            }, 100);
        }
        catch (err) {
            setRecordMode('idle');
            setRecordNotice(err instanceof Error ? `녹음 시작 실패: ${err.message}` : '녹음 시작 실패');
            setTimeout(() => setRecordNotice(null), 3000);
        }
    };
    // Load existing detected media when switching tabs or navigating
    useEffect(() => {
        if (!activeTabId)
            return;
        window.snagmedia.getDetectedMedia(activeTabId).then((items) => {
            setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
        });
    }, [activeTabId, activeTab?.url]);
    // Sync WebContentsView bounds with the host div
    useEffect(() => {
        const host = viewportHostRef.current;
        if (!host)
            return;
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
        if (!activeTabId)
            return;
        tabRefs.current[activeTabId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [activeTabId, tabs.length]);
    const currentMedia = activeTabId ? mediaMap[activeTabId] ?? [] : [];
    const filteredMedia = useMemo(() => {
        if (filter === 'all')
            return currentMedia;
        if (filter === 'video') {
            return currentMedia.filter((m) => m.type === 'video' || m.type === 'stream');
        }
        return currentMedia.filter((m) => m.type === filter);
    }, [currentMedia, filter]);
    const handleNavigate = (e) => {
        e.preventDefault();
        if (!activeTabId || !urlInput.trim())
            return;
        window.snagmedia.navigateTab(activeTabId, urlInput);
    };
    const handlePasteAndGo = async () => {
        if (!activeTabId)
            return;
        try {
            const text = (await navigator.clipboard.readText()).trim();
            if (!text)
                return;
            setUrlInput(text);
            window.snagmedia.navigateTab(activeTabId, text);
        }
        catch {
            // Ignore clipboard read error
        }
    };
    const handleCopyUrl = async (item) => {
        await navigator.clipboard.writeText(item.url);
        setCopiedId(item.id);
        setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 1200);
    };
    const handleDownloadMedia = async (item, audioOnly = false) => {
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
        if (!activeTab?.url)
            return;
        if (isBookmarked) {
            const next = await window.snagmedia.removeBookmark(activeTab.url);
            setBookmarks(next);
        }
        else {
            const next = await window.snagmedia.addBookmark(activeTab.title || activeTab.url, activeTab.url);
            setBookmarks(next);
        }
    };
    const handleDownloadCurrentPage = async () => {
        if (!activeTab?.url)
            return;
        await window.snagmedia.startDownload({
            url: activeTab.url,
            filename: activeTab.title || 'page-media',
            mediaType: 'page',
            engine: 'ytdlp'
        });
    };
    const handleScanDom = async () => {
        if (!activeTabId || scanningDom)
            return;
        setScanningDom(true);
        try {
            const items = await window.snagmedia.scanDomMedia(activeTabId);
            setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
        }
        finally {
            setScanningDom(false);
        }
    };
    const handleTabKeyDown = (e, index) => {
        if (tabs.length === 0)
            return;
        let nextIndex = null;
        if (e.key === 'ArrowRight') {
            nextIndex = (index + 1) % tabs.length;
        }
        else if (e.key === 'ArrowLeft') {
            nextIndex = (index - 1 + tabs.length) % tabs.length;
        }
        else if (e.key === 'Home') {
            nextIndex = 0;
        }
        else if (e.key === 'End') {
            nextIndex = tabs.length - 1;
        }
        if (nextIndex === null)
            return;
        e.preventDefault();
        const targetTab = tabs[nextIndex];
        if (targetTab) {
            window.snagmedia.switchTab(targetTab.id);
            tabRefs.current[targetTab.id]?.focus();
        }
    };
    return (_jsxs("section", { className: "browser-pane", children: [_jsxs("div", { className: "browser-tabbar", children: [_jsx("div", { className: "browser-tabs", role: "tablist", "aria-label": "\uBE0C\uB77C\uC6B0\uC800 \uD0ED", children: tabs.map((tab, index) => {
                            const isTabActive = tab.id === activeTabId;
                            return (_jsxs("div", { className: `browser-tab-item ${isTabActive ? 'is-active' : ''}`, children: [_jsxs("button", { ref: (el) => {
                                            tabRefs.current[tab.id] = el;
                                        }, type: "button", role: "tab", "aria-selected": isTabActive, tabIndex: isTabActive ? 0 : -1, className: "browser-tab", onClick: () => window.snagmedia.switchTab(tab.id), onKeyDown: (e) => handleTabKeyDown(e, index), title: tab.url, children: [_jsx("span", { className: "browser-tab-indicator", "aria-hidden": "true" }), _jsx("span", { className: "browser-tab-title", children: tab.isLoading ? '로딩 중...' : tab.title || '새 탭' })] }), _jsx("button", { type: "button", className: "browser-tab-close", onClick: () => window.snagmedia.closeTab(tab.id), "aria-label": `${tab.title || '새 탭'} 탭 닫기`, title: "\uD0ED \uB2EB\uAE30", children: _jsx(X, { size: 12, "aria-hidden": "true" }) })] }, tab.id));
                        }) }), _jsx("button", { type: "button", className: "icon-btn", onClick: () => window.snagmedia.createTab(), "aria-label": "\uC0C8 \uD0ED \uC5F4\uAE30", title: "\uC0C8 \uD0ED", children: _jsx(Plus, { size: 14, "aria-hidden": "true" }) })] }), _jsxs("div", { className: "browser-navbar", children: [_jsx("button", { type: "button", className: `icon-btn ${bookmarkSidebarOpen ? 'bookmark-sidebar-toggle-active' : ''}`, "aria-expanded": bookmarkSidebarOpen, "aria-controls": "bookmark-sidebar", "aria-label": bookmarkSidebarOpen ? '북마크 사이드바 닫기' : '북마크 사이드바 열기', title: "\uBD81\uB9C8\uD06C \uBAA9\uB85D", onClick: () => setBookmarkSidebarOpen((v) => !v), children: _jsx(Bookmark, { size: 14, fill: bookmarkSidebarOpen ? 'currentColor' : 'none', "aria-hidden": "true" }) }), _jsxs("div", { className: "nav-actions", children: [_jsx("button", { type: "button", className: "icon-btn", disabled: !activeTab?.canGoBack, onClick: () => activeTabId && window.snagmedia.goBack(activeTabId), "aria-label": "\uB4A4\uB85C \uAC00\uAE30", title: "\uB4A4\uB85C", children: _jsx(ArrowLeft, { size: 14, "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTab?.canGoForward, onClick: () => activeTabId && window.snagmedia.goForward(activeTabId), "aria-label": "\uC55E\uC73C\uB85C \uAC00\uAE30", title: "\uC55E\uC73C\uB85C", children: _jsx(ArrowRight, { size: 14, "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.reloadTab(activeTabId), "aria-label": "\uC0C8\uB85C\uACE0\uCE68", title: "\uC0C8\uB85C\uACE0\uCE68", children: _jsx(RotateCw, { size: 14, className: activeTab?.isLoading ? 'spin' : '', "aria-hidden": "true" }) })] }), _jsx("form", { className: "url-form", onSubmit: handleNavigate, children: _jsxs("div", { className: "url-input-group", children: [_jsx("input", { type: "text", className: "url-input", "aria-label": "\uC8FC\uC18C \uB610\uB294 \uAC80\uC0C9\uC5B4 \uC785\uB825", value: urlInput, onChange: (e) => setUrlInput(e.target.value), placeholder: "URL\uC744 \uC785\uB825\uD558\uAC70\uB098 \uAC80\uC0C9\uC5B4\uB97C \uC785\uB825\uD558\uC138\uC694..." }), _jsx("button", { type: "button", className: `url-bookmark-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`, disabled: !activeTab?.url, onClick: handleToggleBookmark, "aria-pressed": isBookmarked, "aria-label": isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가', title: isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가', children: _jsx(Star, { size: 14, fill: isBookmarked ? '#facc15' : 'none', "aria-hidden": "true" }) })] }) }), _jsxs("button", { type: "button", className: "text-btn", disabled: !activeTabId || !urlInput.trim(), onClick: () => activeTabId && urlInput.trim() && window.snagmedia.navigateTab(activeTabId, urlInput), title: "\uC785\uB825\uD55C \uC8FC\uC18C\uB85C \uC774\uB3D9", children: [_jsx(CornerDownLeft, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uC774\uB3D9" })] }), _jsxs("button", { type: "button", className: "text-btn", disabled: !activeTabId, onClick: handlePasteAndGo, title: "\uD074\uB9BD\uBCF4\uB4DC\uC758 URL\uC744 \uBD99\uC5EC\uB123\uACE0 \uBC14\uB85C \uC774\uB3D9", children: [_jsx(ClipboardPaste, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uBD99\uC5EC\uB123\uAE30 \uC774\uB3D9" })] }), _jsxs("div", { className: "nav-actions", children: [_jsxs("button", { type: "button", className: `text-btn ${recordMode === 'recording'
                                    ? 'record-btn-recording'
                                    : recordMode === 'armed'
                                        ? 'record-btn-armed'
                                        : ''}`, disabled: !activeTabId || recordMode === 'saving', onClick: handleToggleAutoRecord, "aria-pressed": recordMode !== 'idle', title: "\uB178\uB798\uAC00 \uC2DC\uC791\uB418\uBA74 \uC790\uB3D9\uC73C\uB85C \uB179\uC74C\uC744 \uC2DC\uC791\uD558\uACE0 \uB05D\uB098\uBA74 MP3\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4", children: [recordMode === 'recording' ? (_jsx(Square, { size: 12, fill: "currentColor", "aria-hidden": "true" })) : (_jsx(Disc, { size: 14, className: recordMode === 'armed' ? 'spin' : '', "aria-hidden": "true" })), _jsx("span", { children: recordNotice ??
                                            (recordMode === 'recording'
                                                ? `녹음 중 ${formatDuration(recordSeconds)}`
                                                : recordMode === 'armed'
                                                    ? '소리 대기 중'
                                                    : recordMode === 'saving'
                                                        ? 'MP3 저장 중...'
                                                        : '자동 녹음') })] }), _jsxs("button", { type: "button", className: `text-btn ${pickerActive ? 'text-btn-active' : ''}`, disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.setElementPicker(activeTabId, !pickerActive), title: "\uC6F9\uD398\uC774\uC9C0 \uC601\uC5ED\uC744 \uB9C8\uC6B0\uC2A4\uB85C \uC120\uD0DD\uD574 \uC774\uBBF8\uC9C0/\uB3D9\uC601\uC0C1/\uC74C\uC6D0 \uCD94\uCD9C (ESC \uCDE8\uC18C)", children: [_jsx(MousePointerClick, { size: 14 }), _jsx("span", { children: pickerNotice ?? (pickerActive ? '선택 중 (ESC)' : '지정 추출') })] }), _jsxs("button", { className: "text-btn", disabled: !activeTab?.url, onClick: handleDownloadCurrentPage, title: "\uD604\uC7AC \uD398\uC774\uC9C0\uC5D0\uC11C \uC601\uC0C1\u00B7\uC624\uB514\uC624 \uCD94\uCD9C \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Download, { size: 14 }), _jsx("span", { children: "\uD398\uC774\uC9C0 \uCD94\uCD9C" })] }), _jsxs("button", { type: "button", className: `text-btn ${captureMode !== 'idle' ? 'text-btn-active' : ''}`, disabled: !activeTabId || captureMode === 'capturing', onClick: () => activeTabId && window.snagmedia.showCaptureMenu(activeTabId), title: captureNotice ?? '웹페이지 전체 또는 선택 영역을 이미지로 캡쳐', children: [_jsx(Camera, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: captureNotice
                                            ? captureNotice
                                            : captureMode === 'selecting'
                                                ? '영역 선택 중'
                                                : captureMode === 'capturing'
                                                    ? '캡쳐 중...'
                                                    : '화면 캡쳐' })] }), _jsxs("button", { className: `text-btn ${panelOpen ? 'text-btn-active' : ''}`, onClick: () => setPanelOpen((v) => !v), title: "\uAC10\uC9C0\uB41C \uBBF8\uB514\uC5B4 \uD328\uB110 \uD1A0\uAE00", children: [panelOpen ? _jsx(PanelRightClose, { size: 14 }) : _jsx(PanelRightOpen, { size: 14 }), _jsxs("span", { children: ["\uBBF8\uB514\uC5B4 (", currentMedia.length, ")"] })] })] })] }), _jsxs("div", { className: "browser-body", children: [bookmarkSidebarOpen && (_jsxs("aside", { id: "bookmark-sidebar", className: "bookmark-sidebar", "aria-label": "\uBD81\uB9C8\uD06C \uC0AC\uC774\uB4DC\uBC14", children: [_jsxs("div", { className: "bookmark-sidebar-header", children: [_jsxs("h2", { className: "bookmark-sidebar-title", children: [_jsx(Bookmark, { size: 14, "aria-hidden": "true" }), _jsxs("span", { children: ["\uBD81\uB9C8\uD06C (", bookmarks.length, ")"] })] }), _jsx("button", { type: "button", className: "icon-btn bookmark-sidebar-close", onClick: () => setBookmarkSidebarOpen(false), "aria-label": "\uBD81\uB9C8\uD06C \uC0AC\uC774\uB4DC\uBC14 \uB2EB\uAE30", title: "\uB2EB\uAE30", children: _jsx(X, { size: 14, "aria-hidden": "true" }) })] }), bookmarks.length > 0 ? (_jsx("ul", { className: "bookmark-sidebar-list", role: "list", children: bookmarks.map((bm) => (_jsxs("li", { className: "bookmark-sidebar-item", children: [_jsxs("button", { type: "button", className: "bookmark-sidebar-link", onClick: () => {
                                                if (activeTabId) {
                                                    window.snagmedia.navigateTab(activeTabId, bm.url);
                                                }
                                                else {
                                                    window.snagmedia.createTab(bm.url);
                                                }
                                            }, title: bm.url, children: [_jsx(Star, { size: 12, color: "#facc15", fill: "#facc15", "aria-hidden": "true" }), _jsxs("span", { className: "bookmark-sidebar-text", children: [_jsx("span", { className: "bookmark-sidebar-name", children: bm.title }), _jsx("span", { className: "bookmark-sidebar-url", children: bm.url })] })] }), _jsx("button", { type: "button", className: "bookmark-sidebar-delete", onClick: async () => {
                                                setBookmarks(await window.snagmedia.removeBookmark(bm.id));
                                            }, "aria-label": `${bm.title} 북마크 삭제`, title: "\uBD81\uB9C8\uD06C \uC0AD\uC81C", children: _jsx(Trash2, { size: 13, "aria-hidden": "true" }) })] }, bm.id))) })) : (_jsxs("div", { className: "empty-state bookmark-sidebar-empty", children: ["\uC800\uC7A5\uB41C \uBD81\uB9C8\uD06C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.", _jsx("br", {}), "\uC8FC\uC18C\uD45C\uC2DC\uC904 \uC624\uB978\uCABD\uC758 \uBCC4 \uC544\uC774\uCF58\uC744 \uB20C\uB7EC \uCD94\uAC00\uD558\uC138\uC694."] }))] })), _jsx("div", { ref: viewportHostRef, className: "browser-viewport-host", children: tabs.length === 0 && (_jsx("div", { className: "empty-state", children: "\uC0C8 \uD0ED(+)\uC744 \uB20C\uB7EC \uC6F9 \uD0D0\uC0C9\uC744 \uC2DC\uC791\uD558\uC138\uC694." })) }), panelOpen && (_jsxs("aside", { className: "sniffer-panel", children: [_jsxs("div", { className: "sniffer-header", children: [_jsx("div", { className: "sniffer-filters", children: [
                                            ['all', '전체'],
                                            ['video', '비디오'],
                                            ['audio', '오디오'],
                                            ['image', '이미지']
                                        ].map(([key, label]) => (_jsx("button", { className: filter === key ? 'active' : '', onClick: () => setFilter(key), children: label }, key))) }), _jsxs("div", { className: "sniffer-header-actions", children: [_jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || scanningDom, onClick: handleScanDom, title: "\uD654\uBA74 \uC2A4\uCE94 (\uD604\uC7AC \uD398\uC774\uC9C0 \uBBF8\uB514\uC5B4 \uC0C8\uB85C\uACE0\uCE68)", "aria-label": "\uD654\uBA74 \uC2A4\uCE94", children: _jsx(RotateCw, { size: 13, className: scanningDom ? 'spin' : '', "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || currentMedia.length === 0, onClick: () => {
                                                    if (!activeTabId)
                                                        return;
                                                    window.snagmedia.clearDetectedMedia(activeTabId);
                                                    setMediaMap((prev) => ({ ...prev, [activeTabId]: [] }));
                                                }, title: "\uBAA9\uB85D \uBE44\uC6B0\uAE30", "aria-label": "\uBAA9\uB85D \uBE44\uC6B0\uAE30", children: _jsx(Trash2, { size: 13, "aria-hidden": "true" }) })] })] }), _jsxs("div", { className: "sniffer-list", children: [filteredMedia.map((item) => {
                                        const task = downloads.find((d) => d.url === item.url);
                                        return (_jsxs("div", { className: "sniffer-item", children: [_jsxs("div", { className: "sniffer-item-top", children: [_jsx("span", { className: `badge badge-${item.type}`, children: item.type }), _jsx("span", { className: "sniffer-filename", title: item.url, children: item.filename })] }), _jsxs("div", { className: "sniffer-item-meta", children: [_jsxs("span", { children: [item.source === 'dom' ? '화면 스캔' : '자동 감지', " \u00B7 ", item.mimeType] }), item.size ? _jsx("span", { children: formatBytes(item.size) }) : null] }), _jsxs("div", { className: "sniffer-item-actions", children: [_jsxs("button", { className: "mini-btn", onClick: () => handleCopyUrl(item), title: "URL \uBCF5\uC0AC", children: [_jsx(Copy, { size: 12 }), _jsx("span", { children: copiedId === item.id ? '복사됨' : 'URL' })] }), (item.type === 'video' || item.type === 'stream') &&
                                                            task?.status !== 'completed' && (_jsxs("button", { className: "mini-btn", title: "\uC74C\uC6D0(MP3)\uB9CC \uCD94\uCD9C \uB2E4\uC6B4\uB85C\uB4DC", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item, true), children: [_jsx(Music, { size: 12 }), _jsx("span", { children: "MP3" })] })), task?.status === 'completed' && task.filePath ? (_jsxs("button", { className: "mini-btn mini-btn-play", title: "\uB2E4\uC6B4\uB85C\uB4DC\uB41C \uD30C\uC77C \uBC14\uB85C \uC7AC\uC0DD/\uBCF4\uAE30", onClick: () => onPlayDownloaded(task), children: [_jsx(Play, { size: 12 }), _jsx("span", { children: "\uC7AC\uC0DD / \uBCF4\uAE30" })] })) : (_jsxs("button", { className: "mini-btn mini-btn-primary", title: "\uB2E4\uC6B4\uB85C\uB4DC \uC2DC\uC791", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item), children: [_jsx(Download, { size: 12 }), _jsx("span", { children: task?.status === 'downloading'
                                                                        ? `${task.progress}%`
                                                                        : startedId === item.id
                                                                            ? '시작됨'
                                                                            : '다운로드' })] }))] })] }, item.id));
                                    }), filteredMedia.length === 0 && (_jsxs("div", { className: "empty-state", children: ["\uAC10\uC9C0\uB41C \uBBF8\uB514\uC5B4\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.", _jsx("br", {}), "\uD398\uC774\uC9C0\uB97C \uD0D0\uC0C9\uD558\uAC70\uB098 \uC0C1\uB2E8 \uC0C8\uB85C\uACE0\uCE68(\u21BB)\uC744 \uB20C\uB7EC\uBCF4\uC138\uC694."] }))] })] }))] })] }));
}
