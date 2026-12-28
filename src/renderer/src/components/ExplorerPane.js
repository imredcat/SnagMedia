import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, ChevronRight, Folder, FolderOpen, FolderSearch, Grid, List, Pencil, Play, RefreshCw, Search, Trash2, Film, Music, Image as ImageIcon, File as FileIcon, SlidersHorizontal } from 'lucide-react';
export function toMediaUrl(filePath) {
    return `snag-media://local?path=${encodeURIComponent(filePath)}`;
}
function formatBytes(bytes) {
    if (bytes === 0)
        return '-';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function EntryIcon({ type }) {
    if (type === 'folder')
        return _jsx(FolderOpen, { size: 16, color: "#facc15" });
    if (type === 'video')
        return _jsx(Film, { size: 16, color: "#7ab0ff" });
    if (type === 'audio')
        return _jsx(Music, { size: 16, color: "#c084fc" });
    if (type === 'image')
        return _jsx(ImageIcon, { size: 16, color: "#4ade80" });
    return _jsx(FileIcon, { size: 16, color: "#8b93a7" });
}
export default function ExplorerPane(props) {
    const { currentDir, entries, error, t, onNavigateDir, onOpenMedia, onEditMedia } = props;
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [viewMode, setViewMode] = useState('list');
    const [renamingPath, setRenamingPath] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [quickDirs, setQuickDirs] = useState([]);
    const [expandedDirs, setExpandedDirs] = useState({});
    const [treeChildren, setTreeChildren] = useState({});
    const [treeWidth, setTreeWidth] = useState(240);
    const [extractingPath, setExtractingPath] = useState(null);
    const resizingRef = useRef(null);
    const handleExtractAudio = async (entry) => {
        try {
            setExtractingPath(entry.path);
            await window.snagmedia.extractAudioFromVideo(entry.path);
            if (currentDir)
                await onNavigateDir(currentDir);
        }
        catch (err) {
            alert(err instanceof Error ? err.message : String(err));
        }
        finally {
            setExtractingPath(null);
        }
    };
    useEffect(() => {
        window.snagmedia
            .getQuickDirectories()
            .then((dirs) => {
            setQuickDirs(dirs);
            const home = dirs.find((d) => d.label === '홈') ?? dirs[0];
            if (home) {
                setExpandedDirs((prev) => ({ ...prev, [home.path]: true }));
                window.snagmedia
                    .listDirectory(home.path)
                    .then((items) => {
                    setTreeChildren((prev) => ({
                        ...prev,
                        [home.path]: items.filter((item) => item.isDir)
                    }));
                })
                    .catch(() => { });
            }
        })
            .catch(() => { });
    }, []);
    const toggleTreeExpand = async (dirPath) => {
        const nextExpanded = !expandedDirs[dirPath];
        setExpandedDirs((prev) => ({ ...prev, [dirPath]: nextExpanded }));
        if (nextExpanded && !treeChildren[dirPath]) {
            try {
                const items = await window.snagmedia.listDirectory(dirPath);
                setTreeChildren((prev) => ({
                    ...prev,
                    [dirPath]: items.filter((item) => item.isDir)
                }));
            }
            catch {
                // Ignore unreadable directories
            }
        }
    };
    const renderTreeNode = (dirPath, label, depth) => {
        const isExpanded = Boolean(expandedDirs[dirPath]);
        const children = treeChildren[dirPath] ?? [];
        const isCurrent = currentDir === dirPath;
        return (_jsxs("div", { children: [_jsxs("div", { className: `tree-row ${isCurrent ? 'active' : ''}`, style: { paddingLeft: `${8 + depth * 14}px` }, children: [_jsx("button", { className: "tree-toggle", onClick: (e) => {
                                e.stopPropagation();
                                toggleTreeExpand(dirPath);
                            }, title: isExpanded ? t.explorer.collapse : t.explorer.expand, children: isExpanded ? _jsx(ChevronDown, { size: 12 }) : _jsx(ChevronRight, { size: 12 }) }), _jsxs("button", { className: "tree-label", onClick: () => onNavigateDir(dirPath), title: dirPath, children: [isExpanded || isCurrent ? (_jsx(FolderOpen, { size: 14, color: "#facc15" })) : (_jsx(Folder, { size: 14, color: "#8b93a7" })), _jsx("span", { children: label })] })] }), isExpanded &&
                    children.map((child) => renderTreeNode(child.path, child.name, depth + 1))] }, dirPath));
    };
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return entries.filter((e) => {
            if (filter !== 'all' && e.mediaType !== filter)
                return false;
            if (q && !e.name.toLowerCase().includes(q))
                return false;
            return true;
        });
    }, [entries, filter, search]);
    const playableSiblings = useMemo(() => filtered.filter((e) => e.mediaType === 'video' || e.mediaType === 'audio' || e.mediaType === 'image'), [filtered]);
    const handleOpenEntry = (entry) => {
        if (entry.isDir) {
            onNavigateDir(entry.path);
            return;
        }
        if (entry.mediaType === 'video' || entry.mediaType === 'audio' || entry.mediaType === 'image') {
            onOpenMedia(entry, playableSiblings);
        }
        else {
            window.snagmedia.showItemInFolder(entry.path);
        }
    };
    const handleSelectFolder = async () => {
        const picked = await window.snagmedia.selectDirectory();
        if (picked)
            await onNavigateDir(picked);
    };
    const handleGoUp = async () => {
        if (!currentDir)
            return;
        const parent = await window.snagmedia.getParentDir(currentDir);
        if (parent && parent !== currentDir) {
            await onNavigateDir(parent);
        }
    };
    const commitRename = async (oldPath) => {
        const trimmed = renameValue.trim();
        setRenamingPath(null);
        if (!trimmed)
            return;
        await window.snagmedia.renameFile(oldPath, trimmed);
        if (currentDir)
            await onNavigateDir(currentDir);
    };
    const handleTrash = async (entry) => {
        await window.snagmedia.trashFile(entry.path);
        if (currentDir)
            await onNavigateDir(currentDir);
    };
    const getQuickDirLabel = (label) => {
        if (label === '다운로드')
            return t.explorer.quickDirs.downloads;
        if (label === '바탕화면')
            return t.explorer.quickDirs.desktop;
        if (label === '문서')
            return t.explorer.quickDirs.documents;
        if (label === '홈')
            return t.explorer.quickDirs.home;
        return label;
    };
    const homeDir = quickDirs.find((d) => d.label === '홈') ?? quickDirs[0];
    return (_jsxs("section", { className: "explorer-layout", children: [_jsxs("aside", { className: "explorer-tree-panel", style: { width: `${treeWidth}px` }, children: [_jsx("div", { className: "tree-section-title", children: t.explorer.quickMove }), _jsx("div", { className: "quick-dir-list", children: quickDirs.map((dir) => (_jsxs("button", { className: `quick-dir-item ${currentDir === dir.path ? 'active' : ''}`, onClick: () => onNavigateDir(dir.path), title: dir.path, children: [_jsx(FolderOpen, { size: 14, color: "#facc15" }), _jsx("span", { children: getQuickDirLabel(dir.label) })] }, dir.path))) }), _jsx("div", { className: "tree-section-title", children: t.explorer.folderTree }), _jsx("div", { className: "tree-scroll", children: homeDir && renderTreeNode(homeDir.path, getQuickDirLabel(homeDir.label), 0) })] }), _jsx("div", { className: "tree-resizer", onPointerDown: (e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    resizingRef.current = { startX: e.clientX, startWidth: treeWidth };
                    document.body.style.cursor = 'col-resize';
                }, onPointerMove: (e) => {
                    if (!resizingRef.current)
                        return;
                    const delta = e.clientX - resizingRef.current.startX;
                    setTreeWidth(Math.min(480, Math.max(160, resizingRef.current.startWidth + delta)));
                }, onPointerUp: (e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    resizingRef.current = null;
                    document.body.style.cursor = '';
                }, title: t.explorer.resizeDivider }), _jsxs("div", { className: "explorer-pane", children: [_jsxs("div", { className: "explorer-toolbar", children: [_jsx("button", { className: "icon-btn", onClick: handleGoUp, title: t.explorer.up, children: _jsx(ArrowUp, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: handleSelectFolder, title: t.explorer.chooseFolder, children: _jsx(FolderSearch, { size: 14 }) }), _jsx("span", { className: "path-pill", title: currentDir, children: currentDir || t.explorer.loadingPath }), _jsxs("div", { className: "search-box", children: [_jsx(Search, { size: 13 }), _jsx("input", { type: "text", value: search, onChange: (e) => setSearch(e.target.value), placeholder: t.explorer.searchPlaceholder })] }), _jsx("button", { className: "icon-btn", onClick: () => setViewMode((v) => (v === 'list' ? 'grid' : 'list')), title: viewMode === 'list' ? t.explorer.gridView : t.explorer.listView, children: viewMode === 'list' ? _jsx(Grid, { size: 14 }) : _jsx(List, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: () => currentDir && onNavigateDir(currentDir), title: t.explorer.refresh, children: _jsx(RefreshCw, { size: 14 }) })] }), _jsx("div", { className: "explorer-filters", children: [
                            ['all', t.explorer.filters.all],
                            ['video', t.explorer.filters.video],
                            ['audio', t.explorer.filters.audio],
                            ['image', t.explorer.filters.image],
                            ['folder', t.explorer.filters.folder]
                        ].map(([key, label]) => (_jsx("button", { className: filter === key ? 'active' : '', onClick: () => setFilter(key), children: label }, key))) }), error && _jsx("div", { className: "error-banner", children: error }), viewMode === 'list' ? (_jsxs("div", { className: "file-list", children: [filtered.map((entry) => (_jsxs("div", { className: "file-row", draggable: !entry.isDir, onDragStart: (e) => {
                                    if (!entry.isDir) {
                                        e.dataTransfer.setData('text/snagmedia-path', entry.path);
                                        e.dataTransfer.effectAllowed = 'copy';
                                    }
                                }, onDoubleClick: () => handleOpenEntry(entry), children: [_jsx(EntryIcon, { type: entry.mediaType }), _jsx("span", { className: `badge badge-${entry.mediaType}`, children: entry.mediaType }), renamingPath === entry.path ? (_jsx("input", { className: "rename-input", autoFocus: true, value: renameValue, onChange: (e) => setRenameValue(e.target.value), onBlur: () => commitRename(entry.path), onKeyDown: (e) => {
                                            if (e.key === 'Enter')
                                                commitRename(entry.path);
                                            if (e.key === 'Escape')
                                                setRenamingPath(null);
                                        } })) : (_jsx("span", { className: "file-name", children: entry.name })), _jsx("span", { className: "file-size", children: formatBytes(entry.size) }), _jsxs("div", { className: "file-row-actions", children: [(entry.mediaType === 'video' ||
                                                entry.mediaType === 'audio' ||
                                                entry.mediaType === 'image') && (_jsx("button", { className: "icon-btn-sm", onClick: () => handleOpenEntry(entry), title: t.explorer.openPlay, children: _jsx(Play, { size: 12 }) })), (entry.mediaType === 'audio' ||
                                                entry.mediaType === 'video' ||
                                                entry.mediaType === 'image') &&
                                                onEditMedia && (_jsxs("button", { type: "button", className: "mini-btn", onClick: () => onEditMedia(entry), title: t.explorer.edit, children: [_jsx(SlidersHorizontal, { size: 12, "aria-hidden": "true" }), _jsx("span", { children: t.explorer.edit })] })), entry.mediaType === 'video' && (_jsx("button", { className: "icon-btn-sm", disabled: extractingPath === entry.path, onClick: () => handleExtractAudio(entry), title: t.explorer.extractMp3, children: _jsx(Music, { size: 12, className: extractingPath === entry.path ? 'spin' : '' }) })), _jsx("button", { className: "icon-btn-sm", onClick: () => {
                                                    setRenamingPath(entry.path);
                                                    setRenameValue(entry.name);
                                                }, title: t.explorer.rename, children: _jsx(Pencil, { size: 12 }) }), _jsx("button", { className: "icon-btn-sm", onClick: () => handleTrash(entry), title: t.explorer.trash, children: _jsx(Trash2, { size: 12 }) })] })] }, entry.path))), filtered.length === 0 && !error && (_jsx("div", { className: "empty-state", children: t.explorer.empty }))] })) : (_jsx("div", { className: "file-grid", children: filtered.map((entry) => (_jsxs("div", { className: "grid-card", draggable: !entry.isDir, onDragStart: (e) => {
                                if (!entry.isDir) {
                                    e.dataTransfer.setData('text/snagmedia-path', entry.path);
                                    e.dataTransfer.effectAllowed = 'copy';
                                }
                            }, onDoubleClick: () => handleOpenEntry(entry), children: [_jsx("div", { className: "grid-thumb", children: entry.mediaType === 'image' ? (_jsx("img", { src: toMediaUrl(entry.path), alt: entry.name, loading: "lazy" })) : (_jsx(EntryIcon, { type: entry.mediaType })) }), _jsx("div", { className: "grid-title", title: entry.name, children: entry.name })] }, entry.path))) }))] })] }));
}
