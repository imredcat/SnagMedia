import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Film, Folder, FolderOpen, Image as ImageIcon, Music, Search, X } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0)
        return '0 B';
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024)
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
function FolderTreeNode({ name, path, depth, selectedDir, expandedDirs, childrenMap, expandSubfolderLabel, onSelectDir, onToggleExpand }) {
    const isExpanded = expandedDirs.has(path);
    const isSelected = selectedDir === path;
    const subFolders = childrenMap[path] ?? [];
    return (_jsxs("div", { className: "fp-tree-node", children: [_jsxs("div", { className: `fp-tree-row ${isSelected ? 'is-selected' : ''}`, style: { paddingLeft: `${8 + depth * 14}px` }, onClick: () => onSelectDir(path), children: [_jsx("button", { type: "button", className: "fp-tree-chevron", onClick: (e) => {
                            e.stopPropagation();
                            onToggleExpand(path);
                        }, "aria-label": expandSubfolderLabel, children: isExpanded ? _jsx(ChevronDown, { size: 12 }) : _jsx(ChevronRight, { size: 12 }) }), isSelected || isExpanded ? (_jsx(FolderOpen, { size: 14, className: "fp-folder-icon" })) : (_jsx(Folder, { size: 14, className: "fp-folder-icon" })), _jsx("span", { className: "fp-tree-label", title: path, children: name })] }), isExpanded && subFolders.length > 0 && (_jsx("div", { className: "fp-tree-children", children: subFolders.map((sub) => (_jsx(FolderTreeNode, { name: sub.name, path: sub.path, depth: depth + 1, selectedDir: selectedDir, expandedDirs: expandedDirs, childrenMap: childrenMap, expandSubfolderLabel: expandSubfolderLabel, onSelectDir: onSelectDir, onToggleExpand: onToggleExpand }, sub.path))) }))] }));
}
export default function FilePickerModal({ isOpen, mode, t, onSelect, onClose }) {
    const [quickDirs, setQuickDirs] = useState([]);
    const [selectedDir, setSelectedDir] = useState('');
    const [expandedDirs, setExpandedDirs] = useState(new Set());
    const [childrenMap, setChildrenMap] = useState({});
    const [files, setFiles] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedFile, setSelectedFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const fileRowRefs = useRef({});
    const filteredFiles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q)
            return files;
        return files.filter((f) => f.name.toLowerCase().includes(q));
    }, [files, searchQuery]);
    const matchesMode = (entry) => {
        if (entry.isDir)
            return false;
        if (mode === 'image')
            return entry.mediaType === 'image';
        return entry.mediaType === 'audio' || entry.mediaType === 'video';
    };
    const loadDirectoryEntries = async (dirPath, updateFileList) => {
        if (!dirPath)
            return;
        if (updateFileList)
            setLoading(true);
        try {
            const entries = await window.snagmedia.listDirectory(dirPath);
            const dirsOnly = entries.filter((e) => e.isDir);
            setChildrenMap((prev) => ({ ...prev, [dirPath]: dirsOnly }));
            if (updateFileList) {
                const filtered = entries.filter(matchesMode);
                setFiles(filtered);
                setSelectedFile((curr) => curr && filtered.some((f) => f.path === curr.path) ? curr : filtered[0] ?? null);
            }
        }
        catch {
            if (updateFileList) {
                setFiles([]);
                setSelectedFile(null);
            }
        }
        finally {
            if (updateFileList)
                setLoading(false);
        }
    };
    useEffect(() => {
        if (!isOpen)
            return;
        setSearchQuery('');
        let canceled = false;
        window.snagmedia.getQuickDirectories().then((dirs) => {
            if (canceled || dirs.length === 0)
                return;
            setQuickDirs(dirs);
            const initial = dirs[0].path;
            setSelectedDir(initial);
            setExpandedDirs(new Set([initial]));
            loadDirectoryEntries(initial, true);
        });
        return () => {
            canceled = true;
        };
    }, [isOpen, mode]);
    const handleSelectDir = (dirPath) => {
        setSelectedDir(dirPath);
        loadDirectoryEntries(dirPath, true);
    };
    const handleToggleExpand = (dirPath) => {
        setExpandedDirs((prev) => {
            const next = new Set(prev);
            if (next.has(dirPath)) {
                next.delete(dirPath);
            }
            else {
                next.add(dirPath);
                if (!childrenMap[dirPath]) {
                    loadDirectoryEntries(dirPath, false);
                }
            }
            return next;
        });
    };
    useEffect(() => {
        setSelectedFile((curr) => curr && filteredFiles.some((f) => f.path === curr.path) ? curr : filteredFiles[0] ?? null);
    }, [filteredFiles]);
    useEffect(() => {
        if (!isOpen)
            return;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                onClose();
                return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                if (filteredFiles.length === 0)
                    return;
                e.preventDefault();
                const currIdx = selectedFile
                    ? filteredFiles.findIndex((f) => f.path === selectedFile.path)
                    : -1;
                const nextIdx = e.key === 'ArrowDown'
                    ? currIdx < 0
                        ? 0
                        : Math.min(filteredFiles.length - 1, currIdx + 1)
                    : currIdx < 0
                        ? filteredFiles.length - 1
                        : Math.max(0, currIdx - 1);
                const nextFile = filteredFiles[nextIdx];
                if (nextFile) {
                    setSelectedFile(nextFile);
                    requestAnimationFrame(() => {
                        fileRowRefs.current[nextFile.path]?.scrollIntoView({ block: 'nearest' });
                    });
                }
                return;
            }
            if (e.key === 'Enter' && selectedFile) {
                const tag = e.target?.tagName;
                if (tag === 'INPUT' || tag === 'BODY') {
                    e.preventDefault();
                    onSelect(selectedFile.path);
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose, filteredFiles, selectedFile, onSelect]);
    if (!isOpen)
        return null;
    return (_jsx("div", { className: "modal-backdrop", onClick: onClose, role: "dialog", "aria-modal": "true", children: _jsxs("div", { className: "fp-modal", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "fp-header", children: [_jsxs("div", { className: "fp-title", children: [mode === 'image' ? _jsx(ImageIcon, { size: 16 }) : _jsx(Music, { size: 16 }), _jsx("span", { children: mode === 'image' ? t.filePicker.titleImage : t.filePicker.titleMedia })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": t.filePicker.close, children: _jsx(X, { size: 15 }) })] }), _jsxs("div", { className: "fp-body", children: [_jsxs("aside", { className: "fp-pane fp-tree-pane", children: [_jsx("div", { className: "fp-pane-title", children: t.filePicker.folders }), _jsx("div", { className: "fp-tree-scroll", children: quickDirs.map((q) => {
                                        const label = q.label === '다운로드'
                                            ? t.explorer.quickDirs.downloads
                                            : q.label === '바탕화면'
                                                ? t.explorer.quickDirs.desktop
                                                : q.label === '문서'
                                                    ? t.explorer.quickDirs.documents
                                                    : q.label === '홈'
                                                        ? t.explorer.quickDirs.home
                                                        : q.label;
                                        return (_jsx(FolderTreeNode, { name: label, path: q.path, depth: 0, selectedDir: selectedDir, expandedDirs: expandedDirs, childrenMap: childrenMap, expandSubfolderLabel: t.filePicker.expandSubfolder, onSelectDir: handleSelectDir, onToggleExpand: handleToggleExpand }, q.path));
                                    }) })] }), _jsxs("div", { className: "fp-pane fp-list-pane", children: [_jsxs("div", { className: "fp-pane-title", children: [mode === 'image' ? t.filePicker.imageFiles : t.filePicker.mediaFiles, " (", filteredFiles.length, ")"] }), _jsxs("div", { className: "fp-search-bar", children: [_jsx(Search, { size: 13, className: "fp-search-icon", "aria-hidden": "true" }), _jsx("input", { type: "text", className: "fp-search-input", value: searchQuery, onChange: (e) => setSearchQuery(e.target.value), placeholder: t.filePicker.searchPlaceholder, "aria-label": t.filePicker.searchPlaceholder }), searchQuery && (_jsx("button", { type: "button", className: "fp-search-clear", onClick: () => setSearchQuery(''), "aria-label": t.filePicker.clearSearch, title: t.filePicker.clearSearch, children: _jsx(X, { size: 12 }) }))] }), _jsx("div", { className: "fp-list-scroll", children: loading ? (_jsx("div", { className: "fp-empty", children: t.filePicker.loading })) : files.length === 0 ? (_jsx("div", { className: "fp-empty", children: t.filePicker.empty })) : filteredFiles.length === 0 ? (_jsx("div", { className: "fp-empty", children: t.filePicker.searchEmpty })) : (filteredFiles.map((file) => {
                                        const isSelected = selectedFile?.path === file.path;
                                        return (_jsxs("button", { ref: (el) => {
                                                fileRowRefs.current[file.path] = el;
                                            }, type: "button", className: `fp-file-row ${isSelected ? 'is-selected' : ''}`, onClick: () => setSelectedFile(file), onDoubleClick: () => onSelect(file.path), children: [file.mediaType === 'image' ? (_jsx(ImageIcon, { size: 14 })) : file.mediaType === 'video' ? (_jsx(Film, { size: 14 })) : (_jsx(Music, { size: 14 })), _jsx("span", { className: "fp-file-name", title: file.name, children: file.name }), _jsx("span", { className: "fp-file-size", children: formatBytes(file.size) })] }, file.path));
                                    })) })] }), _jsxs("aside", { className: "fp-pane fp-preview-pane", children: [_jsx("div", { className: "fp-pane-title", children: t.filePicker.preview }), !selectedFile ? (_jsx("div", { className: "fp-empty", children: t.filePicker.previewEmpty })) : (_jsxs("div", { className: "fp-preview-content", children: [selectedFile.mediaType === 'image' && (_jsx("img", { className: "fp-preview-img", src: toMediaUrl(selectedFile.path), alt: selectedFile.name })), selectedFile.mediaType === 'video' && (_jsx("video", { className: "fp-preview-video", src: toMediaUrl(selectedFile.path), controls: true, muted: true, playsInline: true }, selectedFile.path)), selectedFile.mediaType === 'audio' && (_jsxs("div", { className: "fp-preview-audio-box", children: [_jsx(Music, { size: 34, opacity: 0.7 }), _jsx("audio", { className: "fp-preview-audio", src: toMediaUrl(selectedFile.path), controls: true }, selectedFile.path)] })), _jsxs("div", { className: "fp-preview-meta", children: [_jsx("div", { className: "fp-preview-name", children: selectedFile.name }), _jsxs("div", { className: "fp-preview-sub", children: [formatBytes(selectedFile.size), " \u00B7 ", selectedFile.mediaType.toUpperCase()] })] })] }))] })] }), _jsxs("div", { className: "fp-footer", children: [_jsx("span", { className: "fp-footer-path", title: selectedFile?.path ?? selectedDir, children: selectedFile ? selectedFile.path : selectedDir }), _jsxs("div", { className: "fp-footer-actions", children: [_jsx("button", { type: "button", className: "text-btn", onClick: onClose, children: t.filePicker.cancel }), _jsx("button", { type: "button", className: "text-btn editor-save-btn", disabled: !selectedFile, onClick: () => selectedFile && onSelect(selectedFile.path), children: t.filePicker.open })] })] })] }) }));
}
