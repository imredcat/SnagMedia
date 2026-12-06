import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Globe, FolderOpen, PlaySquare, Download, Cpu } from 'lucide-react';
import BrowserPane from './components/BrowserPane';
import DownloadsPane from './components/DownloadsPane';
import ExplorerPane from './components/ExplorerPane';
import MediaViewerPane from './components/MediaViewerPane';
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
    const [viewerItem, setViewerItem] = useState(null);
    const [viewerPlaylist, setViewerPlaylist] = useState([]);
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
        const handleRemoveFromPlaylist = (path) => {
            setViewerPlaylist((prev) => {
                const idx = prev.findIndex((item) => item.path === path);
                const next = prev.filter((item) => item.path !== path);
                if (viewerItem?.path === path) {
                    const replacement = next[idx] ?? next[idx - 1] ?? null;
                    setViewerItem(replacement);
                }
                return next;
            });
        };
        const handleAudioExtracted = (mp3Path) => {
            const name = mp3Path.split(/[\\/]/).pop() || 'extracted.mp3';
            const mp3Entry = {
                name,
                path: mp3Path,
                isDir: false,
                size: 0,
                modifiedMs: Date.now(),
                mediaType: 'audio'
            };
            setViewerPlaylist((prev) => prev.some((p) => p.path === mp3Path) ? prev : [...prev, mp3Entry]);
            setViewerItem(mp3Entry);
        };
        return () => unsubDownload();
    }, []);
    const activeDownloadCount = downloads.filter((d) => d.status === 'downloading').length;
    const handleOpenMedia = (entry, siblings) => {
        setViewerItem(entry);
        setViewerPlaylist(siblings);
        setActiveTab('viewer');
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
        const completedMediaPlaylist = downloads
            .filter((d) => d.status === 'completed' && d.filePath)
            .map((d) => ({
            name: d.filename,
            path: d.filePath,
            isDir: false,
            size: d.totalBytes || d.downloadedBytes,
            modifiedMs: d.createdAt,
            mediaType: inferMediaType(d.filename, d.mediaType)
        }))
            .filter((item) => item.mediaType !== 'other');
        setViewerItem(entry);
        setViewerPlaylist(completedMediaPlaylist.length > 0 ? completedMediaPlaylist : [entry]);
        setActiveTab('viewer');
    };
    const handleRemoveFromPlaylist = (path) => {
        setViewerPlaylist((prev) => {
            const idx = prev.findIndex((item) => item.path === path);
            const next = prev.filter((item) => item.path !== path);
            if (viewerItem?.path === path) {
                const replacement = next[idx] ?? next[idx - 1] ?? null;
                setViewerItem(replacement);
            }
            return next;
        });
    };
    const handleAudioExtracted = (mp3Path) => {
        const name = mp3Path.split(/[\\/]/).pop() || 'extracted.mp3';
        const mp3Entry = {
            name,
            path: mp3Path,
            isDir: false,
            size: 0,
            modifiedMs: Date.now(),
            mediaType: 'audio'
        };
        setViewerPlaylist((prev) => prev.some((p) => p.path === mp3Path) ? prev : [...prev, mp3Entry]);
        setViewerItem(mp3Entry);
    };
    return (_jsxs("div", { className: "app-shell", children: [_jsxs("header", { className: `titlebar ${isMac ? 'titlebar-mac' : ''}`, children: [_jsxs("div", { className: "brand", children: [_jsx(Download, { size: 16 }), _jsx("span", { children: "SnagMedia" })] }), _jsxs("nav", { className: "mode-tabs", children: [_jsxs("button", { className: activeTab === 'browser' ? 'active' : '', onClick: () => setActiveTab('browser'), children: [_jsx(Globe, { size: 15 }), _jsx("span", { children: "\uC6F9 \uBE0C\uB77C\uC6B0\uC800" })] }), _jsxs("button", { className: activeTab === 'downloads' ? 'active' : '', onClick: () => setActiveTab('downloads'), children: [_jsx(Download, { size: 15 }), _jsxs("span", { children: ["\uB2E4\uC6B4\uB85C\uB4DC", activeDownloadCount > 0 ? ` (${activeDownloadCount})` : ''] })] }), _jsxs("button", { className: activeTab === 'explorer' ? 'active' : '', onClick: () => {
                                    setActiveTab('explorer');
                                    if (currentDir)
                                        loadDirectory(currentDir);
                                }, children: [_jsx(FolderOpen, { size: 15 }), _jsx("span", { children: "\uD30C\uC77C \uD0D0\uC0C9\uAE30" })] }), _jsxs("button", { className: activeTab === 'viewer' ? 'active' : '', onClick: () => setActiveTab('viewer'), children: [_jsx(PlaySquare, { size: 15 }), _jsx("span", { children: "\uD50C\uB808\uC774\uC5B4 \u00B7 \uBDF0\uC5B4" })] })] }), _jsx("div", { className: "titlebar-right" })] }), _jsxs("main", { className: "workspace", children: [_jsx("div", { className: activeTab === 'browser' ? 'pane-visible' : 'pane-hidden', children: _jsx(BrowserPane, { isActive: activeTab === 'browser', downloads: downloads, onPlayDownloaded: handlePlayDownloaded }) }), activeTab === 'downloads' && (_jsx(DownloadsPane, { tasks: downloads, onPlayDownloaded: handlePlayDownloaded })), activeTab === 'explorer' && (_jsx(ExplorerPane, { currentDir: currentDir, entries: entries, error: error, onNavigateDir: loadDirectory, onOpenMedia: handleOpenMedia })), activeTab === 'viewer' && (_jsx(MediaViewerPane, { currentItem: viewerItem, playlist: viewerPlaylist, onSelectItem: setViewerItem, onRemoveFromPlaylist: handleRemoveFromPlaylist, onAudioExtracted: handleAudioExtracted }))] }), _jsxs("footer", { className: "statusbar", children: [_jsxs("div", { className: "status-item", children: [_jsx(Cpu, { size: 13 }), _jsxs("span", { children: ["Rust Core:", ' ', nativeInfo ? `v${nativeInfo.version} (${nativeInfo.os}/${nativeInfo.arch})` : '연결 중...'] })] }), _jsx("div", { className: "status-item", children: _jsxs("span", { children: ["\uD56D\uBAA9 ", entries.length, "\uAC1C"] }) })] })] }));
}
