import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Plus, X, Trash2, Copy, Download, Music, Play, PanelRightClose, PanelRightOpen, Star, Bookmark, Disc, Square, CornerDownLeft, ClipboardPaste, Camera, MousePointerClick, Layers, Info } from 'lucide-react';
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
export default function BrowserPane({ isActive, downloads, t, onPlayDownloaded, onRecordingSaved, onCaptureSaved }) {
    const [tabs, setTabs] = useState([]);
    const [activeTabId, setActiveTabId] = useState(null);
    const [urlInput, setUrlInput] = useState('');
    const [mediaMap, setMediaMap] = useState({});
    const [filter, setFilter] = useState('all');
    const [panelOpen, setPanelOpen] = useState(true);
    const [panelMode, setPanelMode] = useState('media');
    const [bookmarkSidebarOpen, setBookmarkSidebarOpen] = useState(false);
    const [pickerActive, setPickerActive] = useState(false);
    const [pickerNotice, setPickerNotice] = useState(null);
    const [iframes, setIframes] = useState([]);
    const [loadingIframes, setLoadingIframes] = useState(false);
    const [selectedIframe, setSelectedIframe] = useState(null);
    const [iframeMedia, setIframeMedia] = useState([]);
    const [iframeInfo, setIframeInfo] = useState(null);
    const [loadingIframeMedia, setLoadingIframeMedia] = useState(false);
    const [pageInfo, setPageInfo] = useState(null);
    const [loadingPageInfo, setLoadingPageInfo] = useState(false);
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
    const onRecordingSavedRef = useRef(onRecordingSaved);
    onRecordingSavedRef.current = onRecordingSaved;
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
        const unsubPicker = window.snagmedia.onPickerStateChanged(({ tabId, active, pickedCount, pickedItems }) => {
            setPickerActive(active);
            if (!active && typeof pickedCount === 'number') {
                setPickerNotice(pickedCount > 0 ? t.browser.elementPickedCount(pickedCount) : t.browser.elementPickEmpty);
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
        });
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
    const cleanupRecordSession = () => {
        const session = recordSessionRef.current;
        if (!session)
            return;
        window.clearInterval(session.timerId);
        session.unsubEvent?.();
        recordSessionRef.current = null;
    };
    const finalizeNativeRecording = async () => {
        const session = recordSessionRef.current;
        if (!session || session.stopping)
            return;
        session.stopping = true;
        session.mode = 'saving';
        window.clearInterval(session.timerId);
        session.unsubEvent?.();
        session.unsubEvent = null;
        setRecordMode('saving');
        try {
            const saved = await window.snagmedia.stopNativeRecording(session.recordingTitle);
            if (saved.saved && saved.filePath) {
                setRecordNotice(`저장됨: ${saved.filename}`);
                setTimeout(() => setRecordNotice(null), 3500);
                onRecordingSavedRef.current?.(saved.filePath);
            }
            else {
                setRecordNotice('녹음 길이가 너무 짧아 저장하지 않았습니다');
                setTimeout(() => setRecordNotice(null), 2500);
            }
        }
        catch (err) {
            setRecordNotice(err instanceof Error ? `저장 실패: ${err.message}` : 'MP3 저장 실패');
            setTimeout(() => setRecordNotice(null), 3500);
        }
        finally {
            if (recordSessionRef.current === session) {
                recordSessionRef.current = null;
            }
            setRecordMode('idle');
            setRecordSeconds(0);
        }
    };
    const stopAutoRecorder = async () => {
        const session = recordSessionRef.current;
        if (!session)
            return;
        cleanupRecordSession();
        try {
            await window.snagmedia.cancelNativeRecording();
        }
        catch {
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
                window.snagmedia.cancelNativeRecording().catch(() => { });
            }
        };
    }, []);
    const handleToggleAutoRecord = async () => {
        if (!activeTabId)
            return;
        if (recordMode === 'armed') {
            await stopAutoRecorder();
            return;
        }
        if (recordMode === 'recording') {
            await finalizeNativeRecording();
            return;
        }
        if (recordMode === 'saving')
            return;
        try {
            const sessionState = {
                timerId: 0,
                unsubEvent: null,
                mode: 'armed',
                startedAt: 0,
                recordingTitle: activeTabTitleRef.current,
                stopping: false
            };
            recordSessionRef.current = sessionState;
            sessionState.unsubEvent = window.snagmedia.onNativeRecordEvent((evt) => {
                if (recordSessionRef.current !== sessionState)
                    return;
                if (evt.kind === 'auto-started' && sessionState.mode === 'armed') {
                    sessionState.mode = 'recording';
                    sessionState.startedAt = Date.now();
                    sessionState.recordingTitle = activeTabTitleRef.current;
                    setRecordMode('recording');
                    setRecordSeconds(0);
                }
                else if (evt.kind === 'auto-stopped' && sessionState.mode === 'recording') {
                    void finalizeNativeRecording();
                }
            });
            await window.snagmedia.startNativeRecording();
            setRecordMode('armed');
            setRecordSeconds(0);
            sessionState.timerId = window.setInterval(() => {
                if (recordSessionRef.current !== sessionState)
                    return;
                if (sessionState.mode === 'recording') {
                    setRecordSeconds(Math.floor((Date.now() - sessionState.startedAt) / 1000));
                }
            }, 250);
        }
        catch (err) {
            cleanupRecordSession();
            window.snagmedia.cancelNativeRecording().catch(() => { });
            setRecordMode('idle');
            setRecordSeconds(0);
            setRecordNotice(err instanceof Error ? `녹음 시작 실패: ${err.message}` : '녹음 시작 실패');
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
        }
        else if (panelOpen && panelMode === 'page-info') {
            void loadPageInfo(activeTabId);
        }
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
            return currentMedia.filter((m) => m.type === 'video' || m.type === 'stream' || m.type === 'page');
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
    const handleCopyText = async (key, text) => {
        if (!text)
            return;
        await navigator.clipboard.writeText(text);
        setCopiedId(key);
        setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 1200);
    };
    const handleCopyUrl = (item) => handleCopyText(item.id, item.url);
    const handleDownloadMedia = async (item, audioOnly = false) => {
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
    const loadIframes = async (tabId) => {
        setLoadingIframes(true);
        try {
            const list = await window.snagmedia.listIframes(tabId);
            setIframes(list);
        }
        finally {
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
    const loadPageInfo = async (tabId) => {
        setLoadingPageInfo(true);
        try {
            const info = await window.snagmedia.getPageInfo(tabId);
            setPageInfo(info);
        }
        finally {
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
    const handleSelectIframe = async (frame) => {
        if (!activeTabId)
            return;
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
        }
        finally {
            setLoadingIframeMedia(false);
        }
    };
    const renderConnectionInfo = (info, prefix, includeUrl) => {
        if (!info)
            return null;
        const rows = [
            ...(includeUrl ? [{ key: `${prefix}-url`, label: 'URL', value: info.url }] : []),
            { key: `${prefix}-ref`, label: t.browser.refererLabel, value: info.referer },
            { key: `${prefix}-cookie`, label: t.browser.cookieLabel(info.cookieCount), value: info.cookie }
        ];
        return (_jsx("div", { className: "connection-info-list", children: rows.map((row) => (_jsxs("div", { className: "connection-info-card", children: [_jsxs("div", { className: "connection-info-head", children: [_jsx("span", { className: "connection-info-label", children: row.label }), row.value && (_jsxs("button", { type: "button", className: "mini-btn", onClick: () => void handleCopyText(row.key, row.value), children: [_jsx(Copy, { size: 11 }), _jsx("span", { children: copiedId === row.key ? t.browser.copied : t.browser.copyUrl })] }))] }), _jsx("div", { className: "connection-info-value", title: row.value || undefined, children: row.value || t.browser.noneLabel })] }, row.key))) }));
    };
    const renderMediaItem = (item) => {
        const task = downloads.find((d) => d.url === item.url);
        return (_jsxs("div", { className: "sniffer-item", children: [_jsxs("div", { className: "sniffer-item-top", children: [_jsx("span", { className: `badge badge-${item.type}`, children: item.type }), _jsx("span", { className: "sniffer-filename", title: item.url, children: item.filename })] }), _jsxs("div", { className: "sniffer-item-meta", children: [_jsxs("span", { children: [item.source === 'dom' ? t.browser.sourceDom : t.browser.sourceNet, " \u00B7 ", item.mimeType] }), item.size ? _jsx("span", { children: formatBytes(item.size) }) : null] }), _jsxs("div", { className: "sniffer-item-actions", children: [_jsxs("button", { className: "mini-btn", onClick: () => handleCopyUrl(item), children: [_jsx(Copy, { size: 12 }), _jsx("span", { children: copiedId === item.id ? t.browser.copied : t.browser.copyUrl })] }), (item.type === 'video' || item.type === 'stream' || item.type === 'page') &&
                            task?.status !== 'completed' && (_jsxs("button", { className: "mini-btn", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item, true), children: [_jsx(Music, { size: 12 }), _jsx("span", { children: "MP3" })] })), task?.status === 'completed' && task.filePath ? (_jsxs("button", { className: "mini-btn mini-btn-play", onClick: () => onPlayDownloaded(task), children: [_jsx(Play, { size: 12 }), _jsx("span", { children: t.browser.playView })] })) : (_jsxs("button", { className: "mini-btn mini-btn-primary", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item), title: task?.status === 'error' ? task.error : undefined, children: [_jsx(Download, { size: 12 }), _jsx("span", { children: task?.status === 'downloading'
                                        ? task.progress > 0
                                            ? `${task.progress}%`
                                            : task.downloadedBytes > 0
                                                ? formatBytes(task.downloadedBytes)
                                                : '0%'
                                        : startedId === item.id
                                            ? t.browser.started
                                            : t.browser.download })] }))] })] }, item.id));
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
                                        }, type: "button", role: "tab", "aria-selected": isTabActive, tabIndex: isTabActive ? 0 : -1, className: "browser-tab", onClick: () => window.snagmedia.switchTab(tab.id), onKeyDown: (e) => handleTabKeyDown(e, index), title: tab.url, children: [_jsx("span", { className: "browser-tab-indicator", "aria-hidden": "true" }), _jsx("span", { className: "browser-tab-title", children: tab.isLoading ? t.browser.loading : tab.title || t.browser.newTab })] }), _jsx("button", { type: "button", className: "browser-tab-close", onClick: () => window.snagmedia.closeTab(tab.id), "aria-label": `${tab.title || '새 탭'} 탭 닫기`, title: "\uD0ED \uB2EB\uAE30", children: _jsx(X, { size: 12, "aria-hidden": "true" }) })] }, tab.id));
                        }) }), _jsx("button", { type: "button", className: "icon-btn", onClick: () => window.snagmedia.createTab(), "aria-label": "\uC0C8 \uD0ED \uC5F4\uAE30", title: "\uC0C8 \uD0ED", children: _jsx(Plus, { size: 14, "aria-hidden": "true" }) })] }), _jsxs("div", { className: "browser-navbar", children: [_jsx("button", { type: "button", className: `icon-btn ${bookmarkSidebarOpen ? 'bookmark-sidebar-toggle-active' : ''}`, "aria-expanded": bookmarkSidebarOpen, "aria-controls": "bookmark-sidebar", "aria-label": bookmarkSidebarOpen ? '북마크 사이드바 닫기' : '북마크 사이드바 열기', title: "\uBD81\uB9C8\uD06C \uBAA9\uB85D", onClick: () => setBookmarkSidebarOpen((v) => !v), children: _jsx(Bookmark, { size: 14, fill: bookmarkSidebarOpen ? 'currentColor' : 'none', "aria-hidden": "true" }) }), _jsxs("div", { className: "nav-actions", children: [_jsx("button", { type: "button", className: "icon-btn", disabled: !activeTab?.canGoBack, onClick: () => activeTabId && window.snagmedia.goBack(activeTabId), "aria-label": "\uB4A4\uB85C \uAC00\uAE30", title: "\uB4A4\uB85C", children: _jsx(ArrowLeft, { size: 14, "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTab?.canGoForward, onClick: () => activeTabId && window.snagmedia.goForward(activeTabId), "aria-label": "\uC55E\uC73C\uB85C \uAC00\uAE30", title: "\uC55E\uC73C\uB85C", children: _jsx(ArrowRight, { size: 14, "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.reloadTab(activeTabId), "aria-label": "\uC0C8\uB85C\uACE0\uCE68", title: "\uC0C8\uB85C\uACE0\uCE68", children: _jsx(RotateCw, { size: 14, className: activeTab?.isLoading ? 'spin' : '', "aria-hidden": "true" }) })] }), _jsx("form", { className: "url-form", onSubmit: handleNavigate, children: _jsxs("div", { className: "url-input-group", children: [_jsx("input", { type: "text", className: "url-input", "aria-label": t.browser.urlPlaceholder, value: urlInput, onChange: (e) => setUrlInput(e.target.value), placeholder: t.browser.urlPlaceholder }), _jsx("button", { type: "button", className: `url-bookmark-btn ${panelOpen && panelMode === 'page-info' ? 'bookmark-btn-active' : ''}`, disabled: !activeTab?.url, onClick: handleTogglePageInfoPanel, "aria-pressed": panelOpen && panelMode === 'page-info', "aria-label": t.browser.pageInfoBtnTitle, title: t.browser.pageInfoBtnTitle, children: _jsx(Info, { size: 14, "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: `url-bookmark-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`, disabled: !activeTab?.url, onClick: handleToggleBookmark, "aria-pressed": isBookmarked, "aria-label": isBookmarked ? t.browser.bookmarkRemove : t.browser.bookmarkAdd, title: isBookmarked ? t.browser.bookmarkRemove : t.browser.bookmarkAdd, children: _jsx(Star, { size: 14, fill: isBookmarked ? '#facc15' : 'none', "aria-hidden": "true" }) })] }) }), _jsxs("button", { type: "button", className: "text-btn", disabled: !activeTabId || !urlInput.trim(), onClick: () => activeTabId && urlInput.trim() && window.snagmedia.navigateTab(activeTabId, urlInput), children: [_jsx(CornerDownLeft, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.browser.go })] }), _jsxs("button", { type: "button", className: "text-btn", disabled: !activeTabId, onClick: handlePasteAndGo, children: [_jsx(ClipboardPaste, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.browser.pasteGo })] }), _jsxs("div", { className: "nav-actions", children: [_jsxs("button", { type: "button", className: `text-btn ${recordMode === 'recording'
                                    ? 'record-btn-recording'
                                    : recordMode === 'armed'
                                        ? 'record-btn-armed'
                                        : ''}`, disabled: !activeTabId || recordMode === 'saving', onClick: handleToggleAutoRecord, "aria-pressed": recordMode !== 'idle', title: "\uB178\uB798\uAC00 \uC2DC\uC791\uB418\uBA74 \uC790\uB3D9\uC73C\uB85C \uB179\uC74C\uC744 \uC2DC\uC791\uD558\uACE0 \uB05D\uB098\uBA74 MP3\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4", children: [recordMode === 'recording' ? (_jsx(Square, { size: 12, fill: "currentColor", "aria-hidden": "true" })) : (_jsx(Disc, { size: 14, className: recordMode === 'armed' ? 'spin' : '', "aria-hidden": "true" })), _jsx("span", { children: recordNotice ??
                                            (recordMode === 'recording'
                                                ? t.browser.recordActive(formatDuration(recordSeconds))
                                                : recordMode === 'armed'
                                                    ? t.browser.recordArmed
                                                    : recordMode === 'saving'
                                                        ? t.browser.recordSaving
                                                        : t.browser.autoRecord) })] }), _jsxs("button", { type: "button", className: `text-btn ${pickerActive ? 'text-btn-active' : ''}`, disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.setElementPicker(activeTabId, !pickerActive), title: t.browser.elementPickTitle, children: [_jsx(MousePointerClick, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: pickerNotice ?? (pickerActive ? t.browser.elementPicking : t.browser.elementPick) })] }), _jsxs("button", { className: "text-btn", disabled: !activeTab?.url, onClick: handleDownloadCurrentPage, children: [_jsx(Download, { size: 14 }), _jsx("span", { children: t.browser.pageExtract })] }), _jsxs("button", { type: "button", className: `text-btn ${panelOpen && panelMode === 'iframes' ? 'text-btn-active' : ''}`, disabled: !activeTabId, onClick: handleToggleIframePanel, children: [_jsx(Layers, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.browser.iframeListBtn })] }), _jsxs("button", { type: "button", className: `text-btn ${captureMode !== 'idle' ? 'text-btn-active' : ''}`, disabled: !activeTabId || captureMode === 'capturing', onClick: () => activeTabId &&
                                    window.snagmedia.showCaptureMenu(activeTabId, {
                                        fullPage: t.browser.captureFull,
                                        area: t.browser.captureArea
                                    }), children: [_jsx(Camera, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: captureNotice
                                            ? captureNotice
                                            : captureMode === 'selecting'
                                                ? t.browser.captureSelecting
                                                : captureMode === 'capturing'
                                                    ? t.browser.capturing
                                                    : t.browser.capture })] }), _jsxs("button", { className: `text-btn ${panelOpen && panelMode === 'media' ? 'text-btn-active' : ''}`, onClick: handleToggleMediaPanel, children: [panelOpen && panelMode === 'media' ? (_jsx(PanelRightClose, { size: 14 })) : (_jsx(PanelRightOpen, { size: 14 })), _jsx("span", { children: t.browser.mediaBtn(currentMedia.length) })] })] })] }), _jsxs("div", { className: "browser-body", children: [bookmarkSidebarOpen && (_jsxs("aside", { id: "bookmark-sidebar", className: "bookmark-sidebar", "aria-label": "\uBD81\uB9C8\uD06C \uC0AC\uC774\uB4DC\uBC14", children: [_jsxs("div", { className: "bookmark-sidebar-header", children: [_jsxs("h2", { className: "bookmark-sidebar-title", children: [_jsx(Bookmark, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.browser.bookmarksTitle(bookmarks.length) })] }), _jsx("button", { type: "button", className: "icon-btn bookmark-sidebar-close", onClick: () => setBookmarkSidebarOpen(false), "aria-label": "\uBD81\uB9C8\uD06C \uC0AC\uC774\uB4DC\uBC14 \uB2EB\uAE30", title: "\uB2EB\uAE30", children: _jsx(X, { size: 14, "aria-hidden": "true" }) })] }), bookmarks.length > 0 ? (_jsx("ul", { className: "bookmark-sidebar-list", role: "list", children: bookmarks.map((bm) => (_jsxs("li", { className: "bookmark-sidebar-item", children: [_jsxs("button", { type: "button", className: "bookmark-sidebar-link", onClick: () => {
                                                if (activeTabId) {
                                                    window.snagmedia.navigateTab(activeTabId, bm.url);
                                                }
                                                else {
                                                    window.snagmedia.createTab(bm.url);
                                                }
                                            }, title: bm.url, children: [_jsx(Star, { size: 12, color: "#facc15", fill: "#facc15", "aria-hidden": "true" }), _jsxs("span", { className: "bookmark-sidebar-text", children: [_jsx("span", { className: "bookmark-sidebar-name", children: bm.title }), _jsx("span", { className: "bookmark-sidebar-url", children: bm.url })] })] }), _jsx("button", { type: "button", className: "bookmark-sidebar-delete", onClick: async () => {
                                                setBookmarks(await window.snagmedia.removeBookmark(bm.id));
                                            }, "aria-label": `${bm.title} 북마크 삭제`, title: "\uBD81\uB9C8\uD06C \uC0AD\uC81C", children: _jsx(Trash2, { size: 13, "aria-hidden": "true" }) })] }, bm.id))) })) : (_jsx("div", { className: "empty-state bookmark-sidebar-empty", style: { whiteSpace: 'pre-line' }, children: t.browser.emptyBookmarks }))] })), _jsx("div", { ref: viewportHostRef, className: "browser-viewport-host", children: tabs.length === 0 && (_jsx("div", { className: "empty-state", children: t.browser.emptyTabs })) }), panelOpen && panelMode === 'media' && (_jsxs("aside", { className: "sniffer-panel", children: [_jsxs("div", { className: "sniffer-header", children: [_jsx("div", { className: "sniffer-filters", children: [
                                            ['all', t.browser.filters.all],
                                            ['video', t.browser.filters.video],
                                            ['audio', t.browser.filters.audio],
                                            ['image', t.browser.filters.image]
                                        ].map(([key, label]) => (_jsx("button", { className: filter === key ? 'active' : '', onClick: () => setFilter(key), children: label }, key))) }), _jsxs("div", { className: "sniffer-header-actions", children: [_jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || scanningDom, onClick: handleScanDom, title: t.browser.scanRefreshTitle, "aria-label": t.browser.scanRefreshTitle, children: _jsx(RotateCw, { size: 13, className: scanningDom ? 'spin' : '', "aria-hidden": "true" }) }), _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || currentMedia.length === 0, onClick: () => {
                                                    if (!activeTabId)
                                                        return;
                                                    window.snagmedia.clearDetectedMedia(activeTabId);
                                                    setMediaMap((prev) => ({ ...prev, [activeTabId]: [] }));
                                                }, title: t.browser.clearListTitle, "aria-label": t.browser.clearListTitle, children: _jsx(Trash2, { size: 13, "aria-hidden": "true" }) })] })] }), _jsxs("div", { className: "sniffer-list", children: [filteredMedia.map(renderMediaItem), filteredMedia.length === 0 && (_jsx("div", { className: "empty-state", style: { whiteSpace: 'pre-line' }, children: t.browser.emptyMedia }))] })] })), panelOpen && panelMode === 'iframes' && (_jsx("aside", { className: "sniffer-panel", children: selectedIframe === null ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "sniffer-header", children: [_jsx("span", { className: "iframe-panel-title", children: t.browser.iframeListTitle(iframes.length) }), _jsx("div", { className: "sniffer-header-actions", children: _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || loadingIframes, onClick: () => activeTabId && void loadIframes(activeTabId), title: t.browser.iframeRefreshTitle, "aria-label": t.browser.iframeRefreshTitle, children: _jsx(RotateCw, { size: 13, className: loadingIframes ? 'spin' : '', "aria-hidden": "true" }) }) })] }), _jsxs("div", { className: "sniffer-list", children: [iframes.map((frame) => {
                                            let hostLabel = frame.url;
                                            try {
                                                if (frame.url)
                                                    hostLabel = new URL(frame.url).hostname || frame.url;
                                            }
                                            catch {
                                                // Keep raw url
                                            }
                                            const displayTitle = frame.title || frame.name || hostLabel || 'iframe';
                                            const copyKey = `iframe-${frame.frameId}`;
                                            return (_jsxs("div", { className: "iframe-item", children: [_jsxs("button", { type: "button", className: "iframe-item-select", onClick: () => void handleSelectIframe(frame), title: frame.url, children: [_jsxs("div", { className: "iframe-item-top", children: [_jsx("span", { className: "iframe-item-title", children: displayTitle }), typeof frame.mediaCount === 'number' && (_jsx("span", { className: "iframe-item-badge", children: t.browser.iframeMediaCount(frame.mediaCount) }))] }), _jsx("span", { className: "iframe-item-url", children: frame.url || 'about:blank' })] }), frame.url && (_jsx("div", { className: "iframe-item-actions", children: _jsxs("button", { type: "button", className: "mini-btn", onClick: () => void handleCopyText(copyKey, frame.url), title: frame.url, children: [_jsx(Copy, { size: 12 }), _jsx("span", { children: copiedId === copyKey ? t.browser.copied : t.browser.copyUrl })] }) }))] }, frame.frameId));
                                        }), !loadingIframes && iframes.length === 0 && (_jsx("div", { className: "empty-state", children: t.browser.iframeEmpty }))] })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "sniffer-header", children: [_jsxs("button", { type: "button", className: "iframe-back-btn", onClick: () => {
                                                setSelectedIframe(null);
                                                setIframeMedia([]);
                                                setIframeInfo(null);
                                            }, children: [_jsx(ArrowLeft, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.browser.iframeBackToList })] }), _jsx("div", { className: "sniffer-header-actions", children: _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || loadingIframeMedia, onClick: () => void handleSelectIframe(selectedIframe), title: t.browser.scanRefreshTitle, "aria-label": t.browser.scanRefreshTitle, children: _jsx(RotateCw, { size: 13, className: loadingIframeMedia ? 'spin' : '', "aria-hidden": "true" }) }) })] }), _jsxs("div", { className: "iframe-selected-banner", title: selectedIframe.url, children: [_jsx("span", { className: "iframe-selected-banner-text", children: selectedIframe.title || selectedIframe.name || selectedIframe.url || 'iframe' }), selectedIframe.url && (_jsxs("button", { type: "button", className: "mini-btn", onClick: () => void handleCopyText(`iframe-sel-${selectedIframe.frameId}`, selectedIframe.url), title: selectedIframe.url, children: [_jsx(Copy, { size: 12 }), _jsx("span", { children: copiedId === `iframe-sel-${selectedIframe.frameId}`
                                                        ? t.browser.copied
                                                        : t.browser.copyUrl })] }))] }), _jsxs("div", { className: "sniffer-list", children: [renderConnectionInfo(iframeInfo, `iframe-${selectedIframe.frameId}`, false), iframeMedia.map(renderMediaItem), !loadingIframeMedia && iframeMedia.length === 0 && (_jsx("div", { className: "empty-state", children: t.browser.iframeEmptyMedia }))] })] })) })), panelOpen && panelMode === 'page-info' && (_jsxs("aside", { className: "sniffer-panel", children: [_jsxs("div", { className: "sniffer-header", children: [_jsx("span", { className: "iframe-panel-title", children: t.browser.pageInfoTitle }), _jsx("div", { className: "sniffer-header-actions", children: _jsx("button", { type: "button", className: "icon-btn", disabled: !activeTabId || loadingPageInfo, onClick: () => activeTabId && void loadPageInfo(activeTabId), title: t.browser.scanRefreshTitle, "aria-label": t.browser.scanRefreshTitle, children: _jsx(RotateCw, { size: 13, className: loadingPageInfo ? 'spin' : '', "aria-hidden": "true" }) }) })] }), _jsx("div", { className: "sniffer-list", children: renderConnectionInfo(pageInfo, 'page-info', true) })] }))] })] }));
}
