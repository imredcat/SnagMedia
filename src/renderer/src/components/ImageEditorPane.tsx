import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Crop,
  FlipHorizontal,
  FolderOpen,
  Image as ImageIcon,
  Maximize2,
  RotateCcw,
  RotateCw,
  Sliders,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
import type { AppMessages } from '../i18n';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextPlacement {
  x: number;
  y: number;
}

function applyAbstractToImageData(data: Uint8ClampedArray, amount: number): void {
  if (amount <= 0) return;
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

export default function ImageEditorPane({
  filePath,
  t,
  onSelectFilePath
}: {
  filePath: string | null;
  t: AppMessages;
  onSelectFilePath: (path: string | null) => void;
}) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalImageRef = useRef<HTMLImageElement | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);

  const [imgWidth, setImgWidth] = useState(0);
  const [imgHeight, setImgHeight] = useState(0);
  const [resizeW, setResizeW] = useState(0);
  const [resizeH, setResizeH] = useState(0);
  const [lockAspect, setLockAspect] = useState(true);

  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [textMode, setTextMode] = useState(false);
  const [textValue, setTextValue] = useState('SnagMedia');
  const [textSize, setTextSize] = useState(32);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBold, setTextBold] = useState(true);
  const [textPos, setTextPos] = useState<TextPlacement>({ x: 48, y: 64 });

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [abstractLevel, setAbstractLevel] = useState(0);

  const [canUndo, setCanUndo] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const renderPreview = () => {
    const work = workCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!work || !display || work.width === 0 || work.height === 0) return;

    display.width = work.width;
    display.height = work.height;
    const ctx = display.getContext('2d');
    if (!ctx) return;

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
      ctx.fillRect(
        0,
        cropRect.y + cropRect.h,
        display.width,
        display.height - (cropRect.y + cropRect.h)
      );
      ctx.fillRect(0, cropRect.y, cropRect.x, cropRect.h);
      ctx.fillRect(
        cropRect.x + cropRect.w,
        cropRect.y,
        display.width - (cropRect.x + cropRect.w),
        cropRect.h
      );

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
    if (!work || !ctx || work.width === 0 || work.height === 0) return;
    const snap = ctx.getImageData(0, 0, work.width, work.height);
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 20) {
      undoStackRef.current.shift();
    }
    setCanUndo(true);
  };

  const syncDimensions = (w: number, h: number) => {
    setImgWidth(w);
    setImgHeight(h);
    setResizeW(w);
    setResizeH(h);
  };

  useEffect(() => {
    if (!filePath) return;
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
    if (!snap || !work || !ctx) return;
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
    if (!img || !work || !ctx) return;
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

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY))
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e);
    if (cropMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = pt;
      setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    } else if (textMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = pt;
      setTextPos(pt);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = getCanvasCoords(e);
    if (cropMode) {
      const start = dragStartRef.current;
      setCropRect({
        x: Math.round(Math.min(start.x, pt.x)),
        y: Math.round(Math.min(start.y, pt.y)),
        w: Math.round(Math.abs(pt.x - start.x)),
        h: Math.round(Math.abs(pt.y - start.y))
      });
    } else if (textMode) {
      setTextPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
    }
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleApplyCrop = () => {
    const work = workCanvasRef.current;
    const ctx = work?.getContext('2d');
    if (!work || !ctx || !cropRect || cropRect.w < 4 || cropRect.h < 4) return;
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
    if (!work || !ctx || resizeW < 1 || resizeH < 1) return;
    pushUndo();
    const temp = document.createElement('canvas');
    temp.width = resizeW;
    temp.height = resizeH;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;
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
    if (!work || !ctx) return;
    pushUndo();
    const temp = document.createElement('canvas');
    temp.width = work.height;
    temp.height = work.width;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;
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
    if (!work || !ctx) return;
    pushUndo();
    const temp = document.createElement('canvas');
    temp.width = work.width;
    temp.height = work.height;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;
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
    if (!work || !ctx || !textValue.trim()) return;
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
    if (!work || !ctx) return;
    pushUndo();
    const temp = document.createElement('canvas');
    temp.width = work.width;
    temp.height = work.height;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;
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
    if (!display || display.width === 0 || display.height === 0) return;
    renderPreview();
    const blob = await new Promise<Blob | null>((resolve) => display.toBlob(resolve, 'image/png'));
    if (!blob) return;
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

  return (
    <div className="image-editor-pane">
      <div className="editor-toolbar">
        <button type="button" className="text-btn" onClick={handleOpenFile}>
          <FolderOpen size={14} />
          <span>{t.editor.openImage}</span>
        </button>

        {filePath && (
          <>
            <button
              type="button"
              className={`text-btn ${cropMode ? 'text-btn-active' : ''}`}
              onClick={() => {
                setCropMode((v) => !v);
                setTextMode(false);
              }}
            >
              <Crop size={14} />
              <span>{t.editor.crop}</span>
            </button>
            {cropMode && cropRect && cropRect.w >= 4 && cropRect.h >= 4 && (
              <button type="button" className="text-btn editor-save-btn" onClick={handleApplyCrop}>
                <span>{t.editor.applyCrop(cropRect.w, cropRect.h)}</span>
              </button>
            )}

            <button
              type="button"
              className={`text-btn ${textMode ? 'text-btn-active' : ''}`}
              onClick={() => {
                setTextMode((v) => !v);
                setCropMode(false);
              }}
            >
              <Type size={14} />
              <span>{t.editor.text}</span>
            </button>

            <button type="button" className="text-btn" onClick={handleRotate90} title={t.editor.rotate}>
              <RotateCw size={14} />
              <span>{t.editor.rotate}</span>
            </button>
            <button type="button" className="text-btn" onClick={handleFlipHorizontal} title={t.editor.flip}>
              <FlipHorizontal size={14} />
              <span>{t.editor.flip}</span>
            </button>

            <button type="button" className="icon-btn" onClick={handleZoomOut} title={t.editor.zoomOut}>
              <ZoomOut size={14} />
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => setZoom(null)}
              title={t.editor.zoomFit}
            >
              <span>{zoom === null ? t.editor.zoomFit : `${Math.round(zoom * 100)}%`}</span>
            </button>
            <button type="button" className="icon-btn" onClick={handleZoomIn} title={t.editor.zoomIn}>
              <ZoomIn size={14} />
            </button>

            <button type="button" className="text-btn" disabled={!canUndo} onClick={handleUndo}>
              <Undo2 size={14} />
              <span>{t.editor.undo}</span>
            </button>
            <button type="button" className="text-btn" onClick={handleResetAll}>
              <RotateCcw size={14} />
              <span>{t.editor.reset}</span>
            </button>

            <div className="editor-spacer" />

            {statusMessage && <span className="image-editor-status">{statusMessage}</span>}

            <button type="button" className="text-btn editor-save-btn" onClick={handleSave}>
              <ArrowDownToLine size={14} />
              <span>{t.editor.saveImage}</span>
            </button>
          </>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      {!filePath ? (
        <div className="empty-state">
          <ImageIcon size={32} opacity={0.5} />
          <p>{t.editor.emptyImagePrompt}</p>
          <button type="button" className="text-btn" onClick={handleOpenFile}>
            <FolderOpen size={14} />
            <span>{t.editor.openImage}</span>
          </button>
        </div>
      ) : (
        <div className="image-editor-workspace">
          <div className="image-editor-canvas-wrap">
            <canvas
              ref={displayCanvasRef}
              className={`image-editor-canvas ${zoom !== null ? 'is-zoomed' : ''} ${cropMode ? 'is-crop' : textMode ? 'is-text' : ''}`}
              style={
                zoom !== null && imgWidth > 0 && imgHeight > 0
                  ? {
                      width: `${Math.round(imgWidth * zoom)}px`,
                      height: `${Math.round(imgHeight * zoom)}px`
                    }
                  : undefined
              }
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            />
          </div>

          <aside className="image-editor-sidebar">
            <div className="image-tool-section">
              <h3 className="image-tool-title">
                <Maximize2 size={13} />
                <span>{t.editor.resize} ({imgWidth} × {imgHeight})</span>
              </h3>
              <div className="image-resize-row">
                <label>
                  <span>{t.editor.width}</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={resizeW}
                    onChange={(e) => {
                      const nextW = Math.max(1, Number(e.target.value) || 1);
                      setResizeW(nextW);
                      if (lockAspect && imgWidth > 0) {
                        setResizeH(Math.max(1, Math.round((nextW * imgHeight) / imgWidth)));
                      }
                    }}
                  />
                </label>
                <label>
                  <span>{t.editor.height}</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={resizeH}
                    onChange={(e) => {
                      const nextH = Math.max(1, Number(e.target.value) || 1);
                      setResizeH(nextH);
                      if (lockAspect && imgHeight > 0) {
                        setResizeW(Math.max(1, Math.round((nextH * imgWidth) / imgHeight)));
                      }
                    }}
                  />
                </label>
              </div>
              <label className="image-check-row">
                <input
                  type="checkbox"
                  checked={lockAspect}
                  onChange={(e) => setLockAspect(e.target.checked)}
                />
                <span>{t.editor.keepAspect}</span>
              </label>
              <button type="button" className="text-btn" onClick={handleApplyResize}>
                {t.editor.applyResize}
              </button>
            </div>

            <div className="image-tool-section">
              <h3 className="image-tool-title">
                <Sliders size={13} />
                <span>{t.editor.filtersTitle}</span>
              </h3>

              <label className="image-slider-row">
                <div className="image-slider-head">
                  <span>{t.editor.contrast}</span>
                  <span>{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={220}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                />
              </label>

              <label className="image-slider-row">
                <div className="image-slider-head">
                  <span>{t.editor.brightness}</span>
                  <span>{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={220}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                />
              </label>

              <label className="image-slider-row">
                <div className="image-slider-head">
                  <span>{t.editor.saturation}</span>
                  <span>{saturation}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={220}
                  value={saturation}
                  onChange={(e) => setSaturation(Number(e.target.value))}
                />
              </label>

              <label className="image-slider-row">
                <div className="image-slider-head">
                  <span>{t.editor.abstract}</span>
                  <span>{abstractLevel}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={abstractLevel}
                  onChange={(e) => setAbstractLevel(Number(e.target.value))}
                />
              </label>

              <div className="image-btn-row">
                <button type="button" className="text-btn" onClick={handleBakeFilters}>
                  {t.editor.applyFilters}
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    setBrightness(100);
                    setContrast(100);
                    setSaturation(100);
                    setAbstractLevel(0);
                  }}
                >
                  {t.editor.reset}
                </button>
              </div>
            </div>

            {textMode && (
              <div className="image-tool-section">
                <h3 className="image-tool-title">
                  <Type size={13} />
                  <span>{t.editor.textTitle}</span>
                </h3>
                <input
                  type="text"
                  className="settings-input"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder={t.editor.textPlaceholder}
                />
                <div className="image-resize-row">
                  <label>
                    <span>{t.editor.size}</span>
                    <input
                      type="number"
                      min={10}
                      max={200}
                      value={textSize}
                      onChange={(e) => setTextSize(Math.max(10, Number(e.target.value) || 16))}
                    />
                  </label>
                  <label>
                    <span>{t.editor.color}</span>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                    />
                  </label>
                </div>
                <label className="image-check-row">
                  <input
                    type="checkbox"
                    checked={textBold}
                    onChange={(e) => setTextBold(e.target.checked)}
                  />
                  <span>{t.editor.bold}</span>
                </label>
                <button type="button" className="text-btn editor-save-btn" onClick={handleBakeText}>
                  {t.editor.applyText}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
