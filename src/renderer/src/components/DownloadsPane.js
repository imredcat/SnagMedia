import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Download, Film, FolderOpen, Music, Play, Trash2, XCircle } from 'lucide-react';
function formatBytes(bytes) {
    if (!bytes || bytes <= 0)
        return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
export default function DownloadsPane({ tasks, onPlayDownloaded }) {
    const [directUrl, setDirectUrl] = useState('');
    const [audioOnly, setAudioOnly] = useState(false);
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
    return (_jsxs("section", { className: "downloads-pane", children: [_jsxs("div", { className: "downloads-toolbar", children: [_jsx("form", { className: "url-form", onSubmit: handleDirectDownload, children: _jsx("input", { type: "text", className: "url-input", value: directUrl, onChange: (e) => setDirectUrl(e.target.value), placeholder: "YouTube, SNS \uB610\uB294 \uBBF8\uB514\uC5B4 URL\uC744 \uBD99\uC5EC\uB123\uC5B4 \uBC14\uB85C \uB2E4\uC6B4\uB85C\uB4DC..." }) }), _jsxs("div", { className: "download-format-toggle", role: "group", "aria-label": "\uB2E4\uC6B4\uB85C\uB4DC \uD615\uC2DD \uC120\uD0DD", children: [_jsxs("button", { type: "button", className: `text-btn ${!audioOnly ? 'text-btn-active' : ''}`, onClick: () => setAudioOnly(false), "aria-pressed": !audioOnly, title: "\uBE44\uB514\uC624(MP4)\uB85C \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Film, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uBE44\uB514\uC624 (MP4)" })] }), _jsxs("button", { type: "button", className: `text-btn ${audioOnly ? 'text-btn-active' : ''}`, onClick: () => setAudioOnly(true), "aria-pressed": audioOnly, title: "\uC601\uC0C1\uC5D0\uC11C MP3 \uC74C\uC6D0\uB9CC \uCD94\uCD9C\uD558\uC5EC \uB2E4\uC6B4\uB85C\uB4DC", children: [_jsx(Music, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC74C\uC6D0\uB9CC (MP3)" })] })] }), _jsxs("button", { className: "text-btn", disabled: !directUrl.trim(), onClick: handleDirectDownload, children: [_jsx(Download, { size: 14 }), _jsx("span", { children: "\uB2E4\uC6B4\uB85C\uB4DC" })] }), _jsx("button", { className: "icon-btn", onClick: () => window.snagmedia.clearCompletedDownloads(), title: "\uC644\uB8CC/\uCDE8\uC18C \uD56D\uBAA9 \uC815\uB9AC", children: _jsx(Trash2, { size: 14 }) })] }), _jsxs("div", { className: "downloads-list", children: [tasks.map((task) => (_jsxs("div", { className: "download-card", children: [_jsxs("div", { className: "download-card-top", children: [_jsx("span", { className: `badge badge-engine-${task.engine}`, title: task.engine === 'rust'
                                            ? '일반 파일 직접 다운로드'
                                            : '영상·음원 스트림 추출 다운로드', children: task.engine === 'rust' ? '직접 받기' : '스트림 추출' }), _jsx("span", { className: "download-filename", title: task.filePath || task.url, children: task.filename }), _jsxs("span", { className: `download-status status-${task.status}`, children: [task.status === 'downloading' && `${task.progress}%`, task.status === 'completed' && '완료', task.status === 'canceled' && '취소됨', task.status === 'error' && '오류', task.status === 'queued' && '대기 중'] })] }), _jsx("div", { className: "progress-track", children: _jsx("div", { className: `progress-fill status-${task.status}`, style: { width: `${task.progress}%` } }) }), _jsxs("div", { className: "download-card-bottom", children: [_jsxs("div", { className: "download-meta", children: [_jsxs("span", { children: [formatBytes(task.downloadedBytes), task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ''] }), task.status === 'downloading' && task.speedBps > 0 && (_jsxs("span", { children: [formatBytes(task.speedBps), "/s"] })), task.error && _jsx("span", { className: "download-error", children: task.error })] }), _jsxs("div", { className: "download-actions", children: [task.status === 'downloading' && (_jsxs("button", { className: "mini-btn", onClick: () => window.snagmedia.cancelDownload(task.id), title: "\uCDE8\uC18C", children: [_jsx(XCircle, { size: 12 }), _jsx("span", { children: "\uCDE8\uC18C" })] })), task.status === 'completed' && task.filePath && (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "download-action-btn download-action-play", onClick: () => onPlayDownloaded(task), title: "\uD604\uC7AC \uD654\uBA74\uC5D0\uC11C \uBC14\uB85C \uC7AC\uC0DD / \uBCF4\uAE30", children: [_jsx(Play, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uC7AC\uC0DD / \uBCF4\uAE30" })] }), _jsxs("button", { type: "button", className: "download-action-btn", onClick: () => window.snagmedia.showItemInFolder(task.filePath), title: "\uD3F4\uB354\uC5D0\uC11C \uBCF4\uAE30", children: [_jsx(FolderOpen, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: "\uD3F4\uB354 \uC5F4\uAE30" })] })] }))] })] })] }, task.id))), tasks.length === 0 && (_jsxs("div", { className: "empty-state", children: ["\uC9C4\uD589 \uC911\uC774\uAC70\uB098 \uC644\uB8CC\uB41C \uB2E4\uC6B4\uB85C\uB4DC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.", _jsx("br", {}), "\uC6F9 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uC11C \uBBF8\uB514\uC5B4\uB97C \uAC10\uC9C0\uD558\uAC70\uB098 \uC0C1\uB2E8\uC5D0 URL\uC744 \uC785\uB825\uD558\uC138\uC694."] }))] })] }));
}
