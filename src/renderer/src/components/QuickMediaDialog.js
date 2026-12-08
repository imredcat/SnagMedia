import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
export default function QuickMediaDialog({ item, t, onClose, onOpenInEditor }) {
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
    const canEdit = item?.mediaType === 'audio' || item?.mediaType === 'video' || item?.mediaType === 'image';
    return (_jsx("dialog", { ref: dialogRef, className: "quick-media-dialog", "aria-labelledby": "quick-media-title", onCancel: (e) => {
            e.preventDefault();
            handleClose();
        }, onClick: (e) => {
            if (e.target === dialogRef.current) {
                handleClose();
            }
        }, ...{ closedby: 'any' }, children: item && (_jsxs("div", { className: "quick-media-box", children: [_jsxs("header", { className: "quick-media-header", children: [_jsx("h1", { id: "quick-media-title", className: "quick-media-title", title: item.path, children: item.name }), _jsxs("div", { className: "quick-media-actions", children: [canEdit && onOpenInEditor && (_jsxs("button", { type: "button", className: "text-btn", onClick: () => {
                                        const target = item;
                                        handleClose();
                                        onOpenInEditor(target);
                                    }, children: [_jsx(SlidersHorizontal, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.quickMedia.openInEditor })] })), _jsx("button", { type: "button", className: "icon-btn", onClick: handleClose, "aria-label": t.quickMedia.close, title: t.quickMedia.close, autoFocus: true, children: _jsx(X, { size: 15, "aria-hidden": "true" }) })] })] }), _jsxs("div", { className: "quick-media-stage", children: [item.mediaType === 'video' && (_jsx("video", { className: "quick-media-video", src: mediaUrl, controls: true, autoPlay: true }, item.path)), item.mediaType === 'audio' && (_jsxs("div", { className: "quick-media-audio-wrap", children: [_jsx("p", { className: "quick-media-audio-name", children: item.name }), _jsx("audio", { className: "quick-media-audio", src: mediaUrl, controls: true, autoPlay: true }, item.path)] })), item.mediaType === 'image' && (_jsx("img", { className: "quick-media-image", src: mediaUrl, alt: item.name }))] })] })) }));
}
