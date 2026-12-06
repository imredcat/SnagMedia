import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Music, PlaySquare, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
export default function MediaViewerPane(props) {
    const { currentItem, playlist, onSelectItem, onRemoveFromPlaylist, onAudioExtracted } = props;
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
        return (_jsxs("section", { className: "placeholder-pane", children: [_jsx(PlaySquare, { size: 40, strokeWidth: 1.5 }), _jsx("h2", { children: "\uBE44\uB514\uC624 \u00B7 \uC624\uB514\uC624 \uD50C\uB808\uC774\uC5B4 & \uC774\uBBF8\uC9C0 \uBDF0\uC5B4" }), _jsx("p", { children: "\uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uBE44\uB514\uC624, \uC624\uB514\uC624 \uB610\uB294 \uC774\uBBF8\uC9C0 \uD30C\uC77C\uC744 \uB354\uBE14\uD074\uB9AD\uD558\uBA74 \uC774\uACF3\uC5D0\uC11C \uC7AC\uC0DD\uB429\uB2C8\uB2E4." })] }));
    }
    const mediaUrl = toMediaUrl(currentItem.path);
    return (_jsxs("section", { className: "viewer-pane", children: [_jsxs("div", { className: "viewer-toolbar", children: [_jsxs("div", { className: "viewer-nav", children: [_jsx("button", { className: "icon-btn", disabled: !hasPrev, onClick: goPrev, title: "\uC774\uC804 \uD56D\uBAA9 (\u2190)", children: _jsx(ChevronLeft, { size: 15 }) }), _jsx("button", { className: "icon-btn", disabled: !hasNext, onClick: goNext, title: "\uB2E4\uC74C \uD56D\uBAA9 (\u2192)", children: _jsx(ChevronRight, { size: 15 }) }), _jsx("span", { className: "viewer-title", title: currentItem.path, children: currentItem.name }), playlist.length > 0 && currentIndex >= 0 && (_jsxs("span", { className: "viewer-counter", children: [currentIndex + 1, " / ", playlist.length] }))] }), _jsxs("div", { className: "viewer-controls", children: [currentItem.mediaType === 'video' && (_jsxs("button", { className: "text-btn", disabled: extracting, onClick: async () => {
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
                                }, title: "\uD604\uC7AC \uB3D9\uC601\uC0C1\uC5D0\uC11C MP3 \uC74C\uC6D0\uB9CC \uCD94\uCD9C", children: [_jsx(Music, { size: 13, className: extracting ? 'spin' : '' }), _jsx("span", { children: extracting ? '추출 중...' : '음원 추출' })] })), (currentItem.mediaType === 'video' || currentItem.mediaType === 'audio') && (_jsx("div", { className: "speed-group", children: [0.5, 1, 1.25, 1.5, 2].map((rate) => (_jsxs("button", { className: playbackRate === rate ? 'active' : '', onClick: () => setPlaybackRate(rate), children: [rate, "x"] }, rate))) })), currentItem.mediaType === 'image' && (_jsxs("div", { className: "nav-actions", children: [_jsx("button", { className: "icon-btn", onClick: () => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2)))), title: "\uCD95\uC18C", children: _jsx(ZoomOut, { size: 14 }) }), _jsxs("span", { className: "zoom-label", children: [Math.round(zoom * 100), "%"] }), _jsx("button", { className: "icon-btn", onClick: () => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2)))), title: "\uD655\uB300", children: _jsx(ZoomIn, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: () => setRotation((r) => (r + 90) % 360), title: "90\uB3C4 \uD68C\uC804", children: _jsx(RotateCw, { size: 14 }) }), _jsx("button", { className: "icon-btn", onClick: () => {
                                            setZoom(1);
                                            setRotation(0);
                                        }, title: "\uC6D0\uBCF8 \uD06C\uAE30/\uAC01\uB3C4", children: _jsx(Maximize2, { size: 14 }) })] }))] })] }), _jsxs("div", { className: "viewer-body", children: [_jsxs("div", { className: "viewer-stage", children: [currentItem.mediaType === 'video' && (_jsx("video", { ref: videoRef, src: mediaUrl, controls: true, autoPlay: true, className: "viewer-video", onEnded: goNext }, mediaUrl)), currentItem.mediaType === 'audio' && (_jsxs("div", { className: "audio-stage", children: [_jsx("div", { className: "audio-artwork", children: _jsx(Music, { size: 56, strokeWidth: 1.5 }) }), _jsx("div", { className: "audio-title", children: currentItem.name }), _jsx("audio", { ref: audioRef, src: mediaUrl, controls: true, autoPlay: true, className: "viewer-audio", onEnded: goNext }, mediaUrl)] })), currentItem.mediaType === 'image' && (_jsx("div", { className: "image-stage", onWheel: (e) => {
                                    e.preventDefault();
                                    const delta = e.deltaY < 0 ? 0.1 : -0.1;
                                    setZoom((z) => Math.min(4, Math.max(0.25, Number((z + delta).toFixed(2)))));
                                }, children: _jsx("img", { src: mediaUrl, alt: currentItem.name, className: "viewer-image", style: {
                                        transform: `scale(${zoom}) rotate(${rotation}deg)`
                                    } }) }))] }), playlist.length > 0 && (_jsxs("aside", { className: "viewer-playlist", children: [_jsxs("div", { className: "playlist-header", children: ["\uC7AC\uC0DD\uBAA9\uB85D (", playlist.length, ")"] }), _jsx("div", { className: "playlist-items", children: playlist.map((item) => (_jsxs("div", { className: `playlist-item ${item.path === currentItem.path ? 'active' : ''}`, onClick: () => onSelectItem(item), title: item.name, children: [_jsx("span", { className: `badge badge-${item.mediaType}`, children: item.mediaType }), _jsx("span", { className: "playlist-name", children: item.name }), _jsx("button", { className: "playlist-remove", onClick: (e) => {
                                                e.stopPropagation();
                                                onRemoveFromPlaylist(item.path);
                                            }, title: "\uC7AC\uC0DD\uBAA9\uB85D\uC5D0\uC11C \uC0AD\uC81C", children: _jsx(X, { size: 12 }) })] }, item.path))) })] }))] })] }));
}
