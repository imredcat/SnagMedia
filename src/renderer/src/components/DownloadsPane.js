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
export default function DownloadsPane({ tasks, onPlayDownloaded, onEditDownloaded, onTasksChanged }) {
    const [directUrl, setDirectUrl] = useState('');
    const [audioOnly, setAudioOnly] = useState(false);
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const validSelectedIds = useMemo(() => {
        const taskIdSet = new Set(tasks.map((t) => t.id));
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
            setSelectedIds(new Set(tasks.map((t) => t.id)));
        }
    };
    const handleRemoveSelected = async () => {
        if (validSelectedIds.length === 0)
            return;
        const next = await window.snagmedia.removeDownloads(validSelectedIds);
        setSelectedIds(new Set());
        onTasksChanged(next);
    };
    const handleRemoveOne = async (id) => {
        const next = await window.snagmedia.removeDownloads([id]);
        setSelectedIds((prev) => {
            const copy = new Set(prev);
            copy.delete(id);
            return copy;
        });
        onTasksChanged(next);
    };
    const handleClearCompleted = async () => {
        const next = await window.snagmedia.clearCompletedDownloads();
        setSelectedIds(new Set());
        onTasksChanged(next);
    };
    const handleDirectDownload = async (e) => {
        e.preventDefault();
        const url = directUrl.trim();
        if (!url)
            return;
        await window.snagmedia.startDownload({
            url,
            mediaType: audioOnly ? 'audio' : 'page',
            engine: 'ytdlp',
            audioOnly
        });
        setDirectUrl('');
    };
    return (_jsxs("section", { className: "downloads-pane", children: [_jsxs("div", { className: "downloads-toolbar", children: [_jsx("form", { className: "url-form downloads-url-form", onSubmit: handleDirectDownload, children: _jsx("input", { type: "text", className: "url-input downloads-url-input", "aria-label": "\uB2E4\uC6B4\uB85C\uB4DC\uD560 \uBBF8\uB514\uC5B4 \uB610\uB294 \uC6F9\uD398\uC774\uC9C0 URL", value: directUrl, onChange: (e) => setDirectUrl(e.target.value), placeholder: "YouTube, SNS \uB610\uB294 \uBBF8\uB514\uC5B4 URL\uC744 \uBD99\uC5EC\uB123\uC5B4 \uBC14\uB85C \uB2E4\uC6B4\uB85C\uB4DC..." }) }), _jsxs("div", { className: "download-format-toggle", role: "group", "aria-label": "\uB2E4\uC6B4\uB85C\uB4DC \uD615\uC2DD \uC120\uD0DD", children: [_jsxs("button", { type: "button", className: `text-btn ${!audioOnly ? 'text-btn-active' : ''}`, onClick: () => setAudioOnly(false), "aria-pressed": !audioOnly, title: "\uBE44\uB514\uC624(MP4)\uB85C \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Film, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uBE44\uB514\uC624 (MP4)" })] }), _jsxs("button", { type: "button", className: `text-btn ${audioOnly ? 'text-btn-active' : ''}`, onClick: () => setAudioOnly(true), "aria-pressed": audioOnly, title: "\uC601\uC0C1\uC5D0\uC11C MP3 \uC74C\uC6D0\uB9CC \uCD94\uCD9C\uD558\uC5EC \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Music, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC74C\uC6D0\uB9CC (MP3)" })] })] }), _jsxs("button", { className: "text-btn", disabled: !directUrl.trim(), onClick: handleDirectDownload, children: [_jsx(Download, { size: 14 }), _jsx("span", { children: "\uB2E4\uC6B4\uB85C\uB4DC" })] }), tasks.length > 0 && (_jsxs("button", { type: "button", className: "text-btn", onClick: toggleSelectAll, title: allSelected ? '전체 선택 해제' : '전체 선택', children: [allSelected ? _jsx(CheckSquare, { size: 14 }) : _jsx(Square, { size: 14 }), _jsx("span", { children: allSelected ? '선택 해제' : '전체 선택' })] })), validSelectedIds.length > 0 && (_jsxs("button", { type: "button", className: "text-btn download-delete-selected-btn", onClick: handleRemoveSelected, title: "\uC120\uD0DD\uD55C \uB2E4\uC6B4\uB85C\uB4DC \uD56D\uBAA9 \uC0AD\uC81C", children: [_jsx(Trash2, { size: 14 }), _jsxs("span", { children: ["\uC120\uD0DD \uC0AD\uC81C (", validSelectedIds.length, ")"] })] })), _jsx("button", { type: "button", className: "icon-btn", onClick: handleClearCompleted, title: "\uC644\uB8CC/\uCDE8\uC18C \uD56D\uBAA9 \uC815\uB9AC", children: _jsx(Trash2, { size: 14 }) })] }), _jsxs("div", { className: "downloads-list", children: [tasks.map((task) => {
                        const isSelected = selectedIds.has(task.id);
                        return (_jsxs("div", { className: `download-card ${isSelected ? 'is-selected' : ''}`, children: [_jsxs("div", { className: "download-card-top", children: [_jsx("input", { type: "checkbox", className: "download-select-checkbox", checked: isSelected, onChange: () => toggleSelect(task.id), "aria-label": `${task.filename} 선택` }), _jsx("span", { className: `badge badge-engine-${task.engine}`, title: task.engine === 'rust'
                                                ? '일반 파일 직접 다운로드'
                                                : '영상·음원 스트림 추출 다운로드', children: task.engine === 'rust' ? '직접 받기' : '스트림 추출' }), _jsx("span", { className: "download-filename", title: task.filePath || task.url, children: task.filename }), _jsxs("span", { className: `download-status status-${task.status}`, children: [task.status === 'downloading' && `${task.progress}%`, task.status === 'completed' && '완료', task.status === 'canceled' && '취소됨', task.status === 'error' && '오류', task.status === 'queued' && '대기 중'] })] }), _jsx("div", { className: "progress-track", children: _jsx("div", { className: `progress-fill status-${task.status}`, style: { width: `${task.progress}%` } }) }), _jsxs("div", { className: "download-card-bottom", children: [_jsxs("div", { className: "download-meta", children: [_jsxs("span", { children: [formatBytes(task.downloadedBytes), task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ''] }), task.status === 'downloading' && task.speedBps > 0 && (_jsxs("span", { children: [formatBytes(task.speedBps), "/s"] })), task.error && _jsx("span", { className: "download-error", children: task.error })] }), _jsxs("div", { className: "download-actions", children: [task.status === 'downloading' && (_jsxs("button", { className: "mini-btn", onClick: () => window.snagmedia.cancelDownload(task.id), title: "\uCDE8\uC18C", children: [_jsx(XCircle, { size: 12 }), _jsx("span", { children: "\uCDE8\uC18C" })] })), task.status === 'completed' && task.filePath && (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "download-action-btn download-action-play", onClick: () => onPlayDownloaded(task), title: "\uD604\uC7AC \uD654\uBA74\uC5D0\uC11C \uBC14\uB85C \uC7AC\uC0DD / \uBCF4\uAE30", children: [_jsx(Play, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uC7AC\uC0DD / \uBCF4\uAE30" })] }), isEditableDownload(task) && (_jsxs("button", { type: "button", className: "download-action-btn", onClick: () => onEditDownloaded(task), title: "\uD3B8\uC9D1\uAE30\uC5D0\uC11C \uC5F4\uAE30", children: [_jsx(SlidersHorizontal, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uD3B8\uC9D1\uD558\uAE30" })] })), _jsxs("button", { type: "button", className: "download-action-btn", onClick: () => window.snagmedia.showItemInFolder(task.filePath), title: "\uD3F4\uB354\uC5D0\uC11C \uBCF4\uAE30", children: [_jsx(FolderOpen, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uD3F4\uB354 \uC5F4\uAE30" })] })] })), _jsxs("button", { type: "button", className: "download-action-btn download-action-delete", onClick: () => handleRemoveOne(task.id), title: "\uBAA9\uB85D\uC5D0\uC11C \uC0AD\uC81C", "aria-label": `${task.filename} 삭제`, children: [_jsx(Trash2, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uC0AD\uC81C" })] })] })] })] }, task.id));
                    }), tasks.length === 0 && (_jsxs("div", { className: "empty-state", children: ["\uC9C4\uD589 \uC911\uC774\uAC70\uB098 \uC644\uB8CC\uB41C \uB2E4\uC6B4\uB85C\uB4DC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.", _jsx("br", {}), "\uC6F9 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uC11C \uBBF8\uB514\uC5B4\uB97C \uAC10\uC9C0\uD558\uAC70\uB098 \uC0C1\uB2E8\uC5D0 URL\uC744 \uC785\uB825\uD558\uC138\uC694."] }))] })] }));
}
