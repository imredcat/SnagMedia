import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { CheckSquare, Download, Film, FolderOpen, Music, Play, SlidersHorizontal, Square, Trash2, XCircle } from 'lucide-react';
function formatBytes(bytes) {
    if (!bytes || bytes <= 0)
        return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function isEditableDownload(task) {
    if (task.status !== 'completed' || !task.filePath)
        return false;
    const ext = task.filename.split('.').pop()?.toLowerCase() ?? '';
    if ([
        'mp3',
        'wav',
        'flac',
        'aac',
        'ogg',
        'm4a',
        'opus',
        'mp4',
        'mkv',
        'webm',
        'mov',
        'avi',
        'm4v',
        'png',
        'jpg',
        'jpeg',
        'webp',
        'gif',
        'bmp',
        'avif'
    ].includes(ext)) {
        return true;
    }
    return ['video', 'audio', 'image', 'stream', 'page'].includes(task.mediaType);
}
export default function DownloadsPane({ tasks, t, onPlayDownloaded, onEditDownloaded, onTasksChanged }) {
    const [directUrl, setDirectUrl] = useState('');
    const [audioOnly, setAudioOnly] = useState(false);
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [deleteWithFile, setDeleteWithFile] = useState(false);
    const validSelectedIds = useMemo(() => {
        const taskIdSet = new Set(tasks.map((task) => task.id));
        return Array.from(selectedIds).filter((id) => taskIdSet.has(id));
    }, [selectedIds, tasks]);
    const allSelected = tasks.length > 0 && validSelectedIds.length === tasks.length;
    const toggleSelect = (id) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id))
                next.delete(id);
            else
                next.add(id);
            return next;
        });
    };
    const toggleSelectAll = () => {
        if (allSelected) {
            setSelectedIds(new Set());
        }
        else {
            setSelectedIds(new Set(tasks.map((task) => task.id)));
        }
    };
    const handleRemoveSelected = async () => {
        if (validSelectedIds.length === 0)
            return;
        const next = await window.snagmedia.removeDownloads(validSelectedIds, deleteWithFile);
        setSelectedIds(new Set());
        onTasksChanged(next);
    };
    const handleRemoveOne = async (id) => {
        const next = await window.snagmedia.removeDownloads([id], deleteWithFile);
        setSelectedIds((prev) => {
            const copy = new Set(prev);
            copy.delete(id);
            return copy;
        });
        onTasksChanged(next);
    };
    const handleDeleteAll = async () => {
        if (tasks.length === 0)
            return;
        const allIds = tasks.map((task) => task.id);
        const next = await window.snagmedia.removeDownloads(allIds, deleteWithFile);
        setSelectedIds(new Set());
        onTasksChanged(next);
    };
    const handleDirectDownload = async (e) => {
        e.preventDefault();
        let url = directUrl.trim();
        if (!url)
            return;
        if (!/^https?:\/\//i.test(url)) {
            url = `https://${url}`;
        }
        await window.snagmedia.startDownload({
            url,
            mediaType: audioOnly ? 'audio' : 'page',
            engine: 'ytdlp',
            audioOnly
        });
        setDirectUrl('');
    };
    return (_jsxs("section", { className: "downloads-pane", children: [_jsxs("div", { className: "downloads-toolbar", children: [_jsx("form", { className: "url-form downloads-url-form", onSubmit: handleDirectDownload, children: _jsx("input", { type: "text", className: "url-input downloads-url-input", "aria-label": t.downloads.urlPlaceholder, value: directUrl, onChange: (e) => setDirectUrl(e.target.value), placeholder: t.downloads.urlPlaceholder }) }), _jsxs("div", { className: `download-format-slider ${audioOnly ? 'is-audio' : 'is-video'}`, role: "radiogroup", "aria-label": `${t.downloads.videoMp4} / ${t.downloads.audioMp3}`, children: [_jsx("span", { className: "download-format-slider-thumb", "aria-hidden": "true" }), _jsxs("button", { type: "button", role: "radio", "aria-checked": !audioOnly, className: `download-format-option ${!audioOnly ? 'is-active' : ''}`, onClick: () => setAudioOnly(false), children: [_jsx(Film, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.videoMp4 })] }), _jsxs("button", { type: "button", role: "radio", "aria-checked": audioOnly, className: `download-format-option ${audioOnly ? 'is-active' : ''}`, onClick: () => setAudioOnly(true), children: [_jsx(Music, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.audioMp3 })] })] }), _jsxs("button", { type: "button", className: "text-btn", disabled: !directUrl.trim(), onClick: handleDirectDownload, children: [_jsx(Download, { size: 14 }), _jsx("span", { children: t.downloads.download })] }), tasks.length > 0 && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "download-with-file-check", children: [_jsx("input", { type: "checkbox", checked: deleteWithFile, onChange: (e) => setDeleteWithFile(e.target.checked) }), _jsx("span", { children: t.downloads.deleteWithFile })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: toggleSelectAll, children: [allSelected ? _jsx(CheckSquare, { size: 14 }) : _jsx(Square, { size: 14 }), _jsx("span", { children: allSelected ? t.downloads.deselectAll : t.downloads.selectAll })] })] })), validSelectedIds.length > 0 && (_jsxs("button", { type: "button", className: "text-btn download-delete-selected-btn", onClick: handleRemoveSelected, children: [_jsx(Trash2, { size: 14 }), _jsx("span", { children: t.downloads.deleteSelected(validSelectedIds.length) })] })), tasks.length > 0 && (_jsxs("button", { type: "button", className: "text-btn download-delete-selected-btn", onClick: handleDeleteAll, children: [_jsx(Trash2, { size: 14 }), _jsx("span", { children: t.downloads.deleteAll })] }))] }), _jsxs("div", { className: "downloads-list", children: [tasks.map((task) => {
                        const isSelected = selectedIds.has(task.id);
                        return (_jsxs("div", { className: `download-card ${isSelected ? 'is-selected' : ''}`, children: [_jsxs("div", { className: "download-card-top", children: [_jsx("input", { type: "checkbox", className: "download-select-checkbox", checked: isSelected, onChange: () => toggleSelect(task.id), "aria-label": task.filename }), _jsx("span", { className: `badge badge-engine-${task.engine}`, children: task.engine === 'rust' ? t.downloads.directEngine : t.downloads.streamEngine }), _jsx("span", { className: "download-filename", title: task.filePath || task.url, children: task.filename }), _jsxs("span", { className: `download-status status-${task.status}`, children: [task.status === 'downloading' && t.downloads.statusDownloading(task.progress), task.status === 'completed' && t.downloads.statusCompleted, task.status === 'canceled' && t.downloads.statusCanceled, task.status === 'error' && t.downloads.statusError, task.status === 'queued' && t.downloads.statusQueued] })] }), _jsx("div", { className: "progress-track", children: _jsx("div", { className: `progress-fill status-${task.status}`, style: { width: `${task.progress}%` } }) }), task.filePath && (_jsxs("div", { className: "download-path", title: task.filePath, children: [_jsxs("span", { children: [t.downloads.savePath, ":"] }), " ", task.filePath] })), _jsxs("div", { className: "download-card-bottom", children: [_jsxs("div", { className: "download-meta", children: [_jsxs("span", { children: [formatBytes(task.downloadedBytes), task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ''] }), task.status === 'downloading' && task.speedBps > 0 && (_jsxs("span", { children: [formatBytes(task.speedBps), "/s"] })), task.error && _jsx("span", { className: "download-error", children: task.error })] }), _jsxs("div", { className: "download-actions", children: [task.status === 'downloading' && (_jsxs("button", { type: "button", className: "mini-btn", onClick: () => window.snagmedia.cancelDownload(task.id), children: [_jsx(XCircle, { size: 12 }), _jsx("span", { children: t.downloads.cancel })] })), task.status === 'completed' && task.filePath && (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "download-action-btn download-action-play", onClick: () => onPlayDownloaded(task), children: [_jsx(Play, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.playView })] }), isEditableDownload(task) && (_jsxs("button", { type: "button", className: "download-action-btn", onClick: () => onEditDownloaded(task), children: [_jsx(SlidersHorizontal, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.edit })] })), _jsxs("button", { type: "button", className: "download-action-btn", onClick: () => window.snagmedia.showItemInFolder(task.filePath), children: [_jsx(FolderOpen, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.openFolder })] })] })), _jsxs("button", { type: "button", className: "download-action-btn download-action-delete", onClick: () => handleRemoveOne(task.id), "aria-label": `${task.filename} ${t.downloads.deleteOne}`, children: [_jsx(Trash2, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.downloads.deleteOne })] })] })] })] }, task.id));
                    }), tasks.length === 0 && (_jsx("div", { className: "empty-state", style: { whiteSpace: 'pre-line' }, children: t.downloads.empty }))] })] }));
}
