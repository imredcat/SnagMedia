import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Film, Folder, FolderOpen, Image as ImageIcon, Music, X } from 'lucide-react';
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
function FolderTreeNode({ name, path, depth, selectedDir, expandedDirs, childrenMap, onSelectDir, onToggleExpand }) {
    const isExpanded = expandedDirs.has(path);
    const isSelected = selectedDir === path;
    const subFolders = childrenMap[path] ?? [];
    return (_jsxs("div", { className: "fp-tree-node", children: [_jsxs("div", { className: `fp-tree-row ${isSelected ? 'is-selected' : ''}`, style: { paddingLeft: `${8 + depth * 14}px` }, onClick: () => onSelectDir(path), children: [_jsx("button", { type: "button", className: "fp-tree-chevron", onClick: (e) => {
                            e.stopPropagation();
                            onToggleExpand(path);
                        }, "aria-label": "\uD558\uC704 \uD3F4\uB354 \uD3BC\uCE58\uAE30", children: isExpanded ? _jsx(ChevronDown, { size: 12 }) : _jsx(ChevronRight, { size: 12 }) }), isSelected || isExpanded ? (_jsx(FolderOpen, { size: 14, className: "fp-folder-icon" })) : (_jsx(Folder, { size: 14, className: "fp-folder-icon" })), _jsx("span", { className: "fp-tree-label", title: path, children: name })] }), isExpanded && subFolders.length > 0 && (_jsx("div", { className: "fp-tree-children", children: subFolders.map((sub) => (_jsx(FolderTreeNode, { name: sub.name, path: sub.path, depth: depth + 1, selectedDir: selectedDir, expandedDirs: expandedDirs, childrenMap: childrenMap, onSelectDir: onSelectDir, onToggleExpand: onToggleExpand }, sub.path))) }))] }));
}
export default function FilePickerModal({ isOpen, mode, onSelect, onClose }) {
    const [quickDirs, setQuickDirs] = useState([]);
    const [selectedDir, setSelectedDir] = useState('');
    const [expandedDirs, setExpandedDirs] = useState(new Set());
    const [childrenMap, setChildrenMap] = useState({});
    const [files, setFiles] = useState([]);
    const [selectedFile, setSelectedFile] = useState(null);
    const [loading, setLoading] = useState(false);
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
        if (!isOpen)
            return;
        const onKey = (e) => {
            if (e.key === 'Escape')
                onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);
    if (!isOpen)
        return null;
    return (_jsx("div", { className: "modal-backdrop", onClick: onClose, role: "dialog", "aria-modal": "true", children: _jsxs("div", { className: "fp-modal", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "fp-header", children: [_jsxs("div", { className: "fp-title", children: [mode === 'image' ? _jsx(ImageIcon, { size: 16 }) : _jsx(Music, { size: 16 }), _jsx("span", { children: mode === 'image' ? '이미지 파일 선택' : '오디오 · 비디오 파일 선택' })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": "\uB2EB\uAE30", children: _jsx(X, { size: 15 }) })] }), _jsxs("div", { className: "fp-body", children: [_jsxs("aside", { className: "fp-pane fp-tree-pane", children: [_jsx("div", { className: "fp-pane-title", children: "\uD3F4\uB354" }), _jsx("div", { className: "fp-tree-scroll", children: quickDirs.map((q) => (_jsx(FolderTreeNode, { name: q.label, path: q.path, depth: 0, selectedDir: selectedDir, expandedDirs: expandedDirs, childrenMap: childrenMap, onSelectDir: handleSelectDir, onToggleExpand: handleToggleExpand }, q.path))) })] }), _jsxs("div", { className: "fp-pane fp-list-pane", children: [_jsxs("div", { className: "fp-pane-title", children: [mode === 'image' ? '이미지 파일' : '오디오 / 비디오 파일', " (", files.length, ")"] }), _jsx("div", { className: "fp-list-scroll", children: loading ? (_jsx("div", { className: "fp-empty", children: "\uBD88\uB7EC\uC624\uB294 \uC911..." })) : files.length === 0 ? (_jsx("div", { className: "fp-empty", children: "\uD574\uB2F9 \uD3F4\uB354\uC5D0 \uD45C\uC2DC\uD560 \uD30C\uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4." })) : (files.map((file) => {
                                        const isSelected = selectedFile?.path === file.path;
                                        return (_jsxs("button", { type: "button", className: `fp-file-row ${isSelected ? 'is-selected' : ''}`, onClick: () => setSelectedFile(file), onDoubleClick: () => onSelect(file.path), children: [file.mediaType === 'image' ? (_jsx(ImageIcon, { size: 14 })) : file.mediaType === 'video' ? (_jsx(Film, { size: 14 })) : (_jsx(Music, { size: 14 })), _jsx("span", { className: "fp-file-name", title: file.name, children: file.name }), _jsx("span", { className: "fp-file-size", children: formatBytes(file.size) })] }, file.path));
                                    })) })] }), _jsxs("aside", { className: "fp-pane fp-preview-pane", children: [_jsx("div", { className: "fp-pane-title", children: "\uBBF8\uB9AC\uBCF4\uAE30" }), !selectedFile ? (_jsx("div", { className: "fp-empty", children: "\uD30C\uC77C\uC744 \uC120\uD0DD\uD558\uBA74 \uBBF8\uB9AC\uBCF4\uAE30\uAC00 \uD45C\uC2DC\uB429\uB2C8\uB2E4." })) : (_jsxs("div", { className: "fp-preview-content", children: [selectedFile.mediaType === 'image' && (_jsx("img", { className: "fp-preview-img", src: toMediaUrl(selectedFile.path), alt: selectedFile.name })), selectedFile.mediaType === 'video' && (_jsx("video", { className: "fp-preview-video", src: toMediaUrl(selectedFile.path), controls: true, muted: true, playsInline: true }, selectedFile.path)), selectedFile.mediaType === 'audio' && (_jsxs("div", { className: "fp-preview-audio-box", children: [_jsx(Music, { size: 34, opacity: 0.7 }), _jsx("audio", { className: "fp-preview-audio", src: toMediaUrl(selectedFile.path), controls: true }, selectedFile.path)] })), _jsxs("div", { className: "fp-preview-meta", children: [_jsx("div", { className: "fp-preview-name", children: selectedFile.name }), _jsxs("div", { className: "fp-preview-sub", children: [formatBytes(selectedFile.size), " \u00B7 ", selectedFile.mediaType.toUpperCase()] })] })] }))] })] }), _jsxs("div", { className: "fp-footer", children: [_jsx("span", { className: "fp-footer-path", title: selectedFile?.path ?? selectedDir, children: selectedFile ? selectedFile.path : selectedDir }), _jsxs("div", { className: "fp-footer-actions", children: [_jsx("button", { type: "button", className: "text-btn", onClick: onClose, children: "\uCDE8\uC18C" }), _jsx("button", { type: "button", className: "text-btn editor-save-btn", disabled: !selectedFile, onClick: () => selectedFile && onSelect(selectedFile.path), children: "\uC5F4\uAE30" })] })] })] }) }));
}
