import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Plus, X, ScanSearch, Trash2, Copy, Download, Music, Play, PanelRightClose, PanelRightOpen, MousePointerClick, Star } from 'lucide-react';
function formatBytes(bytes) {
    if (!bytes || bytes <= 0)
        return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
export default function BrowserPane({ isActive, downloads, onPlayDownloaded }) {
    const [tabs, setTabs] = useState([]);
    const [activeTabId, setActiveTabId] = useState(null);
    const [urlInput, setUrlInput] = useState('');
    const [mediaMap, setMediaMap] = useState({});
    const [filter, setFilter] = useState('all');
    const [panelOpen, setPanelOpen] = useState(true);
    const [pickerActive, setPickerActive] = useState(false);
    const [pickerNotice, setPickerNotice] = useState(null);
    const [bookmarks, setBookmarks] = useState([]);
    const [copiedId, setCopiedId] = useState(null);
    const [startedId, setStartedId] = useState(null);
    const viewportHostRef = useRef(null);
    const initializedRef = useRef(false);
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
        }
    }, [activeTab?.id, activeTab?.url]);
    // Load existing detected media when switching tabs
    useEffect(() => {
        if (!activeTabId)
            return;
        window.snagmedia.getDetectedMedia(activeTabId).then((items) => {
            setMediaMap((prev) => ({ ...prev, [activeTabId]: items }));
        });
    }, [activeTabId]);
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
    }, [panelOpen, isActive, bookmarks.length]);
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
    return (_jsxs("section", { className: "browser-pane", children: [_jsxs("div", { className: "browser-tabbar", children: [_jsx("div", { className: "browser-tabs", children: tabs.map((tab) => (_jsxs("div", { className: `browser-tab ${tab.id === activeTabId ? 'active' : ''}`, onClick: () => window.snagmedia.switchTab(tab.id), title: tab.url, children: [_jsx("span", { className: "browser-tab-title", children: tab.isLoading ? '로딩 중...' : tab.title || '새 탭' }), _jsx("button", { className: "browser-tab-close", onClick: (e) => {
                                        e.stopPropagation();
                                        window.snagmedia.closeTab(tab.id);
                                    }, title: "\uD0ED \uB2EB\uAE30", children: _jsx(X, { size: 12 }) })] }, tab.id))) }), _jsx("button", { className: "icon-btn", onClick: () => window.snagmedia.createTab(), title: "\uC0C8 \uD0ED", children: _jsx(Plus, { size: 14 }) })] }), _jsxs("div", { className: "browser-navbar", children: [_jsxs("div", { className: "nav-actions", children: [_jsx("button", { className: "icon-btn", disabled: !activeTab?.canGoBack, onClick: () => activeTabId && window.snagmedia.goBack(activeTabId), title: "\uB4A4\uB85C", children: _jsx(ArrowLeft, { size: 14 }) }), _jsx("button", { className: "icon-btn", disabled: !activeTab?.canGoForward, onClick: () => activeTabId && window.snagmedia.goForward(activeTabId), title: "\uC55E\uC73C\uB85C", children: _jsx(ArrowRight, { size: 14 }) }), _jsx("button", { className: "icon-btn", disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.reloadTab(activeTabId), title: "\uC0C8\uB85C\uACE0\uCE68", children: _jsx(RotateCw, { size: 14, className: activeTab?.isLoading ? 'spin' : '' }) })] }), _jsx("form", { className: "url-form", onSubmit: handleNavigate, children: _jsx("input", { type: "text", className: "url-input", value: urlInput, onChange: (e) => setUrlInput(e.target.value), placeholder: "URL\uC744 \uC785\uB825\uD558\uAC70\uB098 \uAC80\uC0C9\uC5B4\uB97C \uC785\uB825\uD558\uC138\uC694..." }) }), _jsx("button", { className: `icon-btn ${isBookmarked ? 'bookmark-btn-active' : ''}`, disabled: !activeTab?.url, onClick: handleToggleBookmark, title: isBookmarked ? '즐겨찾기 해제' : '현재 페이지 즐겨찾기 추가', children: _jsx(Star, { size: 14, fill: isBookmarked ? '#facc15' : 'none' }) }), _jsxs("div", { className: "nav-actions", children: [_jsxs("button", { className: `text-btn ${pickerActive ? 'text-btn-active' : ''}`, disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.setElementPicker(activeTabId, !pickerActive), title: "\uC6F9\uD398\uC774\uC9C0 \uC601\uC5ED\uC744 \uB9C8\uC6B0\uC2A4\uB85C \uC120\uD0DD\uD574 \uC774\uBBF8\uC9C0/\uB3D9\uC601\uC0C1/\uC74C\uC6D0 \uCD94\uCD9C (ESC \uCDE8\uC18C)", children: [_jsx(MousePointerClick, { size: 14 }), _jsx("span", { children: pickerNotice ?? (pickerActive ? '선택 중 (ESC)' : '지정 추출') })] }), _jsxs("button", { className: "text-btn", disabled: !activeTab?.url, onClick: handleDownloadCurrentPage, title: "\uD604\uC7AC \uD398\uC774\uC9C0\uC5D0\uC11C yt-dlp\uB85C \uC601\uC0C1/\uC624\uB514\uC624 \uCD94\uCD9C \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Download, { size: 14 }), _jsx("span", { children: "\uD398\uC774\uC9C0 \uCD94\uCD9C" })] }), _jsxs("button", { className: "text-btn", disabled: !activeTabId, onClick: () => activeTabId && window.snagmedia.scanDomMedia(activeTabId), title: "\uD398\uC774\uC9C0 \uB0B4 \uC774\uBBF8\uC9C0/\uBE44\uB514\uC624 \uC694\uC18C \uC9C1\uC811 \uC2A4\uCE94", children: [_jsx(ScanSearch, { size: 14 }), _jsx("span", { children: "DOM \uC2A4\uCE94" })] }), _jsxs("button", { className: `text-btn ${panelOpen ? 'text-btn-active' : ''}`, onClick: () => setPanelOpen((v) => !v), title: "\uAC10\uC9C0\uB41C \uBBF8\uB514\uC5B4 \uD328\uB110 \uD1A0\uAE00", children: [panelOpen ? _jsx(PanelRightClose, { size: 14 }) : _jsx(PanelRightOpen, { size: 14 }), _jsxs("span", { children: ["\uBBF8\uB514\uC5B4 (", currentMedia.length, ")"] })] })] })] }), bookmarks.length > 0 && (_jsx("div", { className: "bookmark-bar", children: bookmarks.map((bm) => (_jsxs("div", { className: "bookmark-chip", onClick: () => activeTabId && window.snagmedia.navigateTab(activeTabId, bm.url), title: bm.url, children: [_jsx(Star, { size: 11, color: "#facc15", fill: "#facc15" }), _jsx("span", { children: bm.title }), _jsx("button", { className: "bookmark-remove", onClick: async (e) => {
                                e.stopPropagation();
                                setBookmarks(await window.snagmedia.removeBookmark(bm.id));
                            }, title: "\uC990\uACA8\uCC3E\uAE30 \uC0AD\uC81C", children: _jsx(X, { size: 10 }) })] }, bm.id))) })), _jsxs("div", { className: "browser-body", children: [_jsx("div", { ref: viewportHostRef, className: "browser-viewport-host", children: tabs.length === 0 && (_jsx("div", { className: "empty-state", children: "\uC0C8 \uD0ED(+)\uC744 \uB20C\uB7EC \uC6F9 \uD0D0\uC0C9\uC744 \uC2DC\uC791\uD558\uC138\uC694." })) }), panelOpen && (_jsxs("aside", { className: "sniffer-panel", children: [_jsxs("div", { className: "sniffer-header", children: [_jsx("div", { className: "sniffer-filters", children: [
                                            ['all', '전체'],
                                            ['video', '비디오'],
                                            ['audio', '오디오'],
                                            ['image', '이미지']
                                        ].map(([key, label]) => (_jsx("button", { className: filter === key ? 'active' : '', onClick: () => setFilter(key), children: label }, key))) }), _jsx("button", { className: "icon-btn", disabled: !activeTabId || currentMedia.length === 0, onClick: () => {
                                            if (!activeTabId)
                                                return;
                                            window.snagmedia.clearDetectedMedia(activeTabId);
                                            setMediaMap((prev) => ({ ...prev, [activeTabId]: [] }));
                                        }, title: "\uBAA9\uB85D \uBE44\uC6B0\uAE30", children: _jsx(Trash2, { size: 13 }) })] }), _jsxs("div", { className: "sniffer-list", children: [filteredMedia.map((item) => {
                                        const task = downloads.find((d) => d.url === item.url);
                                        return (_jsxs("div", { className: "sniffer-item", children: [_jsxs("div", { className: "sniffer-item-top", children: [_jsx("span", { className: `badge badge-${item.type}`, children: item.type }), _jsx("span", { className: "sniffer-filename", title: item.url, children: item.filename })] }), _jsxs("div", { className: "sniffer-item-meta", children: [_jsx("span", { children: item.mimeType }), item.size ? _jsx("span", { children: formatBytes(item.size) }) : null] }), _jsxs("div", { className: "sniffer-item-actions", children: [_jsxs("button", { className: "mini-btn", onClick: () => handleCopyUrl(item), title: "URL \uBCF5\uC0AC", children: [_jsx(Copy, { size: 12 }), _jsx("span", { children: copiedId === item.id ? '복사됨' : 'URL' })] }), (item.type === 'video' || item.type === 'stream') &&
                                                            task?.status !== 'completed' && (_jsxs("button", { className: "mini-btn", title: "\uC74C\uC6D0(MP3)\uB9CC \uCD94\uCD9C \uB2E4\uC6B4\uB85C\uB4DC", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item, true), children: [_jsx(Music, { size: 12 }), _jsx("span", { children: "MP3" })] })), task?.status === 'completed' && task.filePath ? (_jsxs("button", { className: "mini-btn mini-btn-play", title: "\uB2E4\uC6B4\uB85C\uB4DC\uB41C \uD30C\uC77C \uBC14\uB85C \uC7AC\uC0DD/\uBCF4\uAE30", onClick: () => onPlayDownloaded(task), children: [_jsx(Play, { size: 12 }), _jsx("span", { children: "\uC7AC\uC0DD / \uBCF4\uAE30" })] })) : (_jsxs("button", { className: "mini-btn mini-btn-primary", title: "\uB2E4\uC6B4\uB85C\uB4DC \uC2DC\uC791", disabled: task?.status === 'downloading', onClick: () => handleDownloadMedia(item), children: [_jsx(Download, { size: 12 }), _jsx("span", { children: task?.status === 'downloading'
                                                                        ? `${task.progress}%`
                                                                        : startedId === item.id
                                                                            ? '시작됨'
                                                                            : '다운로드' })] }))] })] }, item.id));
                                    }), filteredMedia.length === 0 && (_jsxs("div", { className: "empty-state", children: ["\uAC10\uC9C0\uB41C \uBBF8\uB514\uC5B4\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.", _jsx("br", {}), "\uD398\uC774\uC9C0\uB97C \uD0D0\uC0C9\uD558\uAC70\uB098 [DOM \uC2A4\uCE94]\uC744 \uB20C\uB7EC\uBCF4\uC138\uC694."] }))] })] }))] })] }));
}
