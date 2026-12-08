import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Crop, FlipHorizontal, FolderOpen, Image as ImageIcon, Maximize2, RotateCcw, RotateCw, Sliders, Type, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
function applyAbstractToImageData(data, amount) {
    if (amount <= 0)
        return;
    const t = Math.min(100, Math.max(0, amount)) / 100;
    // Quantize color levels from 24 down to 3 as abstract strength increases
    const levels = Math.max(3, Math.round(24 - t * 20));
    const step = 255 / (levels - 1);
    const hueShift = t * 0.45;
    for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];
        // Subtle artistic channel blend + posterization
        const nr = r * (1 - hueShift) + b * hueShift;
        const ng = g * (1 - hueShift * 0.5) + r * (hueShift * 0.5);
        const nb = b * (1 - hueShift) + g * hueShift;
        r = Math.round(Math.round(nr / step) * step);
        g = Math.round(Math.round(ng / step) * step);
        b = Math.round(Math.round(nb / step) * step);
        data[i] = Math.min(255, Math.max(0, r));
        data[i + 1] = Math.min(255, Math.max(0, g));
        data[i + 2] = Math.min(255, Math.max(0, b));
    }
}
export default function ImageEditorPane({ filePath, t, onSelectFilePath }) {
    const displayCanvasRef = useRef(null);
    const workCanvasRef = useRef(null);
    const originalImageRef = useRef(null);
    const undoStackRef = useRef([]);
    const [imgWidth, setImgWidth] = useState(0);
    const [imgHeight, setImgHeight] = useState(0);
    const [resizeW, setResizeW] = useState(0);
    const [resizeH, setResizeH] = useState(0);
    const [lockAspect, setLockAspect] = useState(true);
    const [cropMode, setCropMode] = useState(false);
    const [cropRect, setCropRect] = useState(null);
    const dragStartRef = useRef(null);
    const [textMode, setTextMode] = useState(false);
    const [textValue, setTextValue] = useState('SnagMedia');
    const [textSize, setTextSize] = useState(32);
    const [textColor, setTextColor] = useState('#ffffff');
    const [textBold, setTextBold] = useState(true);
    const [textPos, setTextPos] = useState({ x: 48, y: 64 });
    const [brightness, setBrightness] = useState(100);
    const [contrast, setContrast] = useState(100);
    const [saturation, setSaturation] = useState(100);
    const [abstractLevel, setAbstractLevel] = useState(0);
    const [canUndo, setCanUndo] = useState(false);
    const [zoom, setZoom] = useState(null);
    const [statusMessage, setStatusMessage] = useState(null);
    const [error, setError] = useState(null);
    const renderPreview = () => {
        const work = workCanvasRef.current;
        const display = displayCanvasRef.current;
        if (!work || !display || work.width === 0 || work.height === 0)
            return;
        display.width = work.width;
        display.height = work.height;
        const ctx = display.getContext('2d');
        if (!ctx)
            return;
        ctx.clearRect(0, 0, display.width, display.height);
        ctx.save();
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
        ctx.drawImage(work, 0, 0);
        ctx.restore();
        if (abstractLevel > 0) {
            const imgData = ctx.getImageData(0, 0, display.width, display.height);
            applyAbstractToImageData(imgData.data, abstractLevel);
            ctx.putImageData(imgData, 0, 0);
        }
        if (textMode && textValue.trim()) {
            ctx.save();
            ctx.font = `${textBold ? 'bold ' : ''}${textSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
            ctx.fillStyle = textColor;
            ctx.strokeStyle = 'rgba(0,0,0,0.65)';
            ctx.lineWidth = Math.max(2, Math.round(textSize / 12));
            ctx.lineJoin = 'round';
            ctx.strokeText(textValue, textPos.x, textPos.y);
            ctx.fillText(textValue, textPos.x, textPos.y);
            ctx.restore();
        }
        if (cropMode && cropRect && cropRect.w > 2 && cropRect.h > 2) {
            ctx.save();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fillRect(0, 0, display.width, cropRect.y);
            ctx.fillRect(0, cropRect.y + cropRect.h, display.width, display.height - (cropRect.y + cropRect.h));
            ctx.fillRect(0, cropRect.y, cropRect.x, cropRect.h);
            ctx.fillRect(cropRect.x + cropRect.w, cropRect.y, display.width - (cropRect.x + cropRect.w), cropRect.h);
            ctx.strokeStyle = '#4f8cff';
            ctx.lineWidth = Math.max(2, Math.round(display.width / 450));
            ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
            ctx.restore();
        }
    };
    useEffect(() => {
        renderPreview();
    });
    const pushUndo = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx || work.width === 0 || work.height === 0)
            return;
        const snap = ctx.getImageData(0, 0, work.width, work.height);
        undoStackRef.current.push(snap);
        if (undoStackRef.current.length > 20) {
            undoStackRef.current.shift();
        }
        setCanUndo(true);
    };
    const syncDimensions = (w, h) => {
        setImgWidth(w);
        setImgHeight(h);
        setResizeW(w);
        setResizeH(h);
    };
    useEffect(() => {
        if (!filePath)
            return;
        setError(null);
        setStatusMessage(null);
        undoStackRef.current = [];
        setCanUndo(false);
        setCropMode(false);
        setCropRect(null);
        setTextMode(false);
        setBrightness(100);
        setContrast(100);
        setSaturation(100);
        setAbstractLevel(0);
        setZoom(null);
        const img = new Image();
        img.onload = () => {
            originalImageRef.current = img;
            if (!workCanvasRef.current) {
                workCanvasRef.current = document.createElement('canvas');
            }
            const work = workCanvasRef.current;
            work.width = img.naturalWidth;
            work.height = img.naturalHeight;
            const ctx = work.getContext('2d');
            ctx?.clearRect(0, 0, work.width, work.height);
            ctx?.drawImage(img, 0, 0);
            syncDimensions(work.width, work.height);
            setTextPos({
                x: Math.round(work.width * 0.08),
                y: Math.round(Math.min(work.height * 0.2, 80))
            });
            renderPreview();
        };
        img.onerror = () => {
            setError('이미지를 불러올 수 없습니다.');
        };
        img.src = `${toMediaUrl(filePath)}&t=${Date.now()}`;
    }, [filePath]);
    const handleOpenFile = async () => {
        const selected = await window.snagmedia.selectImageFile();
        if (selected) {
            onSelectFilePath(selected);
        }
    };
    const handleUndo = () => {
        const snap = undoStackRef.current.pop();
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!snap || !work || !ctx)
            return;
        work.width = snap.width;
        work.height = snap.height;
        ctx.putImageData(snap, 0, 0);
        syncDimensions(snap.width, snap.height);
        setCanUndo(undoStackRef.current.length > 0);
        setCropRect(null);
        renderPreview();
    };
    const handleResetAll = () => {
        const img = originalImageRef.current;
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!img || !work || !ctx)
            return;
        pushUndo();
        work.width = img.naturalWidth;
        work.height = img.naturalHeight;
        ctx.clearRect(0, 0, work.width, work.height);
        ctx.drawImage(img, 0, 0);
        syncDimensions(work.width, work.height);
        setBrightness(100);
        setContrast(100);
        setSaturation(100);
        setAbstractLevel(0);
        setZoom(null);
        setCropMode(false);
        setCropRect(null);
        setTextMode(false);
        renderPreview();
    };
    const getCanvasCoords = (e) => {
        const canvas = displayCanvasRef.current;
        if (!canvas)
            return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / Math.max(1, rect.width);
        const scaleY = canvas.height / Math.max(1, rect.height);
        return {
            x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
            y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY))
        };
    };
    const handlePointerDown = (e) => {
        const pt = getCanvasCoords(e);
        if (cropMode) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragStartRef.current = pt;
            setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
        }
        else if (textMode) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragStartRef.current = pt;
            setTextPos(pt);
        }
    };
    const handlePointerMove = (e) => {
        if (!dragStartRef.current)
            return;
        const pt = getCanvasCoords(e);
        if (cropMode) {
            const start = dragStartRef.current;
            setCropRect({
                x: Math.round(Math.min(start.x, pt.x)),
                y: Math.round(Math.min(start.y, pt.y)),
                w: Math.round(Math.abs(pt.x - start.x)),
                h: Math.round(Math.abs(pt.y - start.y))
            });
        }
        else if (textMode) {
            setTextPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
        }
    };
    const handlePointerUp = () => {
        dragStartRef.current = null;
    };
    const handleApplyCrop = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx || !cropRect || cropRect.w < 4 || cropRect.h < 4)
            return;
        pushUndo();
        const cropped = ctx.getImageData(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
        work.width = cropRect.w;
        work.height = cropRect.h;
        ctx.putImageData(cropped, 0, 0);
        syncDimensions(cropRect.w, cropRect.h);
        setCropRect(null);
        setCropMode(false);
        renderPreview();
    };
    const handleApplyResize = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx || resizeW < 1 || resizeH < 1)
            return;
        pushUndo();
        const temp = document.createElement('canvas');
        temp.width = resizeW;
        temp.height = resizeH;
        const tCtx = temp.getContext('2d');
        if (!tCtx)
            return;
        tCtx.drawImage(work, 0, 0, resizeW, resizeH);
        work.width = resizeW;
        work.height = resizeH;
        ctx.clearRect(0, 0, resizeW, resizeH);
        ctx.drawImage(temp, 0, 0);
        syncDimensions(resizeW, resizeH);
        renderPreview();
    };
    const handleRotate90 = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx)
            return;
        pushUndo();
        const temp = document.createElement('canvas');
        temp.width = work.height;
        temp.height = work.width;
        const tCtx = temp.getContext('2d');
        if (!tCtx)
            return;
        tCtx.translate(temp.width / 2, temp.height / 2);
        tCtx.rotate(Math.PI / 2);
        tCtx.drawImage(work, -work.width / 2, -work.height / 2);
        work.width = temp.width;
        work.height = temp.height;
        ctx.clearRect(0, 0, work.width, work.height);
        ctx.drawImage(temp, 0, 0);
        syncDimensions(work.width, work.height);
        renderPreview();
    };
    const handleFlipHorizontal = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx)
            return;
        pushUndo();
        const temp = document.createElement('canvas');
        temp.width = work.width;
        temp.height = work.height;
        const tCtx = temp.getContext('2d');
        if (!tCtx)
            return;
        tCtx.translate(temp.width, 0);
        tCtx.scale(-1, 1);
        tCtx.drawImage(work, 0, 0);
        ctx.clearRect(0, 0, work.width, work.height);
        ctx.drawImage(temp, 0, 0);
        renderPreview();
    };
    const handleBakeText = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx || !textValue.trim())
            return;
        pushUndo();
        ctx.save();
        ctx.font = `${textBold ? 'bold ' : ''}${textSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = textColor;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = Math.max(2, Math.round(textSize / 12));
        ctx.lineJoin = 'round';
        ctx.strokeText(textValue, textPos.x, textPos.y);
        ctx.fillText(textValue, textPos.x, textPos.y);
        ctx.restore();
        setTextMode(false);
        renderPreview();
    };
    const handleBakeFilters = () => {
        const work = workCanvasRef.current;
        const ctx = work?.getContext('2d');
        if (!work || !ctx)
            return;
        pushUndo();
        const temp = document.createElement('canvas');
        temp.width = work.width;
        temp.height = work.height;
        const tCtx = temp.getContext('2d');
        if (!tCtx)
            return;
        tCtx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
        tCtx.drawImage(work, 0, 0);
        tCtx.filter = 'none';
        if (abstractLevel > 0) {
            const imgData = tCtx.getImageData(0, 0, temp.width, temp.height);
            applyAbstractToImageData(imgData.data, abstractLevel);
            tCtx.putImageData(imgData, 0, 0);
        }
        ctx.clearRect(0, 0, work.width, work.height);
        ctx.drawImage(temp, 0, 0);
        setBrightness(100);
        setContrast(100);
        setSaturation(100);
        setAbstractLevel(0);
        setZoom(null);
        renderPreview();
    };
    const handleSave = async () => {
        const display = displayCanvasRef.current;
        if (!display || display.width === 0 || display.height === 0)
            return;
        renderPreview();
        const blob = await new Promise((resolve) => display.toBlob(resolve, 'image/png'));
        if (!blob)
            return;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const stem = filePath
            ? filePath.split(/[/\\]/).pop()?.replace(/\.[^.]+$/, '') || 'capture'
            : 'capture';
        const saved = await window.snagmedia.saveEditedImage(bytes, `${stem}-edited.png`);
        if (saved) {
            setStatusMessage(t.editor.savedMsg(saved.filename));
            setTimeout(() => setStatusMessage(null), 3500);
        }
    };
    const handleZoomIn = () => setZoom((z) => Math.min(4, Number(((z ?? 1) + 0.25).toFixed(2))));
    const handleZoomOut = () => setZoom((z) => Math.max(0.25, Number(((z ?? 1) - 0.25).toFixed(2))));
    return (_jsxs("div", { className: "image-editor-pane", children: [_jsxs("div", { className: "editor-toolbar", children: [_jsxs("button", { type: "button", className: "text-btn", onClick: handleOpenFile, children: [_jsx(FolderOpen, { size: 14 }), _jsx("span", { children: t.editor.openImage })] }), filePath && (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: `text-btn ${cropMode ? 'text-btn-active' : ''}`, onClick: () => {
                                    setCropMode((v) => !v);
                                    setTextMode(false);
                                }, children: [_jsx(Crop, { size: 14 }), _jsx("span", { children: t.editor.crop })] }), cropMode && cropRect && cropRect.w >= 4 && cropRect.h >= 4 && (_jsx("button", { type: "button", className: "text-btn editor-save-btn", onClick: handleApplyCrop, children: _jsx("span", { children: t.editor.applyCrop(cropRect.w, cropRect.h) }) })), _jsxs("button", { type: "button", className: `text-btn ${textMode ? 'text-btn-active' : ''}`, onClick: () => {
                                    setTextMode((v) => !v);
                                    setCropMode(false);
                                }, children: [_jsx(Type, { size: 14 }), _jsx("span", { children: t.editor.text })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: handleRotate90, title: t.editor.rotate, children: [_jsx(RotateCw, { size: 14 }), _jsx("span", { children: t.editor.rotate })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: handleFlipHorizontal, title: t.editor.flip, children: [_jsx(FlipHorizontal, { size: 14 }), _jsx("span", { children: t.editor.flip })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: handleZoomOut, title: t.editor.zoomOut, children: _jsx(ZoomOut, { size: 14 }) }), _jsx("button", { type: "button", className: "text-btn", onClick: () => setZoom(null), title: t.editor.zoomFit, children: _jsx("span", { children: zoom === null ? t.editor.zoomFit : `${Math.round(zoom * 100)}%` }) }), _jsx("button", { type: "button", className: "icon-btn", onClick: handleZoomIn, title: t.editor.zoomIn, children: _jsx(ZoomIn, { size: 14 }) }), _jsxs("button", { type: "button", className: "text-btn", disabled: !canUndo, onClick: handleUndo, children: [_jsx(Undo2, { size: 14 }), _jsx("span", { children: t.editor.undo })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: handleResetAll, children: [_jsx(RotateCcw, { size: 14 }), _jsx("span", { children: t.editor.reset })] }), _jsx("div", { className: "editor-spacer" }), statusMessage && _jsx("span", { className: "image-editor-status", children: statusMessage }), _jsxs("button", { type: "button", className: "text-btn editor-save-btn", onClick: handleSave, children: [_jsx(ArrowDownToLine, { size: 14 }), _jsx("span", { children: t.editor.saveImage })] })] }))] }), error && _jsx("div", { className: "error-banner", children: error }), !filePath ? (_jsxs("div", { className: "empty-state", children: [_jsx(ImageIcon, { size: 32, opacity: 0.5 }), _jsx("p", { children: t.editor.emptyImagePrompt }), _jsxs("button", { type: "button", className: "text-btn", onClick: handleOpenFile, children: [_jsx(FolderOpen, { size: 14 }), _jsx("span", { children: t.editor.openImage })] })] })) : (_jsxs("div", { className: "image-editor-workspace", children: [_jsx("div", { className: "image-editor-canvas-wrap", children: _jsx("canvas", { ref: displayCanvasRef, className: `image-editor-canvas ${zoom !== null ? 'is-zoomed' : ''} ${cropMode ? 'is-crop' : textMode ? 'is-text' : ''}`, style: zoom !== null && imgWidth > 0 && imgHeight > 0
                                ? {
                                    width: `${Math.round(imgWidth * zoom)}px`,
                                    height: `${Math.round(imgHeight * zoom)}px`
                                }
                                : undefined, onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp }) }), _jsxs("aside", { className: "image-editor-sidebar", children: [_jsxs("div", { className: "image-tool-section", children: [_jsxs("h3", { className: "image-tool-title", children: [_jsx(Maximize2, { size: 13 }), _jsxs("span", { children: [t.editor.resize, " (", imgWidth, " \u00D7 ", imgHeight, ")"] })] }), _jsxs("div", { className: "image-resize-row", children: [_jsxs("label", { children: [_jsx("span", { children: t.editor.width }), _jsx("input", { type: "number", min: 1, max: 10000, value: resizeW, onChange: (e) => {
                                                            const nextW = Math.max(1, Number(e.target.value) || 1);
                                                            setResizeW(nextW);
                                                            if (lockAspect && imgWidth > 0) {
                                                                setResizeH(Math.max(1, Math.round((nextW * imgHeight) / imgWidth)));
                                                            }
                                                        } })] }), _jsxs("label", { children: [_jsx("span", { children: t.editor.height }), _jsx("input", { type: "number", min: 1, max: 10000, value: resizeH, onChange: (e) => {
                                                            const nextH = Math.max(1, Number(e.target.value) || 1);
                                                            setResizeH(nextH);
                                                            if (lockAspect && imgHeight > 0) {
                                                                setResizeW(Math.max(1, Math.round((nextH * imgWidth) / imgHeight)));
                                                            }
                                                        } })] })] }), _jsxs("label", { className: "image-check-row", children: [_jsx("input", { type: "checkbox", checked: lockAspect, onChange: (e) => setLockAspect(e.target.checked) }), _jsx("span", { children: t.editor.keepAspect })] }), _jsx("button", { type: "button", className: "text-btn", onClick: handleApplyResize, children: t.editor.applyResize })] }), _jsxs("div", { className: "image-tool-section", children: [_jsxs("h3", { className: "image-tool-title", children: [_jsx(Sliders, { size: 13 }), _jsx("span", { children: t.editor.filtersTitle })] }), _jsxs("label", { className: "image-slider-row", children: [_jsxs("div", { className: "image-slider-head", children: [_jsx("span", { children: t.editor.contrast }), _jsxs("span", { children: [contrast, "%"] })] }), _jsx("input", { type: "range", min: 20, max: 220, value: contrast, onChange: (e) => setContrast(Number(e.target.value)) })] }), _jsxs("label", { className: "image-slider-row", children: [_jsxs("div", { className: "image-slider-head", children: [_jsx("span", { children: t.editor.brightness }), _jsxs("span", { children: [brightness, "%"] })] }), _jsx("input", { type: "range", min: 20, max: 220, value: brightness, onChange: (e) => setBrightness(Number(e.target.value)) })] }), _jsxs("label", { className: "image-slider-row", children: [_jsxs("div", { className: "image-slider-head", children: [_jsx("span", { children: t.editor.saturation }), _jsxs("span", { children: [saturation, "%"] })] }), _jsx("input", { type: "range", min: 0, max: 220, value: saturation, onChange: (e) => setSaturation(Number(e.target.value)) })] }), _jsxs("label", { className: "image-slider-row", children: [_jsxs("div", { className: "image-slider-head", children: [_jsx("span", { children: t.editor.abstract }), _jsxs("span", { children: [abstractLevel, "%"] })] }), _jsx("input", { type: "range", min: 0, max: 100, value: abstractLevel, onChange: (e) => setAbstractLevel(Number(e.target.value)) })] }), _jsxs("div", { className: "image-btn-row", children: [_jsx("button", { type: "button", className: "text-btn", onClick: handleBakeFilters, children: t.editor.applyFilters }), _jsx("button", { type: "button", className: "text-btn", onClick: () => {
                                                    setBrightness(100);
                                                    setContrast(100);
                                                    setSaturation(100);
                                                    setAbstractLevel(0);
                                                }, children: t.editor.reset })] })] }), textMode && (_jsxs("div", { className: "image-tool-section", children: [_jsxs("h3", { className: "image-tool-title", children: [_jsx(Type, { size: 13 }), _jsx("span", { children: t.editor.textTitle })] }), _jsx("input", { type: "text", className: "settings-input", value: textValue, onChange: (e) => setTextValue(e.target.value), placeholder: t.editor.textPlaceholder }), _jsxs("div", { className: "image-resize-row", children: [_jsxs("label", { children: [_jsx("span", { children: t.editor.size }), _jsx("input", { type: "number", min: 10, max: 200, value: textSize, onChange: (e) => setTextSize(Math.max(10, Number(e.target.value) || 16)) })] }), _jsxs("label", { children: [_jsx("span", { children: t.editor.color }), _jsx("input", { type: "color", value: textColor, onChange: (e) => setTextColor(e.target.value) })] })] }), _jsxs("label", { className: "image-check-row", children: [_jsx("input", { type: "checkbox", checked: textBold, onChange: (e) => setTextBold(e.target.checked) }), _jsx("span", { children: t.editor.bold })] }), _jsx("button", { type: "button", className: "text-btn editor-save-btn", onClick: handleBakeText, children: t.editor.applyText })] }))] })] }))] }));
}
