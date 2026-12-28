import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Music, PlaySquare, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { MESSAGES } from '../i18n';
import { toMediaUrl } from './ExplorerPane';
export default function MediaViewerPane(props) {
    const { currentItem, playlist, t = MESSAGES.ko, onSelectItem, onRemoveFromPlaylist, onAudioExtracted } = props;
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [playbackRate, setPlaybackRate] = useState(1);
    const [extracting, setExtracting] = useState(false);
    const videoRef = useRef(null);
    const audioRef = useRef(null);
    const currentIndex = currentItem
        ? playlist.findIndex((item) => item.path === currentItem.path)
        : -1;
    const hasPrev = currentIndex > 0;
    const hasNext = currentIndex >= 0 && currentIndex < playlist.length - 1;
    const goPrev = () => {
        if (hasPrev)
            onSelectItem(playlist[currentIndex - 1]);
    };
    const goNext = () => {
        if (hasNext)
            onSelectItem(playlist[currentIndex + 1]);
    };
    useEffect(() => {
        setZoom(1);
        setRotation(0);
    }, [currentItem?.path]);
    useEffect(() => {
        if (videoRef.current)
            videoRef.current.playbackRate = playbackRate;
        if (audioRef.current)
            audioRef.current.playbackRate = playbackRate;
    }, [playbackRate, currentItem?.path]);
    useEffect(() => {
        const onKeyDown = (e) => {
            if (!currentItem)
                return;
            if (e.key === 'ArrowLeft')
                goPrev();
            if (e.key === 'ArrowRight')
                goNext();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });
    if (!currentItem) {
        return (_jsxs("section", { className: "placeholder-pane", children: [_jsx(PlaySquare, { size: 40, strokeWidth: 1.5 }), _jsx("h2", { children: t.viewer.emptyTitle }), _jsx("p", { children: t.viewer.emptyDesc })] }));
    }
    const mediaUrl = toMediaUrl(currentItem.path);
    return (_jsxs("section", { className: "viewer-pane", children: [_jsxs("div", { className: "viewer-toolbar", children: [_jsxs("div", { className: "viewer-nav", children: [_jsx("button", { className: "icon-btn", disabled: !hasPrev, onClick: goPrev, title: t.viewer.prevItem, children: _jsx(ChevronLeft, { size: 15 }) }), _jsx("button", { className: "icon-btn", disabled: !hasNext, onClick: goNext, title: t.viewer.nextItem, children: _jsx(ChevronRight, { size: 15 }) }), _jsx("span", { className: "viewer-title", title: currentItem.path, children: currentItem.name }), playlist.length > 0 && currentIndex >= 0 && (_jsxs("span", { className: "viewer-counter", children: [currentIndex + 1, " / ", playlist.length] }))] }), _jsxs("div", { className: "viewer-controls", children: [currentItem.mediaType === 'video' && (_jsxs("button", { className: "text-btn", disabled: extracting, onClick: async () => {
                                    try {
                                        setExtracting(true);
                                        const mp3Path = await window.snagmedia.extractAudioFromVideo(currentItem.path);
                                        onAudioExtracted?.(mp3Path);
                                    }
                                    catch (err) {
                                        alert(err instanceof Error ? err.message : String(err));
                                    }
                                    finally {
                                        setExtracting(false);
                                    }
                                }, title: t.viewer.extractAudioTitle, children: [_jsx(Music, { size: 13, className: extracting ? 'spin' : '' }), _jsx("span", { children: extracting ? t.viewer.extracting : t.viewer.extractAudio })] })), (currentItem.mediaType === 'video' || currentItem.mediaType === 'audio') && (_jsx("div", { className: "speed-group", children: [0.5, 1, 1.25, 1.5, 2].map((rate) => (_jsxs("button", { className: playbackRate === rate ? 'active' : '', onClick: () => setPlaybackRate(rate), children: [rate, "x"] }, rate))) })), currentItem.mediaType === 'image' && (_jsxs("div", { className: "nav-actions", children: [_jsx("button", { className: "icon-btn", onClick: () => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2)))), title: t.viewer.zoomOut, children: _jsx(ZoomOut, { size: 14 }) }), _jsxs("span", { className: "zoom-label", children: [Math.round(zoom * 100), "%"] }), _jsx("button", { className: "icon-btn", onClick: () => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2)))), title: t.viewer.zoomIn, children: _jsx(ZoomIn, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: () => setRotation((r) => (r + 90) % 360), title: t.viewer.rotate90, children: _jsx(RotateCw, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: () => {
                                            setZoom(1);
                                            setRotation(0);
                                        }, title: t.viewer.resetView, children: _jsx(Maximize2, { size: 14 }) })] }))] })] }), _jsxs("div", { className: "viewer-body", children: [_jsxs("div", { className: "viewer-stage", children: [currentItem.mediaType === 'video' && (_jsx("video", { ref: videoRef, src: mediaUrl, controls: true, autoPlay: true, className: "viewer-video", onEnded: goNext }, mediaUrl)), currentItem.mediaType === 'audio' && (_jsxs("div", { className: "audio-stage", children: [_jsx("div", { className: "audio-artwork", children: _jsx(Music, { size: 56, strokeWidth: 1.5 }) }), _jsx("div", { className: "audio-title", children: currentItem.name }), _jsx("audio", { ref: audioRef, src: mediaUrl, controls: true, autoPlay: true, className: "viewer-audio", onEnded: goNext }, mediaUrl)] })), currentItem.mediaType === 'image' && (_jsx("div", { className: "image-stage", onWheel: (e) => {
                                    e.preventDefault();
                                    const delta = e.deltaY < 0 ? 0.1 : -0.1;
                                    setZoom((z) => Math.min(4, Math.max(0.25, Number((z + delta).toFixed(2)))));
                                }, children: _jsx("img", { src: mediaUrl, alt: currentItem.name, className: "viewer-image", style: {
                                        transform: `scale(${zoom}) rotate(${rotation}deg)`
                                    } }) }))] }), playlist.length > 0 && (_jsxs("aside", { className: "viewer-playlist", children: [_jsx("div", { className: "playlist-header", children: t.viewer.playlistTitle(playlist.length) }), _jsx("div", { className: "playlist-items", children: playlist.map((item) => (_jsxs("div", { className: `playlist-item ${item.path === currentItem.path ? 'active' : ''}`, onClick: () => onSelectItem(item), title: item.name, children: [_jsx("span", { className: `badge badge-${item.mediaType}`, children: item.mediaType }), _jsx("span", { className: "playlist-name", children: item.name }), _jsx("button", { className: "playlist-remove", onClick: (e) => {
                                                e.stopPropagation();
                                                onRemoveFromPlaylist(item.path);
                                            }, title: t.viewer.removeFromPlaylist, children: _jsx(X, { size: 12 }) })] }, item.path))) })] }))] })] }));
}
