import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Globe, FolderOpen, Download, Cpu, SlidersHorizontal, RefreshCw, ArrowDownToLine, X } from 'lucide-react';
import AudioEditorPane from './components/AudioEditorPane';
import BrowserPane from './components/BrowserPane';
import DownloadsPane from './components/DownloadsPane';
import ExplorerPane from './components/ExplorerPane';
import QuickMediaDialog from './components/QuickMediaDialog';
function inferMediaType(filename, fallback) {
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    if (['mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'm4v'].includes(ext))
        return 'video';
    if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'opus'].includes(ext))
        return 'audio';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif', 'bmp'].includes(ext))
        return 'image';
    if (fallback === 'video' || fallback === 'stream' || fallback === 'page')
        return 'video';
    if (fallback === 'audio')
        return 'audio';
    if (fallback === 'image')
        return 'image';
    return 'other';
}
export default function App() {
    const [activeTab, setActiveTab] = useState('browser');
    const [nativeInfo, setNativeInfo] = useState(null);
    const [currentDir, setCurrentDir] = useState('');
    const [entries, setEntries] = useState([]);
    const [downloads, setDownloads] = useState([]);
    const [previewItem, setPreviewItem] = useState(null);
    const [editorFilePath, setEditorFilePath] = useState(null);
    const [updateState, setUpdateState] = useState(null);
    const [updateDismissed, setUpdateDismissed] = useState(false);
    const [error, setError] = useState(null);
    const isMac = window.snagmedia.getPlatform() === 'darwin';
    const loadDirectory = async (dir) => {
        try {
            setError(null);
            const list = await window.snagmedia.listDirectory(dir);
            setEntries(list);
            setCurrentDir(dir);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };
    useEffect(() => {
        window.snagmedia.getNativeInfo().then(setNativeInfo).catch((e) => setError(String(e)));
        window.snagmedia
            .getDefaultDownloadsDir()
            .then((dir) => loadDirectory(dir))
            .catch((e) => setError(String(e)));
        window.snagmedia.listDownloads().then(setDownloads).catch(() => { });
        window.snagmedia.getUpdateState().then(setUpdateState).catch(() => { });
        const unsubUpdate = window.snagmedia.onUpdateStatus((nextState) => {
            setUpdateState(nextState);
            if (nextState.status === 'available') {
                setUpdateDismissed(false);
            }
        });
        const unsubDownload = window.snagmedia.onDownloadUpdated((updated) => {
            setDownloads((prev) => {
                const idx = prev.findIndex((t) => t.id === updated.id);
                if (idx === -1)
                    return [updated, ...prev];
                const next = [...prev];
                next[idx] = updated;
                return next;
            });
        });
        return () => {
            unsubDownload();
            unsubUpdate();
        };
    }, []);
    const activeDownloadCount = downloads.filter((d) => d.status === 'downloading').length;
    const handleOpenMedia = (entry, _siblings) => {
        setPreviewItem(entry);
    };
    const handlePlayDownloaded = (task) => {
        if (!task.filePath)
            return;
        const mediaType = inferMediaType(task.filename, task.mediaType);
        if (mediaType === 'other') {
            window.snagmedia.showItemInFolder(task.filePath);
            return;
        }
        const entry = {
            name: task.filename,
            path: task.filePath,
            isDir: false,
            size: task.totalBytes || task.downloadedBytes,
            modifiedMs: task.createdAt,
            mediaType
        };
        setPreviewItem(entry);
    };
    return (_jsxs("div", { className: "app-shell", children: [_jsxs("header", { className: `titlebar ${isMac ? 'titlebar-mac' : ''}`, children: [_jsxs("div", { className: "brand", children: [_jsx(Download, { size: 16 }), _jsx("span", { children: "SnagMedia" })] }), _jsxs("nav", { className: "mode-tabs", children: [_jsxs("button", { className: activeTab === 'browser' ? 'active' : '', onClick: () => setActiveTab('browser'), children: [_jsx(Globe, { size: 15 }), _jsx("span", { children: "\uC6F9 \uBE0C\uB77C\uC6B0\uC800" })] }), _jsxs("button", { className: activeTab === 'downloads' ? 'active' : '', onClick: () => setActiveTab('downloads'), children: [_jsx(Download, { size: 15 }), _jsxs("span", { children: ["\uB2E4\uC6B4\uB85C\uB4DC", activeDownloadCount > 0 ? ` (${activeDownloadCount})` : ''] })] }), _jsxs("button", { className: activeTab === 'explorer' ? 'active' : '', onClick: () => {
                                    setActiveTab('explorer');
                                    if (currentDir)
                                        loadDirectory(currentDir);
                                }, children: [_jsx(FolderOpen, { size: 15 }), _jsx("span", { children: "\uD30C\uC77C \uD0D0\uC0C9\uAE30" })] }), _jsxs("button", { className: activeTab === 'editor' ? 'active' : '', onClick: () => setActiveTab('editor'), children: [_jsx(SlidersHorizontal, { size: 15 }), _jsx("span", { children: "\uD3B8\uC9D1\uAE30" })] })] }), _jsx("div", { className: "titlebar-right" })] }), updateState &&
                !updateDismissed &&
                (updateState.status === 'available' ||
                    updateState.status === 'downloading' ||
                    updateState.status === 'installing') && (_jsxs("div", { className: "update-banner", role: "status", "aria-live": "polite", children: [_jsxs("div", { className: "update-banner-info", children: [_jsx(ArrowDownToLine, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: updateState.status === 'downloading'
                                    ? `새 버전 v${updateState.latestVersion} 다운로드 중... (${updateState.progress ?? 0}%)`
                                    : updateState.status === 'installing'
                                        ? `새 버전 v${updateState.latestVersion} 설치 및 재시작 중...`
                                        : `새 버전 v${updateState.latestVersion}이 출시되었습니다. (현재 v${updateState.currentVersion})` })] }), _jsxs("div", { className: "update-banner-actions", children: [_jsx("button", { type: "button", className: "mini-btn mini-btn-primary", disabled: updateState.status !== 'available', onClick: () => window.snagmedia.installUpdate(), children: updateState.status === 'available' ? '다운로드 및 설치' : '진행 중...' }), updateState.status === 'available' && (_jsx("button", { type: "button", className: "icon-btn-sm", "aria-label": "\uC5C5\uB370\uC774\uD2B8 \uC54C\uB9BC \uB2EB\uAE30", onClick: () => setUpdateDismissed(true), children: _jsx(X, { size: 13, "aria-hidden": "true" }) }))] })] })), _jsxs("main", { className: "workspace", children: [_jsx("div", { className: activeTab === 'browser' ? 'pane-visible' : 'pane-hidden', children: _jsx(BrowserPane, { isActive: activeTab === 'browser' && previewItem === null, downloads: downloads, onPlayDownloaded: handlePlayDownloaded, onRecordingSaved: (savedPath) => {
                                setEditorFilePath(savedPath);
                                setActiveTab('editor');
                            } }) }), activeTab === 'downloads' && (_jsx(DownloadsPane, { tasks: downloads, onPlayDownloaded: handlePlayDownloaded })), activeTab === 'explorer' && (_jsx(ExplorerPane, { currentDir: currentDir, entries: entries, error: error, onNavigateDir: loadDirectory, onOpenMedia: handleOpenMedia, onEditMedia: (entry) => {
                            setEditorFilePath(entry.path);
                            setActiveTab('editor');
                        } })), activeTab === 'editor' && (_jsx(AudioEditorPane, { filePath: editorFilePath, onSelectFilePath: setEditorFilePath }))] }), _jsx(QuickMediaDialog, { item: previewItem, onClose: () => setPreviewItem(null), onOpenInEditor: (item) => {
                    setEditorFilePath(item.path);
                    setActiveTab('editor');
                } }), _jsxs("footer", { className: "statusbar", children: [_jsxs("div", { className: "status-item", children: [_jsx(Cpu, { size: 13 }), _jsxs("span", { children: ["\uBBF8\uB514\uC5B4 \uC5D4\uC9C4:", ' ', nativeInfo ? `v${nativeInfo.version} (${nativeInfo.os}/${nativeInfo.arch})` : '연결 중...'] })] }), _jsxs("div", { className: "status-item", children: [_jsxs("span", { children: ["\uD56D\uBAA9 ", entries.length, "\uAC1C"] }), _jsxs("button", { type: "button", className: "status-update-btn", disabled: updateState?.status === 'checking' ||
                                    updateState?.status === 'downloading' ||
                                    updateState?.status === 'installing', onClick: () => window.snagmedia.checkForUpdates(false), title: "\uCD5C\uC2E0 \uBC84\uC804 \uC5C5\uB370\uC774\uD2B8 \uD655\uC778", children: [_jsx(RefreshCw, { size: 11, className: updateState?.status === 'checking' ? 'spin' : '', "aria-hidden": "true" }), _jsx("span", { children: updateState?.status === 'checking'
                                            ? '확인 중...'
                                            : updateState?.status === 'up-to-date'
                                                ? `최신 버전 (v${updateState.currentVersion})`
                                                : updateState?.status === 'error'
                                                    ? '업데이트 확인 실패'
                                                    : `v${updateState?.currentVersion ?? '0.1.0'} · 업데이트 확인` })] })] })] })] }));
}
