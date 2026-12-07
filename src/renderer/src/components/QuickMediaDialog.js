import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
export default function QuickMediaDialog({ item, onClose, onOpenInEditor }) {
    const dialogRef = useRef(null);
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog)
            return;
        if (item) {
            if (!dialog.open) {
                dialog.showModal();
            }
        }
        else if (dialog.open) {
            dialog.close();
        }
    }, [item]);
    const handleClose = () => {
        const dialog = dialogRef.current;
        if (dialog?.open) {
            dialog.close();
        }
        onClose();
    };
    const mediaUrl = item ? toMediaUrl(item.path) : '';
    const canEditAudio = item?.mediaType === 'audio' || item?.mediaType === 'video';
    return (_jsx("dialog", { ref: dialogRef, className: "quick-media-dialog", "aria-labelledby": "quick-media-title", onCancel: (e) => {
            e.preventDefault();
            handleClose();
        }, onClick: (e) => {
            if (e.target === dialogRef.current) {
                handleClose();
            }
        }, ...{ closedby: 'any' }, children: item && (_jsxs("div", { className: "quick-media-box", children: [_jsxs("header", { className: "quick-media-header", children: [_jsx("h1", { id: "quick-media-title", className: "quick-media-title", title: item.path, children: item.name }), _jsxs("div", { className: "quick-media-actions", children: [canEditAudio && onOpenInEditor && (_jsxs("button", { type: "button", className: "text-btn", onClick: () => {
                                        const target = item;
                                        handleClose();
                                        onOpenInEditor(target);
                                    }, children: [_jsx(SlidersHorizontal, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uD3B8\uC9D1\uAE30\uC5D0\uC11C \uC5F4\uAE30" })] })), _jsx("button", { type: "button", className: "icon-btn", onClick: handleClose, "aria-label": "\uBBF8\uB9AC\uBCF4\uAE30 \uB2EB\uAE30", title: "\uB2EB\uAE30 (Esc)", autoFocus: true, children: _jsx(X, { size: 15, "aria-hidden": "true" }) })] })] }), _jsxs("div", { className: "quick-media-stage", children: [item.mediaType === 'video' && (_jsx("video", { className: "quick-media-video", src: mediaUrl, controls: true, autoPlay: true }, item.path)), item.mediaType === 'audio' && (_jsxs("div", { className: "quick-media-audio-wrap", children: [_jsx("p", { className: "quick-media-audio-name", children: item.name }), _jsx("audio", { className: "quick-media-audio", src: mediaUrl, controls: true, autoPlay: true }, item.path)] })), item.mediaType === 'image' && (_jsx("img", { className: "quick-media-image", src: mediaUrl, alt: item.name }))] })] })) }));
}
