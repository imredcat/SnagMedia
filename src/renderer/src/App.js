import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Globe, FolderOpen, Download, SlidersHorizontal, RefreshCw, ArrowDownToLine, X, HelpCircle, Settings } from 'lucide-react';
import EditorPane from './components/EditorPane';
import BrowserPane from './components/BrowserPane';
import DownloadsPane from './components/DownloadsPane';
import ExplorerPane from './components/ExplorerPane';
import HelpDialog from './components/HelpDialog';
import QuickMediaDialog from './components/QuickMediaDialog';
import SettingsDialog from './components/SettingsDialog';
import { MESSAGES, resolveLocale } from './i18n';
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
    const [currentDir, setCurrentDir] = useState('');
    const [entries, setEntries] = useState([]);
    const [downloads, setDownloads] = useState([]);
    const [previewItem, setPreviewItem] = useState(null);
    const [editorTabs, setEditorTabs] = useState([]);
    const [activeEditorTabId, setActiveEditorTabId] = useState(null);
    const [updateState, setUpdateState] = useState(null);
    const [updateDismissed, setUpdateDismissed] = useState(false);
    const [helpOpen, setHelpOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settings, setSettings] = useState({
        startPage: 'https://www.google.com',
        theme: 'dark',
        language: 'system'
    });
    const locale = resolveLocale(settings.language ?? 'system');
    const t = MESSAGES[locale];
    const [error, setError] = useState(null);
    const updateDialogRef = useRef(null);
    const updateModalOpen = Boolean(updateState &&
        !updateDismissed &&
        (updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'installing' ||
            (updateState.status === 'error' && updateState.latestVersion)));
    useEffect(() => {
        const dialog = updateDialogRef.current;
        if (!dialog)
            return;
        if (updateModalOpen) {
            if (!dialog.open)
                dialog.showModal();
        }
        else if (dialog.open) {
            dialog.close();
        }
    }, [updateModalOpen]);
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
        const applyTheme = (mode, systemDark) => {
            const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
            document.documentElement.dataset.theme = resolved;
        };
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        applyTheme(settings.theme, mediaQuery.matches);
        const handleSystemChange = (e) => {
            if (settings.theme === 'system') {
                applyTheme('system', e.matches);
            }
        };
        mediaQuery.addEventListener('change', handleSystemChange);
        return () => mediaQuery.removeEventListener('change', handleSystemChange);
    }, [settings.theme]);
    useEffect(() => {
        window.snagmedia.getSettings().then(setSettings).catch(() => { });
        window.snagmedia
            .getDefaultDownloadsDir()
            .then((dir) => loadDirectory(dir))
            .catch((e) => setError(String(e)));
        window.snagmedia.listDownloads().then(setDownloads).catch(() => { });
        window.snagmedia.getUpdateState().then(setUpdateState).catch(() => { });
        const unsubSettings = window.snagmedia.onSettingsUpdated(setSettings);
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
            unsubSettings();
            unsubDownload();
            unsubUpdate();
        };
    }, []);
    const activeDownloadCount = downloads.filter((d) => d.status === 'downloading').length;
    const handleOpenMedia = (entry, _siblings) => {
        setPreviewItem(entry);
    };
    const openEditorTab = (kind, filePath, titleOverride) => {
        if (filePath) {
            const existing = editorTabs.find((t) => t.filePath === filePath && t.kind === kind);
            if (existing) {
                setActiveEditorTabId(existing.id);
                setActiveTab('editor');
                return;
            }
        }
        const id = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const title = titleOverride ||
            (filePath ? filePath.split(/[/\\]/).pop() || filePath : null) ||
            (kind === 'image' ? t.editor.newImage : t.editor.newAudio);
        setEditorTabs((prev) => [...prev, { id, kind, filePath, title }]);
        setActiveEditorTabId(id);
        setActiveTab('editor');
    };
    const handleCloseEditorTab = (tabId) => {
        setEditorTabs((prev) => {
            const idx = prev.findIndex((t) => t.id === tabId);
            const next = prev.filter((t) => t.id !== tabId);
            if (activeEditorTabId === tabId) {
                const fallback = next[Math.min(idx, next.length - 1)] ?? null;
                setActiveEditorTabId(fallback ? fallback.id : null);
            }
            return next;
        });
    };
    const handleUpdateEditorTabFile = (tabId, nextPath) => {
        setEditorTabs((prev) => prev.map((tab) => {
            if (tab.id !== tabId)
                return tab;
            const title = nextPath
                ? nextPath.split(/[/\\]/).pop() || nextPath
                : tab.kind === 'image'
                    ? t.editor.newImage
                    : t.editor.newAudio;
            return { ...tab, filePath: nextPath, title };
        }));
    };
    const handleEditFile = (filePath, filenameOrFallback, mediaTypeFallback = '') => {
        const type = inferMediaType(filenameOrFallback, mediaTypeFallback);
        openEditorTab(type === 'image' ? 'image' : 'audio', filePath);
    };
    const handleEditDownloaded = (task) => {
        if (!task.filePath)
            return;
        handleEditFile(task.filePath, task.filename, task.mediaType);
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
    return (_jsxs("div", { className: "app-shell", children: [_jsxs("header", { className: `titlebar ${isMac ? 'titlebar-mac' : ''}`, children: [_jsxs("div", { className: "brand", children: [_jsx(Download, { size: 16 }), _jsx("span", { children: "SnagMedia" })] }), _jsxs("nav", { className: "mode-tabs", children: [_jsxs("button", { className: activeTab === 'browser' ? 'active' : '', onClick: () => setActiveTab('browser'), children: [_jsx(Globe, { size: 15 }), _jsx("span", { children: t.app.tabBrowser })] }), _jsxs("button", { className: activeTab === 'downloads' ? 'active' : '', onClick: () => setActiveTab('downloads'), children: [_jsx(Download, { size: 15 }), _jsxs("span", { children: [t.app.tabDownloads, activeDownloadCount > 0 ? ` (${activeDownloadCount})` : ''] })] }), _jsxs("button", { className: activeTab === 'explorer' ? 'active' : '', onClick: () => {
                                    setActiveTab('explorer');
                                    if (currentDir)
                                        loadDirectory(currentDir);
                                }, children: [_jsx(FolderOpen, { size: 15 }), _jsx("span", { children: t.app.tabExplorer })] }), _jsxs("button", { className: activeTab === 'editor' ? 'active' : '', onClick: () => setActiveTab('editor'), children: [_jsx(SlidersHorizontal, { size: 15 }), _jsx("span", { children: t.app.tabEditor })] })] }), _jsxs("div", { className: "titlebar-right", children: [_jsxs("button", { type: "button", className: "help-trigger-btn", onClick: () => setSettingsOpen(true), "aria-label": t.app.settings, children: [_jsx(Settings, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.app.settings })] }), _jsxs("button", { type: "button", className: "help-trigger-btn", onClick: () => setHelpOpen(true), "aria-label": t.app.help, children: [_jsx(HelpCircle, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.app.help })] })] })] }), _jsxs("main", { className: "workspace", children: [_jsx("div", { className: activeTab === 'browser' ? 'pane-visible' : 'pane-hidden', children: _jsx(BrowserPane, { isActive: activeTab === 'browser' &&
                                previewItem === null &&
                                !updateModalOpen &&
                                !helpOpen &&
                                !settingsOpen, downloads: downloads, t: t, onPlayDownloaded: handlePlayDownloaded, onRecordingSaved: (savedPath) => openEditorTab('audio', savedPath), onCaptureSaved: (savedPath) => openEditorTab('image', savedPath) }) }), activeTab === 'downloads' && (_jsx(DownloadsPane, { tasks: downloads, t: t, onPlayDownloaded: handlePlayDownloaded, onEditDownloaded: handleEditDownloaded, onTasksChanged: setDownloads })), activeTab === 'explorer' && (_jsx(ExplorerPane, { currentDir: currentDir, entries: entries, error: error, t: t, onNavigateDir: loadDirectory, onOpenMedia: handleOpenMedia, onEditMedia: (entry) => handleEditFile(entry.path, entry.name, entry.mediaType) })), _jsx("div", { className: activeTab === 'editor' ? 'pane-visible' : 'pane-hidden', children: _jsx(EditorPane, { tabs: editorTabs, activeTabId: activeEditorTabId, t: t, onSelectTab: setActiveEditorTabId, onCloseTab: handleCloseEditorTab, onAddTab: (kind) => openEditorTab(kind, null), onUpdateTabFile: handleUpdateEditorTabFile, onOpenDroppedFile: (kind, path) => openEditorTab(kind, path) }) })] }), _jsx(QuickMediaDialog, { item: previewItem, t: t, onClose: () => setPreviewItem(null), onOpenInEditor: (item) => handleEditFile(item.path, item.name, item.mediaType) }), _jsx(HelpDialog, { open: helpOpen, version: updateState?.currentVersion, locale: locale, t: t, onClose: () => setHelpOpen(false) }), _jsx(SettingsDialog, { open: settingsOpen, settings: settings, t: t, onSave: async (next) => {
                    const updated = await window.snagmedia.updateSettings(next);
                    setSettings(updated);
                }, onClose: () => setSettingsOpen(false) }), _jsx("dialog", { ref: updateDialogRef, className: "update-dialog", "aria-labelledby": "update-dialog-title", onCancel: (e) => {
                    if (updateState?.status === 'downloading' || updateState?.status === 'installing') {
                        e.preventDefault();
                        return;
                    }
                    setUpdateDismissed(true);
                }, children: updateState && (_jsxs("div", { className: "update-dialog-box", children: [_jsxs("header", { className: "update-dialog-header", children: [_jsxs("h1", { id: "update-dialog-title", className: "update-dialog-title", children: [_jsx(ArrowDownToLine, { size: 16, "aria-hidden": "true" }), _jsx("span", { children: t.app.newUpdate(updateState.latestVersion ?? '') })] }), updateState.status !== 'downloading' && updateState.status !== 'installing' && (_jsx("button", { type: "button", className: "icon-btn", onClick: () => setUpdateDismissed(true), "aria-label": "\uC5C5\uB370\uC774\uD2B8 \uCC3D \uB2EB\uAE30", children: _jsx(X, { size: 14, "aria-hidden": "true" }) }))] }), _jsxs("div", { className: "update-dialog-body", children: [_jsxs("p", { className: "update-version-meta", children: ["\uD604\uC7AC \uBC84\uC804 v", updateState.currentVersion, " \u2192 \uCD5C\uC2E0 \uBC84\uC804 v", updateState.latestVersion] }), _jsxs("div", { className: "update-notes-box", children: [_jsx("h2", { children: t.app.updateNotesTitle }), _jsx("pre", { className: "update-notes-text", children: updateState.releaseNotes?.trim() || t.app.updateNotesFallback })] }), (updateState.status === 'downloading' || updateState.status === 'installing') && (_jsxs("div", { className: "update-progress-wrap", children: [_jsx("div", { className: "progress-track", children: _jsx("div", { className: "progress-fill status-downloading", style: { width: `${updateState.progress ?? 0}%` } }) }), _jsx("p", { className: "update-progress-label", children: updateState.status === 'installing'
                                                ? t.app.updateInstalling
                                                : t.app.updateDownloading(updateState.progress ?? 0) })] })), updateState.status === 'error' && updateState.error && (_jsx("div", { className: "error-banner", children: updateState.error }))] }), _jsxs("footer", { className: "update-dialog-footer", children: [updateState.status !== 'downloading' && updateState.status !== 'installing' && (_jsx("button", { type: "button", className: "text-btn", onClick: () => setUpdateDismissed(true), children: t.app.later })), _jsxs("button", { type: "button", className: "text-btn editor-save-btn", disabled: updateState.status === 'downloading' || updateState.status === 'installing', onClick: () => window.snagmedia.installUpdate(), autoFocus: true, children: [_jsx(ArrowDownToLine, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: updateState.status === 'downloading'
                                                ? t.app.downloadingBtn(updateState.progress ?? 0)
                                                : updateState.status === 'installing'
                                                    ? t.app.installingBtn
                                                    : t.app.installNow })] })] })] })) }), _jsx("footer", { className: "statusbar", children: _jsxs("div", { className: "status-item", children: [_jsx("span", { children: t.app.itemsCount(entries.length) }), _jsxs("button", { type: "button", className: "status-update-btn", disabled: updateState?.status === 'checking' ||
                                updateState?.status === 'downloading' ||
                                updateState?.status === 'installing', onClick: () => window.snagmedia.checkForUpdates(false), children: [_jsx(RefreshCw, { size: 11, className: updateState?.status === 'checking' ? 'spin' : '', "aria-hidden": "true" }), _jsx("span", { children: updateState?.status === 'checking'
                                        ? t.app.updateChecking
                                        : updateState?.status === 'up-to-date'
                                            ? t.app.updateUpToDate(updateState.currentVersion)
                                            : updateState?.status === 'error'
                                                ? t.app.updateError
                                                : t.app.updateCheck(updateState?.currentVersion ?? '0.1.0') })] })] }) })] }));
}
