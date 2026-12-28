import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUp,
  BoxSelect,
  Crop,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Maximize2,
  PaintBucket,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Shapes,
  Sparkles,
  Sliders,
  Trash2,
  Type,
  Undo2,
  Wand2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
import type { AppMessages } from '../i18n';
import RgbaColorPicker from './RgbaColorPicker';
import ToneCurveEditor, { DEFAULT_CURVE_POINTS } from './ToneCurveEditor';
import {
  buildCurveLut,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  hexToRgbaObj,
  isDefaultCurve,
  PHOTO_FILTER_PRESETS,
  rgbaToCss,
  type CurvePoint,
  type RgbaColor
} from './imageEditorUtils';

type EditorTool =
  | 'none'
  | 'select'
  | 'magic'
  | 'eraser'
  | 'pen'
  | 'shape'
  | 'fill'
  | 'crop'
  | 'text';
type SelectShapeKind = 'rect' | 'ellipse' | 'triangle' | 'polygon' | 'lasso';
type ShapeKind = 'rect' | 'circle' | 'line' | 'arrow';
type MagicSelectMode = 'contiguous' | 'global';
type EraserMode = 'brush' | 'magic';
type InspectorTab = 'layers' | 'adjust' | 'filters' | 'resize';

interface Point2D {
  x: number;
  y: number;
}

interface MagicMask {
  width: number;
  height: number;
  mask: Uint8Array;
  count: number;
}

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SelectionRegion {
  kind: SelectShapeKind;
  rect: RectBox;
  points: Point2D[];
}

interface TextLayerData {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: RgbaColor;
  fontFamily: string;
  bold: boolean;
}

interface LayerItem {
  id: string;
  name: string;
  kind: 'raster' | 'text';
  visible: boolean;
  opacity: number;
  canvas: HTMLCanvasElement;
  textData?: TextLayerData;
}

interface LayerMeta {
  id: string;
  name: string;
  kind: 'raster' | 'text';
  visible: boolean;
  opacity: number;
}

interface UndoEntry {
  activeLayerId: string;
  width: number;
  height: number;
  layers: Array<{
    id: string;
    name: string;
    kind: 'raster' | 'text';
    visible: boolean;
    opacity: number;
    imageData: ImageData;
    textData?: TextLayerData;
  }>;
}

interface FloatingSelection {
  rect: RectBox;
  canvas: HTMLCanvasElement;
}

function renderTextToCanvas(canvas: HTMLCanvasElement, td: TextLayerData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!td.text.trim()) return;
  ctx.save();
  ctx.font = `${td.bold ? 'bold ' : ''}${td.fontSize}px ${td.fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = rgbaToCss(td.color);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = Math.max(2, Math.round(td.fontSize / 12));
  ctx.lineJoin = 'round';
  const lines = td.text.split('\n');
  const lineHeight = Math.round(td.fontSize * 1.25);
  lines.forEach((line, idx) => {
    const ly = td.y + idx * lineHeight;
    ctx.strokeText(line, td.x, ly);
    ctx.fillText(line, td.x, ly);
  });
  ctx.restore();
}

function getTextBounds(td: TextLayerData): RectBox {
  const lines = td.text.split('\n');
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  const estW = Math.max(40, Math.round(maxLen * td.fontSize * 0.65));
  const estH = Math.max(td.fontSize, Math.round(lines.length * td.fontSize * 1.25));
  return { x: td.x, y: td.y, w: estW, h: estH };
}

function traceSelectionPath(ctx: CanvasRenderingContext2D, sel: SelectionRegion): void {
  const { kind, rect, points } = sel;
  ctx.beginPath();
  if (kind === 'rect') {
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
  } else if (kind === 'ellipse') {
    ctx.ellipse(
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      Math.max(1, rect.w / 2),
      Math.max(1, rect.h / 2),
      0,
      0,
      Math.PI * 2
    );
  } else if (kind === 'triangle') {
    ctx.moveTo(rect.x + rect.w / 2, rect.y);
    ctx.lineTo(rect.x + rect.w, rect.y + rect.h);
    ctx.lineTo(rect.x, rect.y + rect.h);
    ctx.closePath();
  } else if ((kind === 'lasso' || kind === 'polygon') && points.length >= 2) {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
  }
}

function computePolygonBounds(points: Point2D[]): RectBox {
  if (points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = points[0].x;
  let maxY = points[0].y;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    w: Math.max(1, Math.round(maxX - minX)),
    h: Math.max(1, Math.round(maxY - minY))
  };
}

function drawShapeOnContext(
  ctx: CanvasRenderingContext2D,
  kind: ShapeKind,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeColor: RgbaColor,
  fillColor: RgbaColor,
  fillEnabled: boolean,
  strokeWidth: number
): void {
  ctx.save();
  ctx.strokeStyle = rgbaToCss(strokeColor);
  ctx.fillStyle = rgbaToCss(fillColor);
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);

  if (kind === 'rect') {
    if (fillEnabled) ctx.fillRect(left, top, w, h);
    ctx.strokeRect(left, top, w, h);
  } else if (kind === 'circle') {
    ctx.beginPath();
    ctx.ellipse(left + w / 2, top + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    if (fillEnabled) ctx.fill();
    ctx.stroke();
  } else if (kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  } else if (kind === 'arrow') {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(12, strokeWidth * 3.5);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 6),
      y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 6),
      y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  }
  ctx.restore();
}

export default function ImageEditorPane({
  filePath,
  t,
  onSelectFilePath,
  onRequestPickFile
}: {
  filePath: string | null;
  t: AppMessages;
  onSelectFilePath: (path: string | null) => void;
  onRequestPickFile?: () => void;
}) {
  const paneRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalImageRef = useRef<HTMLImageElement | null>(null);

  const layersRef = useRef<LayerItem[]>([]);
  const [layerMetas, setLayerMetas] = useState<LayerMeta[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string>('layer-base');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('layers');

  const undoStackRef = useRef<UndoEntry[]>([]);
  const redoStackRef = useRef<UndoEntry[]>([]);
  const floatingRef = useRef<FloatingSelection | null>(null);
  const clipboardRef = useRef<HTMLCanvasElement | null>(null);
  const magicMaskRef = useRef<MagicMask | null>(null);
  const [hasMagicMask, setHasMagicMask] = useState(false);

  // Cached Rust-processed composite canvas when adjustments/filters are active
  const processedCompositeRef = useRef<HTMLCanvasElement | null>(null);
  const processJobIdRef = useRef(0);

  const [imgWidth, setImgWidth] = useState(0);
  const [imgHeight, setImgHeight] = useState(0);
  const [resizeW, setResizeW] = useState(0);
  const [resizeH, setResizeH] = useState(0);
  const [wrapSize, setWrapSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  const [tool, setTool] = useState<EditorTool>('none');
  const [selectShape, setSelectShape] = useState<SelectShapeKind>('rect');
  const [selectionRegion, setSelectionRegion] = useState<SelectionRegion | null>(null);
  const [polygonDraft, setPolygonDraft] = useState<Point2D[]>([]);
  const [cropRect, setCropRect] = useState<RectBox | null>(null);

  const dragStartRef = useRef<Point2D | null>(null);
  const lassoPointsRef = useRef<Point2D[]>([]);
  const lastPenPointRef = useRef<Point2D | null>(null);
  const movingSelectionRef = useRef<{
    startPt: Point2D;
    origRect: RectBox;
    origPoints?: Point2D[];
    isTextLayer?: boolean;
    origTextPos?: Point2D;
  } | null>(null);
  const [layerRevision, setLayerRevision] = useState(0);

  // RGBA Foreground / Background colors
  const [fgColor, setFgColor] = useState<RgbaColor>({ r: 239, g: 68, b: 68, a: 255 });
  const [bgColor, setBgColor] = useState<RgbaColor>({ r: 255, g: 255, b: 255, a: 255 });

  const [penColor, setPenColor] = useState<RgbaColor>({ r: 239, g: 68, b: 68, a: 255 });
  const [penSize, setPenSize] = useState(6);

  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [shapeStrokeColor, setShapeStrokeColor] = useState<RgbaColor>({ r: 59, g: 130, b: 246, a: 255 });
  const [shapeFillColor, setShapeFillColor] = useState<RgbaColor>({ r: 59, g: 130, b: 246, a: 180 });
  const [shapeFillEnabled, setShapeFillEnabled] = useState(false);
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState(4);
  const [shapePreview, setShapePreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const [fillColor, setFillColor] = useState<RgbaColor>({ r: 34, g: 197, b: 94, a: 255 });
  const [fillTolerance, setFillTolerance] = useState(28);

  const [magicMode, setMagicMode] = useState<MagicSelectMode>('contiguous');
  const [magicTolerance, setMagicTolerance] = useState(28);
  const [eraserMode, setEraserMode] = useState<EraserMode>('brush');
  const [eraserSize, setEraserSize] = useState(24);
  const [eraserTolerance, setEraserTolerance] = useState(28);

  // Text tool state
  const [textValue, setTextValue] = useState('SnagMedia');
  const [textSize, setTextSize] = useState(32);
  const [textColor, setTextColor] = useState<RgbaColor>({ r: 255, g: 255, b: 255, a: 255 });
  const [textBold, setTextBold] = useState(true);
  const [textFont, setTextFont] = useState<string>(FONT_OPTIONS[0].value);
  const [textPos, setTextPos] = useState<Point2D>({ x: 48, y: 64 });
  const [isEditingText, setIsEditingText] = useState(false);
  const [editingTextLayerId, setEditingTextLayerId] = useState<string | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  // Adjustments & 30 Filters (processed via Rust)
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [hue, setHue] = useState(0);
  const [exposure, setExposure] = useState(0);
  const [sharpness, setSharpness] = useState(0);
  const [abstractLevel, setAbstractLevel] = useState(0);
  const [curvePoints, setCurvePoints] = useState<CurvePoint[]>(DEFAULT_CURVE_POINTS);
  const [activeFilterId, setActiveFilterId] = useState<string>('none');

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasAdjustmentsOrFilter = useMemo(
    () =>
      brightness !== 100 ||
      contrast !== 100 ||
      saturation !== 100 ||
      hue !== 0 ||
      exposure !== 0 ||
      sharpness > 0 ||
      abstractLevel > 0 ||
      !isDefaultCurve(curvePoints) ||
      activeFilterId !== 'none',
    [brightness, contrast, saturation, hue, exposure, sharpness, abstractLevel, curvePoints, activeFilterId]
  );

  const fitScale = useMemo(() => {
    if (imgWidth <= 0 || imgHeight <= 0) return 1;
    const availW = Math.max(120, wrapSize.w - 36);
    const availH = Math.max(120, wrapSize.h - 36);
    return Math.min(availW / imgWidth, availH / imgHeight, 1);
  }, [imgWidth, imgHeight, wrapSize]);

  const effectiveScale = zoom ?? fitScale;
  const displayCssW = Math.max(1, Math.round(imgWidth * effectiveScale));
  const displayCssH = Math.max(1, Math.round(imgHeight * effectiveScale));

  const syncLayerMetas = useCallback(() => {
    setLayerMetas(
      layersRef.current.map((l) => ({
        id: l.id,
        name: l.name,
        kind: l.kind,
        visible: l.visible,
        opacity: l.opacity
      }))
    );
  }, []);

  const getActiveLayer = useCallback((): LayerItem | null => {
    return (
      layersRef.current.find((l) => l.id === activeLayerId) ??
      layersRef.current[layersRef.current.length - 1] ??
      null
    );
  }, [activeLayerId]);

  const snapshotLayersForUndo = useCallback((): UndoEntry | null => {
    const layers = layersRef.current;
    if (layers.length === 0) return null;
    const width = layers[0].canvas.width;
    const height = layers[0].canvas.height;
    if (width === 0 || height === 0) return null;

    const snapLayers = layers
      .map((l) => {
        const ctx = l.canvas.getContext('2d');
        if (!ctx) return null;
        return {
          id: l.id,
          name: l.name,
          kind: l.kind,
          visible: l.visible,
          opacity: l.opacity,
          imageData: ctx.getImageData(0, 0, width, height),
          textData: l.textData ? { ...l.textData, color: { ...l.textData.color } } : undefined
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return { activeLayerId, width, height, layers: snapLayers };
  }, [activeLayerId]);

  const pushUndo = useCallback(() => {
    const snap = snapshotLayersForUndo();
    if (!snap) return;
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 20) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }, [snapshotLayersForUndo]);

  const restoreUndoEntry = useCallback(
    (entry: UndoEntry) => {
      floatingRef.current = null;
      setSelectionRegion(null);
      setPolygonDraft([]);
      setCropRect(null);
      setIsEditingText(false);
      setEditingTextLayerId(null);

      layersRef.current = entry.layers.map((snap) => {
        const c = document.createElement('canvas');
        c.width = entry.width;
        c.height = entry.height;
        c.getContext('2d')?.putImageData(snap.imageData, 0, 0);
        return {
          id: snap.id,
          name: snap.name,
          kind: snap.kind,
          visible: snap.visible,
          opacity: snap.opacity,
          canvas: c,
          textData: snap.textData ? { ...snap.textData, color: { ...snap.textData.color } } : undefined
        };
      });
      setActiveLayerId(entry.activeLayerId);
      syncLayerMetas();
      setImgWidth(entry.width);
      setImgHeight(entry.height);
      setResizeW(entry.width);
      setResizeH(entry.height);
    },
    [syncLayerMetas]
  );

  const commitFloatingSelection = useCallback(() => {
    const floating = floatingRef.current;
    if (!floating) return;
    const layer = getActiveLayer();
    const ctx = layer?.canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(floating.canvas, floating.rect.x, floating.rect.y);
    }
    floatingRef.current = null;
  }, [getActiveLayer]);

  const buildCompositeCanvas = useCallback((): HTMLCanvasElement | null => {
    const layers = layersRef.current;
    if (layers.length === 0) return null;
    const w = layers[0].canvas.width;
    const h = layers[0].canvas.height;
    if (w === 0 || h === 0) return null;

    const comp = document.createElement('canvas');
    comp.width = w;
    comp.height = h;
    const ctx = comp.getContext('2d');
    if (!ctx) return null;

    for (const layer of layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.restore();
      if (floatingRef.current && layer.id === activeLayerId) {
        ctx.drawImage(
          floatingRef.current.canvas,
          floatingRef.current.rect.x,
          floatingRef.current.rect.y
        );
      }
    }
    return comp;
  }, [activeLayerId]);

  const renderPreview = useCallback(() => {
    const display = displayCanvasRef.current;
    const layers = layersRef.current;
    if (!display || layers.length === 0) return;
    const w = layers[0].canvas.width;
    const h = layers[0].canvas.height;
    if (w === 0 || h === 0) return;

    if (display.width !== w) display.width = w;
    if (display.height !== h) display.height = h;
    const ctx = display.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    if (hasAdjustmentsOrFilter && processedCompositeRef.current) {
      ctx.drawImage(processedCompositeRef.current, 0, 0);
    } else {
      for (const layer of layers) {
        if (!layer.visible) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
        ctx.drawImage(layer.canvas, 0, 0);
        ctx.restore();

        if (floatingRef.current && layer.id === activeLayerId) {
          ctx.drawImage(
            floatingRef.current.canvas,
            floatingRef.current.rect.x,
            floatingRef.current.rect.y
          );
        }
      }
    }

    if (tool === 'shape' && shapePreview) {
      drawShapeOnContext(
        ctx,
        shapeKind,
        shapePreview.x1,
        shapePreview.y1,
        shapePreview.x2,
        shapePreview.y2,
        shapeStrokeColor,
        shapeFillColor,
        shapeFillEnabled,
        shapeStrokeWidth
      );
    }

    // Magic selection highlight
    const magicSel = magicMaskRef.current;
    if (magicSel && magicSel.width === w && magicSel.height === h && magicSel.count > 0) {
      const overlay = document.createElement('canvas');
      overlay.width = w;
      overlay.height = h;
      const oCtx = overlay.getContext('2d');
      if (oCtx) {
        const oImg = oCtx.createImageData(w, h);
        const od = oImg.data;
        const m = magicSel.mask;
        for (let pos = 0; pos < m.length; pos++) {
          if (!m[pos]) continue;
          const x = pos % w;
          const y = (pos - x) / w;
          const isEdge =
            x === 0 ||
            y === 0 ||
            x === w - 1 ||
            y === h - 1 ||
            !m[pos - 1] ||
            !m[pos + 1] ||
            !m[pos - w] ||
            !m[pos + w];
          const pIdx = pos * 4;
          if (isEdge) {
            const dash = ((x + y) >> 2) % 2 === 0;
            od[pIdx] = dash ? 255 : 25;
            od[pIdx + 1] = dash ? 255 : 140;
            od[pIdx + 2] = dash ? 255 : 255;
            od[pIdx + 3] = 240;
          } else {
            od[pIdx] = 59;
            od[pIdx + 1] = 130;
            od[pIdx + 2] = 246;
            od[pIdx + 3] = 55;
          }
        }
        oCtx.putImageData(oImg, 0, 0);
        ctx.drawImage(overlay, 0, 0);
      }
    }

    // Selection overlay (rect, ellipse, triangle, lasso, polygon)
    if (selectionRegion && selectionRegion.rect.w > 1 && selectionRegion.rect.h > 1) {
      ctx.save();
      traceSelectionPath(ctx, selectionRegion);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.strokeStyle = '#3b82f6';
      ctx.lineDashOffset = 5;
      ctx.stroke();
      ctx.restore();
    }

    // Polygon draft preview
    if (tool === 'select' && selectShape === 'polygon' && polygonDraft.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(polygonDraft[0].x, polygonDraft[0].y);
      for (let i = 1; i < polygonDraft.length; i++) {
        ctx.lineTo(polygonDraft[i].x, polygonDraft[i].y);
      }
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of polygonDraft) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crop overlay
    if (tool === 'crop' && cropRect && cropRect.w > 2 && cropRect.h > 2) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, w, cropRect.y);
      ctx.fillRect(0, cropRect.y, cropRect.x, cropRect.h);
      ctx.fillRect(cropRect.x + cropRect.w, cropRect.y, w - (cropRect.x + cropRect.w), cropRect.h);
      ctx.fillRect(0, cropRect.y + cropRect.h, w, h - (cropRect.y + cropRect.h));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.restore();
    }
  }, [
    activeLayerId,
    cropRect,
    hasAdjustmentsOrFilter,
    polygonDraft,
    selectShape,
    selectionRegion,
    shapeFillColor,
    shapeFillEnabled,
    shapeKind,
    shapePreview,
    shapeStrokeColor,
    shapeStrokeWidth,
    tool
  ]);

  // Run Rust image processing when adjustments or filter change
  useEffect(() => {
    if (!hasAdjustmentsOrFilter) {
      processedCompositeRef.current = null;
      renderPreview();
      return;
    }

    const comp = buildCompositeCanvas();
    if (!comp) return;
    const ctx = comp.getContext('2d');
    if (!ctx) return;

    const jobId = ++processJobIdRef.current;
    const timer = window.setTimeout(async () => {
      try {
        const imgData = ctx.getImageData(0, 0, comp.width, comp.height);
        const lut = isDefaultCurve(curvePoints) ? undefined : buildCurveLut(curvePoints);
        const outBytes = await window.snagmedia.processImageRgba(
          new Uint8Array(imgData.data.buffer),
          comp.width,
          comp.height,
          {
            brightness,
            contrast,
            saturation,
            hue,
            exposure,
            sharpness,
            abstractLevel,
            curveLut: lut,
            filterId: activeFilterId
          }
        );
        if (jobId !== processJobIdRef.current) return;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = comp.width;
        outCanvas.height = comp.height;
        const outCtx = outCanvas.getContext('2d');
        if (outCtx) {
          const nextImgData = new ImageData(
            new Uint8ClampedArray(outBytes),
            comp.width,
            comp.height
          );
          outCtx.putImageData(nextImgData, 0, 0);
          processedCompositeRef.current = outCanvas;
          renderPreview();
        }
      } catch (err) {
        console.error('Rust image process failed:', err);
      }
    }, 16);

    return () => window.clearTimeout(timer);
  }, [
    abstractLevel,
    activeFilterId,
    brightness,
    buildCompositeCanvas,
    contrast,
    curvePoints,
    exposure,
    hasAdjustmentsOrFilter,
    hue,
    layerMetas,
    layerRevision,
    renderPreview,
    saturation,
    sharpness
  ]);

  useEffect(() => {
    renderPreview();
  }, [renderPreview, layerMetas]);

  // Observe canvas container size to compute exact fitScale without CSS aspect distortion
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const update = () => {
      setWrapSize({ w: wrap.clientWidth, h: wrap.clientHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [filePath]);

  const syncDimensions = (w: number, h: number) => {
    setImgWidth(w);
    setImgHeight(h);
    setResizeW(w);
    setResizeH(h);
  };

  // Load image on filePath change
  useEffect(() => {
    if (!filePath) return;
    setError(null);
    setStatusMessage(null);
    undoStackRef.current = [];
    redoStackRef.current = [];
    floatingRef.current = null;
    processedCompositeRef.current = null;
    magicMaskRef.current = null;
    setHasMagicMask(false);
    setCanUndo(false);
    setCanRedo(false);
    setTool('none');
    setCropRect(null);
    setSelectionRegion(null);
    setPolygonDraft([]);
    setIsEditingText(false);
    setEditingTextLayerId(null);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setHue(0);
    setExposure(0);
    setSharpness(0);
    setAbstractLevel(0);
    setCurvePoints(DEFAULT_CURVE_POINTS);
    setActiveFilterId('none');
    setZoom(null);

    const img = new Image();
    img.onload = () => {
      originalImageRef.current = img;
      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = img.naturalWidth;
      baseCanvas.height = img.naturalHeight;
      const ctx = baseCanvas.getContext('2d');
      ctx?.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
      ctx?.drawImage(img, 0, 0);

      layersRef.current = [
        {
          id: 'layer-base',
          name: t.editor.imgLayerBg,
          kind: 'raster',
          visible: true,
          opacity: 100,
          canvas: baseCanvas
        }
      ];
      setActiveLayerId('layer-base');
      syncLayerMetas();
      syncDimensions(baseCanvas.width, baseCanvas.height);
      setTextPos({
        x: Math.round(baseCanvas.width * 0.08),
        y: Math.round(Math.min(baseCanvas.height * 0.2, 80))
      });
    };
    img.onerror = () => {
      setError(t.editor.imgLoadError);
    };
    img.src = `${toMediaUrl(filePath)}&t=${Date.now()}`;
  }, [filePath, syncLayerMetas]);

  const handleOpenFile = async () => {
    if (onRequestPickFile) {
      onRequestPickFile();
      return;
    }
    const selected = await window.snagmedia.selectImageFile();
    if (selected) {
      onSelectFilePath(selected);
    }
  };

  // Commit inline text into its dedicated text layer (or remove if empty)
  const commitTextLayer = useCallback(() => {
    if (!isEditingText) return;
    const trimmed = textValue;
    const targetId = editingTextLayerId;
    setIsEditingText(false);
    setEditingTextLayerId(null);

    if (!trimmed.trim() || imgWidth <= 0 || imgHeight <= 0) {
      if (targetId) {
        layersRef.current = layersRef.current.filter((l) => l.id !== targetId);
        if (activeLayerId === targetId) {
          const fallback = layersRef.current[layersRef.current.length - 1];
          if (fallback) setActiveLayerId(fallback.id);
        }
        syncLayerMetas();
      }
      setTextValue('');
      return;
    }

    const td: TextLayerData = {
      text: trimmed,
      x: textPos.x,
      y: textPos.y,
      fontSize: textSize,
      color: { ...textColor },
      fontFamily: textFont,
      bold: textBold
    };

    if (targetId) {
      layersRef.current = layersRef.current.map((l) => {
        if (l.id !== targetId) return l;
        renderTextToCanvas(l.canvas, td);
        const previewLabel = trimmed.split('\n')[0].slice(0, 14) || t.editor.imgTextDefault;
        return { ...l, name: `T: ${previewLabel}`, textData: td };
      });
    } else {
      pushUndo();
      const c = document.createElement('canvas');
      c.width = imgWidth;
      c.height = imgHeight;
      renderTextToCanvas(c, td);
      const newId = `layer-txt-${Date.now().toString(36)}`;
      const previewLabel = trimmed.split('\n')[0].slice(0, 14) || t.editor.imgTextDefault;
      layersRef.current = [
        ...layersRef.current,
        {
          id: newId,
          name: `T: ${previewLabel}`,
          kind: 'text',
          visible: true,
          opacity: 100,
          canvas: c,
          textData: td
        }
      ];
      setActiveLayerId(newId);
    }

    setTextValue('');
    setLayerRevision((r) => r + 1);
    syncLayerMetas();
  }, [
    activeLayerId,
    editingTextLayerId,
    imgHeight,
    imgWidth,
    isEditingText,
    pushUndo,
    syncLayerMetas,
    textBold,
    textColor,
    textFont,
    textPos.x,
    textPos.y,
    textSize,
    textValue
  ]);

  // Keep editing text layer's canvas clear while inline textarea is active to prevent duplicate overlapping text
  useEffect(() => {
    if (!isEditingText || !editingTextLayerId) return;
    const td: TextLayerData = {
      text: textValue,
      x: textPos.x,
      y: textPos.y,
      fontSize: textSize,
      color: { ...textColor },
      fontFamily: textFont,
      bold: textBold
    };
    layersRef.current = layersRef.current.map((l) => {
      if (l.id !== editingTextLayerId) return l;
      const lctx = l.canvas.getContext('2d');
      if (lctx) {
        lctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
      }
      return { ...l, textData: td };
    });
    renderPreview();
  }, [editingTextLayerId, isEditingText, renderPreview, textBold, textColor, textFont, textPos.x, textPos.y, textSize, textValue]);

  const handleUndo = useCallback(() => {
    const entry = undoStackRef.current.pop();
    if (!entry) return;
    const currentSnap = snapshotLayersForUndo();
    if (currentSnap) {
      redoStackRef.current.push(currentSnap);
    }
    restoreUndoEntry(entry);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, [restoreUndoEntry, snapshotLayersForUndo]);

  const handleRedo = useCallback(() => {
    const entry = redoStackRef.current.pop();
    if (!entry) return;
    const currentSnap = snapshotLayersForUndo();
    if (currentSnap) {
      undoStackRef.current.push(currentSnap);
    }
    restoreUndoEntry(entry);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, [restoreUndoEntry, snapshotLayersForUndo]);

  const handleResetAll = () => {
    const img = originalImageRef.current;
    if (!img) return;
    pushUndo();
    floatingRef.current = null;
    processedCompositeRef.current = null;
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = img.naturalWidth;
    baseCanvas.height = img.naturalHeight;
    baseCanvas.getContext('2d')?.drawImage(img, 0, 0);

    layersRef.current = [
      {
        id: 'layer-base',
        name: t.editor.imgLayerBg,
        kind: 'raster',
        visible: true,
        opacity: 100,
        canvas: baseCanvas
      }
    ];
    setActiveLayerId('layer-base');
    syncLayerMetas();
    syncDimensions(baseCanvas.width, baseCanvas.height);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setHue(0);
    setExposure(0);
    setSharpness(0);
    setAbstractLevel(0);
    setCurvePoints(DEFAULT_CURVE_POINTS);
    setActiveFilterId('none');
    setZoom(null);
    setTool('none');
    setCropRect(null);
    setSelectionRegion(null);
    setPolygonDraft([]);
    setIsEditingText(false);
    setEditingTextLayerId(null);
    magicMaskRef.current = null;
    setHasMagicMask(false);
  };

  const applyForegroundColor = (color: RgbaColor) => {
    setFgColor(color);
    setPenColor(color);
    setShapeStrokeColor(color);
    setFillColor(color);
    setTextColor(color);
  };

  const handleSwapColors = () => {
    const nextFg = bgColor;
    const nextBg = fgColor;
    setBgColor(nextBg);
    applyForegroundColor(nextFg);
  };

  const handleClearSelections = useCallback(() => {
    commitFloatingSelection();
    magicMaskRef.current = null;
    setHasMagicMask(false);
    setSelectionRegion(null);
    setPolygonDraft([]);
    setCropRect(null);
    renderPreview();
  }, [commitFloatingSelection, renderPreview]);

  const handleDeleteMagicSelection = useCallback(() => {
    const magicSel = magicMaskRef.current;
    const activeLayer = getActiveLayer();
    const ctx = activeLayer?.canvas.getContext('2d');
    if (!magicSel || !ctx) return;

    const w = activeLayer!.canvas.width;
    const h = activeLayer!.canvas.height;
    if (magicSel.width !== w || magicSel.height !== h) return;

    pushUndo();
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const m = magicSel.mask;
    for (let pos = 0; pos < m.length; pos++) {
      if (m[pos]) {
        data[pos * 4 + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    magicMaskRef.current = null;
    setHasMagicMask(false);
    renderPreview();
  }, [getActiveLayer, pushUndo, renderPreview]);

  const extractCanvasFromSelection = useCallback(
    (sourceCanvas: HTMLCanvasElement, sel: SelectionRegion, clearSource: boolean): HTMLCanvasElement | null => {
      const { rect } = sel;
      if (rect.w <= 1 || rect.h <= 1) return null;
      const out = document.createElement('canvas');
      out.width = rect.w;
      out.height = rect.h;
      const oCtx = out.getContext('2d');
      if (!oCtx) return null;

      oCtx.save();
      oCtx.translate(-rect.x, -rect.y);
      traceSelectionPath(oCtx, sel);
      oCtx.clip();
      oCtx.drawImage(sourceCanvas, 0, 0);
      oCtx.restore();

      if (clearSource) {
        const sCtx = sourceCanvas.getContext('2d');
        if (sCtx) {
          sCtx.save();
          traceSelectionPath(sCtx, sel);
          sCtx.clip();
          sCtx.clearRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
          sCtx.restore();
        }
      }
      return out;
    },
    []
  );

  const handleDeleteSelection = useCallback(() => {
    if (hasMagicMask) {
      handleDeleteMagicSelection();
      return;
    }
    if (floatingRef.current) {
      floatingRef.current = null;
      setSelectionRegion(null);
      renderPreview();
      return;
    }
    if (!selectionRegion || selectionRegion.rect.w <= 1 || selectionRegion.rect.h <= 1) return;
    const layer = getActiveLayer();
    const ctx = layer?.canvas.getContext('2d');
    if (!ctx) return;
    pushUndo();
    ctx.save();
    traceSelectionPath(ctx, selectionRegion);
    ctx.clip();
    ctx.clearRect(
      selectionRegion.rect.x - 2,
      selectionRegion.rect.y - 2,
      selectionRegion.rect.w + 4,
      selectionRegion.rect.h + 4
    );
    ctx.restore();
    setSelectionRegion(null);
    renderPreview();
  }, [getActiveLayer, handleDeleteMagicSelection, hasMagicMask, pushUndo, renderPreview, selectionRegion]);

  const handleCopySelection = useCallback(
    (cut: boolean) => {
      const layer = getActiveLayer();
      if (!layer) return;

      if (floatingRef.current) {
        const copy = document.createElement('canvas');
        copy.width = floatingRef.current.canvas.width;
        copy.height = floatingRef.current.canvas.height;
        copy.getContext('2d')?.drawImage(floatingRef.current.canvas, 0, 0);
        clipboardRef.current = copy;
        if (cut) {
          floatingRef.current = null;
          setSelectionRegion(null);
          renderPreview();
        }
        setStatusMessage(cut ? t.editor.imgSelCut : t.editor.imgSelCopied);
        return;
      }

      if (selectionRegion && selectionRegion.rect.w > 1 && selectionRegion.rect.h > 1) {
        if (cut) pushUndo();
        const extracted = extractCanvasFromSelection(layer.canvas, selectionRegion, cut);
        if (extracted) {
          clipboardRef.current = extracted;
          if (cut) {
            setSelectionRegion(null);
            renderPreview();
          }
          setStatusMessage(cut ? t.editor.imgSelCut : t.editor.imgSelCopied);
        }
        return;
      }

      // Copy entire active layer
      const copy = document.createElement('canvas');
      copy.width = layer.canvas.width;
      copy.height = layer.canvas.height;
      copy.getContext('2d')?.drawImage(layer.canvas, 0, 0);
      clipboardRef.current = copy;
      setStatusMessage(t.editor.imgLayerCopied);
    },
    [extractCanvasFromSelection, getActiveLayer, pushUndo, renderPreview, selectionRegion]
  );

  const handlePaste = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || imgWidth <= 0 || imgHeight <= 0) return;
    pushUndo();
    const c = document.createElement('canvas');
    c.width = imgWidth;
    c.height = imgHeight;
    const pasteX = Math.max(0, Math.round((imgWidth - clip.width) / 2));
    const pasteY = Math.max(0, Math.round((imgHeight - clip.height) / 2));
    c.getContext('2d')?.drawImage(clip, pasteX, pasteY);
    const newId = `layer-paste-${Date.now().toString(36)}`;
    layersRef.current = [
      ...layersRef.current,
      {
        id: newId,
        name: t.editor.imgPasteLayer(layersRef.current.length),
        kind: 'raster',
        visible: true,
        opacity: 100,
        canvas: c
      }
    ];
    setActiveLayerId(newId);
    syncLayerMetas();
    setStatusMessage(t.editor.imgPastedClipboard);
  }, [imgHeight, imgWidth, pushUndo, syncLayerMetas]);

  const switchTool = useCallback(
    (nextTool: EditorTool) => {
      if (isEditingText) {
        commitTextLayer();
      }
      if (floatingRef.current) {
        commitFloatingSelection();
      }
      setPolygonDraft([]);
      setCropRect(null);
      setShapePreview(null);
      setTool((curr) => (curr === nextTool ? 'none' : nextTool));
    },
    [commitFloatingSelection, commitTextLayer, isEditingText]
  );

  // Photoshop-style keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!filePath || imgWidth === 0) return;
      // Ignore shortcuts when this editor tab is hidden
      if (paneRef.current && paneRef.current.offsetParent === null) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape') {
        if (isEditingText) {
          commitTextLayer();
          return;
        }
        handleClearSelections();
        return;
      }

      if (isInputFocused) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'z' && e.shiftKey) {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (k === 'z') {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (k === 'c') {
          e.preventDefault();
          handleCopySelection(false);
          return;
        }
        if (k === 'x') {
          e.preventDefault();
          handleCopySelection(true);
          return;
        }
        if (k === 'v') {
          e.preventDefault();
          handlePaste();
          return;
        }
        if (k === 'd') {
          e.preventDefault();
          handleClearSelections();
          return;
        }
        if (k === '=' || k === '+') {
          e.preventDefault();
          setZoom((z) => Math.min(4, Number(((z ?? effectiveScale) + 0.25).toFixed(2))));
          return;
        }
        if (k === '-') {
          e.preventDefault();
          setZoom((z) => Math.max(0.2, Number(((z ?? effectiveScale) - 0.25).toFixed(2))));
          return;
        }
        if (k === '0') {
          e.preventDefault();
          setZoom(null);
          return;
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (hasMagicMask || selectionRegion || floatingRef.current) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }

      // Single-key Photoshop tool shortcuts
      switch (e.key.toLowerCase()) {
        case 'v':
        case 'm':
          switchTool('select');
          break;
        case 'l':
          setSelectShape('lasso');
          if (tool !== 'select') switchTool('select');
          break;
        case 'w':
          switchTool('magic');
          break;
        case 'b':
          switchTool('pen');
          break;
        case 'e':
          switchTool('eraser');
          break;
        case 'g':
          switchTool('fill');
          break;
        case 'u':
          switchTool('shape');
          break;
        case 't':
          switchTool('text');
          break;
        case 'c':
          switchTool('crop');
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    commitTextLayer,
    effectiveScale,
    filePath,
    handleClearSelections,
    handleCopySelection,
    handleDeleteSelection,
    handlePaste,
    handleRedo,
    handleUndo,
    hasMagicMask,
    imgWidth,
    isEditingText,
    selectionRegion,
    switchTool,
    tool
  ]);

  // Layer actions
  const handleAddLayer = () => {
    if (imgWidth === 0 || imgHeight === 0) return;
    pushUndo();
    const c = document.createElement('canvas');
    c.width = imgWidth;
    c.height = imgHeight;
    const newId = `layer-${Date.now().toString(36)}`;
    const nextNum = layersRef.current.length;
    layersRef.current = [
      ...layersRef.current,
      {
        id: newId,
        name: t.editor.imgLayerN(nextNum),
        kind: 'raster',
        visible: true,
        opacity: 100,
        canvas: c
      }
    ];
    setActiveLayerId(newId);
    syncLayerMetas();
  };

  const handleDeleteLayer = (id: string) => {
    if (layersRef.current.length <= 1) return;
    pushUndo();
    const idx = layersRef.current.findIndex((l) => l.id === id);
    const next = layersRef.current.filter((l) => l.id !== id);
    layersRef.current = next;
    if (activeLayerId === id) {
      const fallback = next[Math.min(idx, next.length - 1)];
      setActiveLayerId(fallback.id);
    }
    syncLayerMetas();
  };

  const handleToggleLayerVisible = (id: string) => {
    layersRef.current = layersRef.current.map((l) =>
      l.id === id ? { ...l, visible: !l.visible } : l
    );
    syncLayerMetas();
  };

  const handleMoveLayer = (id: string, dir: 'up' | 'down') => {
    const idx = layersRef.current.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= layersRef.current.length) return;
    pushUndo();
    const next = [...layersRef.current];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    layersRef.current = next;
    syncLayerMetas();
  };

  const handleMergeVisibleLayers = () => {
    const visibleLayers = layersRef.current.filter((l) => l.visible);
    if (visibleLayers.length <= 1) return;
    pushUndo();
    commitFloatingSelection();
    const merged = document.createElement('canvas');
    merged.width = imgWidth;
    merged.height = imgHeight;
    const mCtx = merged.getContext('2d');
    if (!mCtx) return;

    for (const l of visibleLayers) {
      mCtx.save();
      mCtx.globalAlpha = Math.max(0, Math.min(1, l.opacity / 100));
      mCtx.drawImage(l.canvas, 0, 0);
      mCtx.restore();
    }

    const hiddenLayers = layersRef.current.filter((l) => !l.visible);
    const mergedId = `layer-merged-${Date.now().toString(36)}`;
    layersRef.current = [
      ...hiddenLayers,
      {
        id: mergedId,
        name: t.editor.imgMergedLayer,
        kind: 'raster',
        visible: true,
        opacity: 100,
        canvas: merged
      }
    ];
    setActiveLayerId(mergedId);
    syncLayerMetas();
  };

  const handleLayerOpacityChange = (id: string, opacity: number) => {
    layersRef.current = layersRef.current.map((l) => (l.id === id ? { ...l, opacity } : l));
    syncLayerMetas();
  };

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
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

  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e);
    const activeLayer = getActiveLayer();
    const ctx = activeLayer?.canvas.getContext('2d');

    if (tool === 'crop') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = pt;
      setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }

    if (tool === 'text') {
      if (isEditingText) {
        commitTextLayer();
      }

      // If clicking on an existing text layer, edit it
      const hitTextLayer = [...layersRef.current].reverse().find((l) => {
        if (!l.visible || l.kind !== 'text' || !l.textData) return false;
        const b = getTextBounds(l.textData);
        return pt.x >= b.x - 10 && pt.x <= b.x + b.w + 10 && pt.y >= b.y - 10 && pt.y <= b.y + b.h + 10;
      });

      if (hitTextLayer && hitTextLayer.textData) {
        setActiveLayerId(hitTextLayer.id);
        setEditingTextLayerId(hitTextLayer.id);
        setTextValue(hitTextLayer.textData.text);
        setTextSize(hitTextLayer.textData.fontSize);
        setTextColor({ ...hitTextLayer.textData.color });
        setTextFont(hitTextLayer.textData.fontFamily);
        setTextBold(hitTextLayer.textData.bold);
        setTextPos({ x: hitTextLayer.textData.x, y: hitTextLayer.textData.y });
      } else if (imgWidth > 0 && imgHeight > 0) {
        // Automatically create a new text layer immediately when starting to write
        pushUndo();
        const pos = { x: Math.round(pt.x), y: Math.round(pt.y) };
        const td: TextLayerData = {
          text: '',
          x: pos.x,
          y: pos.y,
          fontSize: textSize,
          color: { ...textColor },
          fontFamily: textFont,
          bold: textBold
        };
        const c = document.createElement('canvas');
        c.width = imgWidth;
        c.height = imgHeight;
        const newId = `layer-txt-${Date.now().toString(36)}`;
        layersRef.current = [
          ...layersRef.current,
          {
            id: newId,
            name: t.editor.imgNewTextLayer,
            kind: 'text',
            visible: true,
            opacity: 100,
            canvas: c,
            textData: td
          }
        ];
        setActiveLayerId(newId);
        setEditingTextLayerId(newId);
        setTextValue('');
        setTextPos(pos);
        syncLayerMetas();
      }
      setIsEditingText(true);
      requestAnimationFrame(() => textAreaRef.current?.focus());
      return;
    }

    if (tool === 'select') {
      // If active layer is a text layer and no selection region exists, allow dragging the text layer directly
      if (activeLayer?.kind === 'text' && activeLayer.textData && !selectionRegion) {
        e.currentTarget.setPointerCapture(e.pointerId);
        pushUndo();
        movingSelectionRef.current = {
          startPt: pt,
          origRect: getTextBounds(activeLayer.textData),
          isTextLayer: true,
          origTextPos: { x: activeLayer.textData.x, y: activeLayer.textData.y }
        };
        return;
      }

      if (selectShape === 'polygon') {
        if (polygonDraft.length >= 3) {
          const first = polygonDraft[0];
          const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
          if (dist < 14) {
            const bounds = computePolygonBounds(polygonDraft);
            setSelectionRegion({ kind: 'polygon', rect: bounds, points: polygonDraft });
            setPolygonDraft([]);
            return;
          }
        }
        setSelectionRegion(null);
        setPolygonDraft((prev) => [...prev, { x: Math.round(pt.x), y: Math.round(pt.y) }]);
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      if (
        selectionRegion &&
        selectionRegion.rect.w > 2 &&
        selectionRegion.rect.h > 2 &&
        pt.x >= selectionRegion.rect.x &&
        pt.x <= selectionRegion.rect.x + selectionRegion.rect.w &&
        pt.y >= selectionRegion.rect.y &&
        pt.y <= selectionRegion.rect.y + selectionRegion.rect.h
      ) {
        if (!floatingRef.current && activeLayer) {
          pushUndo();
          const extracted = extractCanvasFromSelection(activeLayer.canvas, selectionRegion, true);
          if (extracted) {
            floatingRef.current = { rect: { ...selectionRegion.rect }, canvas: extracted };
          }
        }
        movingSelectionRef.current = {
          startPt: pt,
          origRect: { ...selectionRegion.rect },
          origPoints: selectionRegion.points.map((p) => ({ ...p }))
        };
      } else {
        if (floatingRef.current) {
          commitFloatingSelection();
        }
        dragStartRef.current = pt;
        if (selectShape === 'lasso') {
          lassoPointsRef.current = [{ x: Math.round(pt.x), y: Math.round(pt.y) }];
          setSelectionRegion({
            kind: 'lasso',
            rect: { x: Math.round(pt.x), y: Math.round(pt.y), w: 0, h: 0 },
            points: lassoPointsRef.current
          });
        } else {
          setSelectionRegion({
            kind: selectShape,
            rect: { x: Math.round(pt.x), y: Math.round(pt.y), w: 0, h: 0 },
            points: []
          });
        }
      }
      return;
    }

    if (!ctx || !activeLayer) return;

    if (tool === 'pen') {
      e.currentTarget.setPointerCapture(e.pointerId);
      pushUndo();
      lastPenPointRef.current = pt;
      ctx.save();
      ctx.fillStyle = rgbaToCss(penColor);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, penSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      renderPreview();
      return;
    }

    if (tool === 'shape') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = pt;
      setShapePreview({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      return;
    }

    if (tool === 'fill') {
      pushUndo();
      const w = activeLayer.canvas.width;
      const h = activeLayer.canvas.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      try {
        const out = await window.snagmedia.floodFillRgba(
          new Uint8Array(imgData.data.buffer),
          w,
          h,
          Math.floor(pt.x),
          Math.floor(pt.y),
          fillTolerance,
          [fillColor.r, fillColor.g, fillColor.b, fillColor.a],
          'fill'
        );
        const filledCanvas = document.createElement('canvas');
        filledCanvas.width = w;
        filledCanvas.height = h;
        filledCanvas.getContext('2d')?.putImageData(
          new ImageData(new Uint8ClampedArray(out), w, h),
          0,
          0
        );

        if (selectionRegion && selectionRegion.rect.w > 1 && selectionRegion.rect.h > 1) {
          ctx.save();
          traceSelectionPath(ctx, selectionRegion);
          ctx.clip();
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(filledCanvas, 0, 0);
          ctx.restore();
        } else {
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(filledCanvas, 0, 0);
        }
        setLayerRevision((r) => r + 1);
        renderPreview();
      } catch (err) {
        console.error('Rust flood fill failed:', err);
      }
      return;
    }

    if (tool === 'magic') {
      const w = activeLayer.canvas.width;
      const h = activeLayer.canvas.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      try {
        const mask = await window.snagmedia.magicWandMask(
          new Uint8Array(imgData.data.buffer),
          w,
          h,
          Math.floor(pt.x),
          Math.floor(pt.y),
          magicTolerance,
          magicMode === 'global'
        );
        let count = 0;
        for (let i = 0; i < mask.length; i++) {
          if (mask[i]) count++;
        }
        magicMaskRef.current = { width: w, height: h, mask, count };
        setHasMagicMask(count > 0);
        renderPreview();
      } catch (err) {
        console.error('Rust magic wand failed:', err);
      }
      return;
    }

    if (tool === 'eraser') {
      if (eraserMode === 'brush') {
        e.currentTarget.setPointerCapture(e.pointerId);
        pushUndo();
        lastPenPointRef.current = pt;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, eraserSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        renderPreview();
      } else {
        const magicSel = magicMaskRef.current;
        const px = Math.floor(pt.x);
        const py = Math.floor(pt.y);
        if (
          magicSel &&
          magicSel.width === activeLayer.canvas.width &&
          magicSel.height === activeLayer.canvas.height &&
          px >= 0 &&
          py >= 0 &&
          px < magicSel.width &&
          py < magicSel.height &&
          magicSel.mask[py * magicSel.width + px]
        ) {
          handleDeleteMagicSelection();
        } else {
          pushUndo();
          const w = activeLayer.canvas.width;
          const h = activeLayer.canvas.height;
          const imgData = ctx.getImageData(0, 0, w, h);
          try {
            const out = await window.snagmedia.floodFillRgba(
              new Uint8Array(imgData.data.buffer),
              w,
              h,
              px,
              py,
              eraserTolerance,
              [0, 0, 0, 0],
              'erase-flood'
            );
            ctx.putImageData(new ImageData(new Uint8ClampedArray(out), w, h), 0, 0);
            renderPreview();
          } catch (err) {
            console.error('Rust erase flood failed:', err);
          }
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e);
    const activeLayer = getActiveLayer();
    const ctx = activeLayer?.canvas.getContext('2d');

    if (tool === 'crop' && dragStartRef.current) {
      const start = dragStartRef.current;
      setCropRect({
        x: Math.round(Math.min(start.x, pt.x)),
        y: Math.round(Math.min(start.y, pt.y)),
        w: Math.round(Math.abs(pt.x - start.x)),
        h: Math.round(Math.abs(pt.y - start.y))
      });
      return;
    }

    if (tool === 'select') {
      if (movingSelectionRef.current?.isTextLayer && activeLayer?.kind === 'text' && activeLayer.textData && movingSelectionRef.current.origTextPos) {
        const dx = Math.round(pt.x - movingSelectionRef.current.startPt.x);
        const dy = Math.round(pt.y - movingSelectionRef.current.startPt.y);
        const nextTd: TextLayerData = {
          ...activeLayer.textData,
          x: movingSelectionRef.current.origTextPos.x + dx,
          y: movingSelectionRef.current.origTextPos.y + dy
        };
        activeLayer.textData = nextTd;
        renderTextToCanvas(activeLayer.canvas, nextTd);
        renderPreview();
        return;
      }

      if (movingSelectionRef.current && floatingRef.current && selectionRegion) {
        const { startPt, origRect, origPoints } = movingSelectionRef.current;
        const dx = Math.round(pt.x - startPt.x);
        const dy = Math.round(pt.y - startPt.y);
        const nextRect = { ...origRect, x: origRect.x + dx, y: origRect.y + dy };
        floatingRef.current.rect = nextRect;
        setSelectionRegion({
          ...selectionRegion,
          rect: nextRect,
          points: origPoints ? origPoints.map((p) => ({ x: p.x + dx, y: p.y + dy })) : selectionRegion.points
        });
        return;
      }
      if (dragStartRef.current) {
        if (selectShape === 'lasso') {
          lassoPointsRef.current.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
          const bounds = computePolygonBounds(lassoPointsRef.current);
          setSelectionRegion({
            kind: 'lasso',
            rect: bounds,
            points: [...lassoPointsRef.current]
          });
        } else {
          const start = dragStartRef.current;
          setSelectionRegion({
            kind: selectShape,
            rect: {
              x: Math.round(Math.min(start.x, pt.x)),
              y: Math.round(Math.min(start.y, pt.y)),
              w: Math.round(Math.abs(pt.x - start.x)),
              h: Math.round(Math.abs(pt.y - start.y))
            },
            points: []
          });
        }
      }
      return;
    }

    if (tool === 'pen' && lastPenPointRef.current && ctx) {
      const prev = lastPenPointRef.current;
      ctx.save();
      ctx.strokeStyle = rgbaToCss(penColor);
      ctx.lineWidth = penSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      lastPenPointRef.current = pt;
      renderPreview();
      return;
    }

    if (tool === 'eraser' && eraserMode === 'brush' && lastPenPointRef.current && ctx) {
      const prev = lastPenPointRef.current;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = eraserSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      lastPenPointRef.current = pt;
      renderPreview();
      return;
    }

    if (tool === 'shape' && dragStartRef.current) {
      setShapePreview({
        x1: dragStartRef.current.x,
        y1: dragStartRef.current.y,
        x2: pt.x,
        y2: pt.y
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (tool === 'shape' && shapePreview) {
      const activeLayer = getActiveLayer();
      const ctx = activeLayer?.canvas.getContext('2d');
      if (ctx) {
        pushUndo();
        drawShapeOnContext(
          ctx,
          shapeKind,
          shapePreview.x1,
          shapePreview.y1,
          shapePreview.x2,
          shapePreview.y2,
          shapeStrokeColor,
          shapeFillColor,
          shapeFillEnabled,
          shapeStrokeWidth
        );
      }
      setShapePreview(null);
    }

    dragStartRef.current = null;
    lastPenPointRef.current = null;
    movingSelectionRef.current = null;
    setLayerRevision((r) => r + 1);
    renderPreview();
  };

  const handleDoubleClick = () => {
    if (tool === 'select' && selectShape === 'polygon' && polygonDraft.length >= 3) {
      const bounds = computePolygonBounds(polygonDraft);
      setSelectionRegion({ kind: 'polygon', rect: bounds, points: polygonDraft });
      setPolygonDraft([]);
    }
  };

  const handleExtractSelectionToLayer = () => {
    if (!selectionRegion || selectionRegion.rect.w <= 2 || selectionRegion.rect.h <= 2) return;
    const activeLayer = getActiveLayer();
    if (!activeLayer) return;

    let floatCanvas: HTMLCanvasElement;
    let rect: RectBox;

    if (floatingRef.current) {
      floatCanvas = floatingRef.current.canvas;
      rect = floatingRef.current.rect;
      floatingRef.current = null;
    } else {
      pushUndo();
      const extracted = extractCanvasFromSelection(activeLayer.canvas, selectionRegion, true);
      if (!extracted) return;
      floatCanvas = extracted;
      rect = selectionRegion.rect;
    }

    const newCanvas = document.createElement('canvas');
    newCanvas.width = imgWidth;
    newCanvas.height = imgHeight;
    newCanvas.getContext('2d')?.drawImage(floatCanvas, rect.x, rect.y);

    const newId = `layer-sel-${Date.now().toString(36)}`;
    layersRef.current = [
      ...layersRef.current,
      {
        id: newId,
        name: t.editor.imgSelLayerN(layersRef.current.length),
        kind: 'raster',
        visible: true,
        opacity: 100,
        canvas: newCanvas
      }
    ];
    setActiveLayerId(newId);
    setSelectionRegion(null);
    syncLayerMetas();
  };

  const handleApplyCrop = () => {
    if (!cropRect || cropRect.w < 4 || cropRect.h < 4) return;
    commitFloatingSelection();
    pushUndo();
    const { x, y, w, h } = cropRect;

    layersRef.current = layersRef.current.map((layer) => {
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = w;
      nextCanvas.height = h;
      nextCanvas.getContext('2d')?.drawImage(layer.canvas, x, y, w, h, 0, 0, w, h);
      return {
        ...layer,
        canvas: nextCanvas,
        textData: layer.textData
          ? { ...layer.textData, x: layer.textData.x - x, y: layer.textData.y - y }
          : undefined
      };
    });

    syncDimensions(w, h);
    setCropRect(null);
    setTool('none');
    syncLayerMetas();
  };

  const handleApplyResize = () => {
    if (resizeW < 1 || resizeH < 1 || (resizeW === imgWidth && resizeH === imgHeight)) return;
    commitFloatingSelection();
    pushUndo();
    const w = Math.round(resizeW);
    const h = Math.round(resizeH);

    layersRef.current = layersRef.current.map((layer) => {
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = w;
      nextCanvas.height = h;
      nextCanvas.getContext('2d')?.drawImage(layer.canvas, 0, 0, w, h);
      return { ...layer, canvas: nextCanvas };
    });

    syncDimensions(w, h);
    syncLayerMetas();
  };

  const handleRotate90 = () => {
    commitFloatingSelection();
    pushUndo();
    const nextW = imgHeight;
    const nextH = imgWidth;

    layersRef.current = layersRef.current.map((layer) => {
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = nextW;
      nextCanvas.height = nextH;
      const nCtx = nextCanvas.getContext('2d');
      if (nCtx) {
        nCtx.save();
        nCtx.translate(nextW / 2, nextH / 2);
        nCtx.rotate(Math.PI / 2);
        nCtx.drawImage(layer.canvas, -layer.canvas.width / 2, -layer.canvas.height / 2);
        nCtx.restore();
      }
      return { ...layer, canvas: nextCanvas };
    });

    syncDimensions(nextW, nextH);
    syncLayerMetas();
  };

  const handleFlipHorizontal = () => {
    const activeLayer = getActiveLayer();
    if (!activeLayer) return;
    commitFloatingSelection();
    pushUndo();

    layersRef.current = layersRef.current.map((layer) => {
      if (layer.id !== activeLayer.id) return layer;
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = layer.canvas.width;
      nextCanvas.height = layer.canvas.height;
      const nCtx = nextCanvas.getContext('2d');
      if (nCtx) {
        nCtx.save();
        nCtx.translate(nextCanvas.width, 0);
        nCtx.scale(-1, 1);
        nCtx.drawImage(layer.canvas, 0, 0);
        nCtx.restore();
      }
      return { ...layer, canvas: nextCanvas };
    });

    syncLayerMetas();
  };

  const handleBakeAdjustments = async () => {
    if (!hasAdjustmentsOrFilter) return;
    const targetLayers = layersRef.current.filter((l) => l.visible && l.kind === 'raster');
    if (targetLayers.length === 0) return;

    pushUndo();
    processJobIdRef.current++;
    const lut = isDefaultCurve(curvePoints) ? undefined : buildCurveLut(curvePoints);

    try {
      for (const layer of targetLayers) {
        const ctx = layer.canvas.getContext('2d');
        if (!ctx) continue;
        const w = layer.canvas.width;
        const h = layer.canvas.height;
        const imgData = ctx.getImageData(0, 0, w, h);
        const out = await window.snagmedia.processImageRgba(
          new Uint8Array(imgData.data.buffer),
          w,
          h,
          {
            brightness,
            contrast,
            saturation,
            hue,
            exposure,
            sharpness,
            abstractLevel,
            curveLut: lut,
            filterId: activeFilterId
          }
        );
        ctx.putImageData(
          new ImageData(new Uint8ClampedArray(out), w, h),
          0,
          0
        );
      }

      processedCompositeRef.current = null;
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setHue(0);
      setExposure(0);
      setSharpness(0);
      setAbstractLevel(0);
      setCurvePoints(DEFAULT_CURVE_POINTS);
      setActiveFilterId('none');
      setLayerRevision((r) => r + 1);
      syncLayerMetas();
      setStatusMessage(t.editor.imgBakedMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.editor.imgFilterFailed);
    }
  };

  const handleResetAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setHue(0);
    setExposure(0);
    setSharpness(0);
    setAbstractLevel(0);
    setCurvePoints(DEFAULT_CURVE_POINTS);
    setActiveFilterId('none');
    processedCompositeRef.current = null;
    renderPreview();
  };

  const handleSave = async () => {
    if (isEditingText) {
      commitTextLayer();
    }
    commitFloatingSelection();
    renderPreview();
    const display = displayCanvasRef.current;
    if (!display || display.width === 0 || display.height === 0) return;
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

  const handleZoomIn = () => setZoom((z) => Math.min(4, Number(((z ?? effectiveScale) + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.2, Number(((z ?? effectiveScale) - 0.25).toFixed(2))));

  const activeLayerMeta = layerMetas.find((l) => l.id === activeLayerId);

  const toolLabelMap: Record<EditorTool, string> = {
    none: t.editor.tools.none,
    select: t.editor.tools.select,
    magic: t.editor.tools.magic,
    eraser: t.editor.tools.eraser,
    pen: t.editor.tools.pen,
    shape: t.editor.tools.shape,
    fill: t.editor.tools.fill,
    crop: t.editor.tools.crop,
    text: t.editor.tools.text
  };

  return (
    <div ref={paneRef} className="image-editor-pane ps-editor-pane">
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
        <>
          {/* Top Photoshop-style Contextual Options Bar */}
          <div className="ps-options-bar">
            <div className="ps-options-left">
              <span className="ps-options-tool-badge">{toolLabelMap[tool]}</span>

              {tool === 'none' && (
                <span className="ps-options-hint">
                  {t.editor.shortcutsHint}
                </span>
              )}

              {tool === 'select' && (
                <>
                  <div className="ps-segmented">
                    {(
                      [
                        ['rect', t.editor.selectShapes.rect],
                        ['ellipse', t.editor.selectShapes.ellipse],
                        ['triangle', t.editor.selectShapes.triangle],
                        ['polygon', t.editor.selectShapes.polygon],
                        ['lasso', t.editor.selectShapes.lasso]
                      ] as Array<[SelectShapeKind, string]>
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        className={`mini-btn ${selectShape === kind ? 'mini-btn-primary' : ''}`}
                        onClick={() => {
                          setSelectShape(kind);
                          setPolygonDraft([]);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {selectShape === 'polygon' && polygonDraft.length > 0 && (
                    <span className="ps-options-hint">{t.editor.polygonHint}</span>
                  )}
                  {selectionRegion && selectionRegion.rect.w > 2 && selectionRegion.rect.h > 2 && (
                    <>
                      <button type="button" className="mini-btn" onClick={handleExtractSelectionToLayer}>
                        {t.editor.extractToLayer}
                      </button>
                      <button type="button" className="mini-btn" onClick={() => handleCopySelection(false)}>
                        {t.editor.copy}
                      </button>
                      <button type="button" className="mini-btn" onClick={() => handleCopySelection(true)}>
                        {t.editor.cut}
                      </button>
                      <button type="button" className="mini-btn" onClick={handleDeleteSelection}>
                        {t.editor.deleteDel}
                      </button>
                    </>
                  )}
                </>
              )}

              {tool === 'magic' && (
                <>
                  <div className="ps-segmented">
                    <button
                      type="button"
                      className={`mini-btn ${magicMode === 'contiguous' ? 'mini-btn-primary' : ''}`}
                      onClick={() => setMagicMode('contiguous')}
                    >
                      {t.editor.magicContiguous}
                    </button>
                    <button
                      type="button"
                      className={`mini-btn ${magicMode === 'global' ? 'mini-btn-primary' : ''}`}
                      onClick={() => setMagicMode('global')}
                    >
                      {t.editor.magicGlobal}
                    </button>
                  </div>
                  <label className="ps-inline-ctrl">
                    <span>{t.editor.tolerance}</span>
                    <input
                      type="range"
                      min={1}
                      max={80}
                      value={magicTolerance}
                      onChange={(e) => setMagicTolerance(Number(e.target.value))}
                    />
                    <span className="ps-val">{magicTolerance}%</span>
                  </label>
                  {hasMagicMask && (
                    <>
                      <button type="button" className="mini-btn mini-btn-primary" onClick={handleDeleteMagicSelection}>
                        {t.editor.deleteSelectionDel}
                      </button>
                      <button type="button" className="mini-btn" onClick={handleClearSelections}>
                        {t.editor.clearSelectionEsc}
                      </button>
                    </>
                  )}
                </>
              )}

              {tool === 'eraser' && (
                <>
                  <div className="ps-segmented">
                    <button
                      type="button"
                      className={`mini-btn ${eraserMode === 'brush' ? 'mini-btn-primary' : ''}`}
                      onClick={() => setEraserMode('brush')}
                    >
                      {t.editor.eraserBrush}
                    </button>
                    <button
                      type="button"
                      className={`mini-btn ${eraserMode === 'magic' ? 'mini-btn-primary' : ''}`}
                      onClick={() => setEraserMode('magic')}
                    >
                      {t.editor.eraserMagic}
                    </button>
                  </div>
                  {eraserMode === 'brush' ? (
                    <label className="ps-inline-ctrl">
                      <span>{t.editor.brushSize}</span>
                      <input
                        type="range"
                        min={2}
                        max={100}
                        value={eraserSize}
                        onChange={(e) => setEraserSize(Number(e.target.value))}
                      />
                      <span className="ps-val">{eraserSize}px</span>
                    </label>
                  ) : (
                    <label className="ps-inline-ctrl">
                      <span>{t.editor.tolerance}</span>
                      <input
                        type="range"
                        min={1}
                        max={80}
                        value={eraserTolerance}
                        onChange={(e) => setEraserTolerance(Number(e.target.value))}
                      />
                      <span className="ps-val">{eraserTolerance}%</span>
                    </label>
                  )}
                </>
              )}

              {tool === 'pen' && (
                <>
                  <span className="ps-inline-ctrl">
                    <span>{t.editor.colorRgba}</span>
                    <RgbaColorPicker color={penColor} onChange={setPenColor} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                  </span>
                  <label className="ps-inline-ctrl">
                    <span>{t.editor.thickness}</span>
                    <input
                      type="range"
                      min={1}
                      max={64}
                      value={penSize}
                      onChange={(e) => setPenSize(Number(e.target.value))}
                    />
                    <span className="ps-val">{penSize}px</span>
                  </label>
                </>
              )}

              {tool === 'shape' && (
                <>
                  <div className="ps-segmented">
                    {(
                      [
                        ['rect', t.editor.shapeKinds.rect],
                        ['circle', t.editor.shapeKinds.circle],
                        ['line', t.editor.shapeKinds.line],
                        ['arrow', t.editor.shapeKinds.arrow]
                      ] as Array<[ShapeKind, string]>
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        className={`mini-btn ${shapeKind === kind ? 'mini-btn-primary' : ''}`}
                        onClick={() => setShapeKind(kind)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="ps-inline-ctrl">
                    <span>{t.editor.stroke}</span>
                    <RgbaColorPicker color={shapeStrokeColor} onChange={setShapeStrokeColor} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                  </span>
                  <label className="ps-inline-ctrl">
                    <input
                      type="checkbox"
                      checked={shapeFillEnabled}
                      onChange={(e) => setShapeFillEnabled(e.target.checked)}
                    />
                    <span>{t.editor.fillLabel}</span>
                    {shapeFillEnabled && (
                      <RgbaColorPicker color={shapeFillColor} onChange={setShapeFillColor} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                    )}
                  </label>
                  <label className="ps-inline-ctrl">
                    <span>{t.editor.strokeWidth}</span>
                    <input
                      type="range"
                      min={1}
                      max={24}
                      value={shapeStrokeWidth}
                      onChange={(e) => setShapeStrokeWidth(Number(e.target.value))}
                    />
                    <span className="ps-val">{shapeStrokeWidth}px</span>
                  </label>
                </>
              )}

              {tool === 'fill' && (
                <>
                  <span className="ps-inline-ctrl">
                    <span>{t.editor.fillColorRgba}</span>
                    <RgbaColorPicker color={fillColor} onChange={setFillColor} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                  </span>
                  <label className="ps-inline-ctrl">
                    <span>{t.editor.tolerance}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={fillTolerance}
                      onChange={(e) => setFillTolerance(Number(e.target.value))}
                    />
                    <span className="ps-val">{fillTolerance}%</span>
                  </label>
                </>
              )}

              {tool === 'crop' && (
                <>
                  <span className="ps-options-hint">{t.editor.cropHint}</span>
                  {cropRect && cropRect.w > 4 && cropRect.h > 4 && (
                    <button type="button" className="mini-btn mini-btn-primary" onClick={handleApplyCrop}>
                      {t.editor.applyCrop(cropRect.w, cropRect.h)}
                    </button>
                  )}
                </>
              )}

              {tool === 'text' && (
                <>
                  <select
                    className="ps-font-select"
                    value={textFont}
                    onChange={(e) => setTextFont(e.target.value)}
                    aria-label={t.editor.fontSelectAria}
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.labelKey} value={f.value}>
                        {t.editor.fontLabels[f.labelKey]}
                      </option>
                    ))}
                  </select>
                  <select
                    className="ps-font-select"
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    aria-label={t.editor.fontSizeAria}
                  >
                    {FONT_SIZE_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}px
                      </option>
                    ))}
                  </select>
                  <span className="ps-inline-ctrl">
                    <span>{t.editor.color}</span>
                    <RgbaColorPicker color={textColor} onChange={setTextColor} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                  </span>
                  <button
                    type="button"
                    className={`mini-btn ${textBold ? 'mini-btn-primary' : ''}`}
                    onClick={() => setTextBold((b) => !b)}
                  >
                    <strong>B</strong>
                  </button>
                </>
              )}
            </div>

            <div className="ps-options-right">
              <button type="button" className="text-btn" onClick={handleUndo} disabled={!canUndo} title={t.editor.undoTitle}>
                <Undo2 size={14} />
                <span>{t.editor.undo}</span>
              </button>
              <button type="button" className="text-btn" onClick={handleRedo} disabled={!canRedo} title={t.editor.redoTitle}>
                <Redo2 size={14} />
                <span>{t.editor.redo}</span>
              </button>
              <button type="button" className="text-btn" onClick={handleResetAll}>
                <RotateCcw size={14} />
                <span>{t.editor.reset}</span>
              </button>
              <button type="button" className="text-btn editor-save-btn" onClick={handleSave}>
                <ArrowDownToLine size={14} />
                <span>{t.editor.saveImage}</span>
              </button>
            </div>
          </div>

          <div className="image-editor-workspace ps-workspace">
            {/* Left Photoshop-style Vertical Tool Dock */}
            <aside className="ps-tool-dock" aria-label={t.editor.toolbarAria}>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'select' ? 'is-active' : ''}`}
                onClick={() => switchTool('select')}
                title={t.editor.toolDock.selectTitle}
              >
                <BoxSelect size={16} />
                <span>{t.editor.toolDock.select}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'magic' ? 'is-active' : ''}`}
                onClick={() => switchTool('magic')}
                title={t.editor.toolDock.magicTitle}
              >
                <Wand2 size={16} />
                <span>{t.editor.toolDock.magic}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'eraser' ? 'is-active' : ''}`}
                onClick={() => switchTool('eraser')}
                title={t.editor.toolDock.eraserTitle}
              >
                <Eraser size={16} />
                <span>{t.editor.toolDock.eraser}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'pen' ? 'is-active' : ''}`}
                onClick={() => switchTool('pen')}
                title={t.editor.toolDock.penTitle}
              >
                <PenTool size={16} />
                <span>{t.editor.toolDock.pen}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'shape' ? 'is-active' : ''}`}
                onClick={() => switchTool('shape')}
                title={t.editor.toolDock.shapeTitle}
              >
                <Shapes size={16} />
                <span>{t.editor.toolDock.shape}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'fill' ? 'is-active' : ''}`}
                onClick={() => switchTool('fill')}
                title={t.editor.toolDock.fillTitle}
              >
                <PaintBucket size={16} />
                <span>{t.editor.toolDock.fill}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'text' ? 'is-active' : ''}`}
                onClick={() => switchTool('text')}
                title={t.editor.toolDock.textTitle}
              >
                <Type size={16} />
                <span>{t.editor.toolDock.text}</span>
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${tool === 'crop' ? 'is-active' : ''}`}
                onClick={() => switchTool('crop')}
                title={t.editor.toolDock.cropTitle}
              >
                <Crop size={16} />
                <span>{t.editor.toolDock.crop}</span>
              </button>

              <div className="ps-dock-divider" />

              <button type="button" className="ps-tool-btn" onClick={handleRotate90} title={t.editor.rotate}>
                <RotateCw size={16} />
                <span>{t.editor.toolDock.rotate}</span>
              </button>
              <button type="button" className="ps-tool-btn" onClick={handleFlipHorizontal} title={t.editor.flip}>
                <FlipHorizontal size={16} />
                <span>{t.editor.toolDock.flip}</span>
              </button>

              <div className="ps-dock-spacer" />

              {/* Foreground / Background RGBA Color Swatches */}
              <div className="ps-swatches-wrap" title={t.editor.swatchesTitle}>
                <RgbaColorPicker color={fgColor} onChange={applyForegroundColor} title={t.editor.fgColorTitle} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                <RgbaColorPicker color={bgColor} onChange={setBgColor} title={t.editor.bgColorTitle} pickBaseColorTitle={t.editor.rgbaPickBaseColor} />
                <button
                  type="button"
                  className="ps-swap-btn"
                  onClick={handleSwapColors}
                  title={t.editor.swapColorsTitle}
                >
                  <ArrowLeftRight size={11} />
                </button>
              </div>
            </aside>

            {/* Center Canvas & Bottom Status Bar */}
            <div className="ps-canvas-stage">
              <div ref={canvasWrapRef} className="image-editor-canvas-wrap">
                <div
                  className="ps-canvas-box"
                  style={
                    imgWidth > 0 && imgHeight > 0
                      ? { width: `${displayCssW}px`, height: `${displayCssH}px` }
                      : undefined
                  }
                >
                  <canvas
                    ref={displayCanvasRef}
                    className={`image-editor-canvas ${zoom !== null ? 'is-zoomed' : ''} ${
                      tool === 'crop' || tool === 'shape' || tool === 'select'
                        ? 'is-crop'
                        : tool === 'text'
                          ? 'is-text'
                          : tool === 'pen' || tool === 'magic' || tool === 'eraser' || tool === 'fill'
                            ? 'is-draw'
                            : ''
                    }`}
                    style={
                      imgWidth > 0 && imgHeight > 0
                        ? { width: `${displayCssW}px`, height: `${displayCssH}px` }
                        : undefined
                    }
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onDoubleClick={handleDoubleClick}
                  />
                  {tool === 'text' && isEditingText && imgWidth > 0 && imgHeight > 0 && (
                    <textarea
                      ref={textAreaRef}
                      className="ps-inline-textarea"
                      spellCheck={false}
                      value={textValue}
                      onChange={(e) => setTextValue(e.target.value)}
                      placeholder={t.editor.textPlaceholder}
                      rows={Math.max(2, textValue.split('\n').length)}
                      style={{
                        left: `${(textPos.x / imgWidth) * 100}%`,
                        top: `${(textPos.y / imgHeight) * 100}%`,
                        fontFamily: textFont,
                        fontSize: `${Math.max(11, Math.round(textSize * effectiveScale))}px`,
                        lineHeight: 1.25,
                        fontWeight: textBold ? 'bold' : 'normal',
                        color: rgbaToCss(textColor)
                      }}
                    />
                  )}
                </div>
              </div>

              <div className="ps-status-bar">
                <div className="ps-status-left">
                  <span className="ps-status-dim">
                    {imgWidth} × {imgHeight} px
                  </span>
                  {hasMagicMask && (
                    <span className="ps-status-sel">{t.editor.magicActiveStatus}</span>
                  )}
                  {statusMessage && <span className="image-editor-status">{statusMessage}</span>}
                </div>
                <div className="ps-zoom-controls">
                  <button type="button" className="icon-btn" onClick={handleZoomOut} title={t.editor.zoomOut}>
                    <ZoomOut size={13} />
                  </button>
                  <button type="button" className="mini-btn" onClick={() => setZoom(null)} title={t.editor.zoomFit}>
                    {zoom === null ? t.editor.zoomFitLabel(Math.round(effectiveScale * 100)) : `${Math.round(zoom * 100)}%`}
                  </button>
                  <button type="button" className="mini-btn" onClick={() => setZoom(1)} title={t.editor.zoomActualTitle}>
                    100%
                  </button>
                  <button type="button" className="icon-btn" onClick={handleZoomIn} title={t.editor.zoomIn}>
                    <ZoomIn size={13} />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Inspector Sidebar */}
            <aside className="image-editor-sidebar ps-inspector">
              <div className="ps-inspector-tabs">
                <button
                  type="button"
                  className={`ps-inspector-tab ${inspectorTab === 'layers' ? 'is-active' : ''}`}
                  onClick={() => setInspectorTab('layers')}
                >
                  {t.editor.inspectorTabs.layers}
                </button>
                <button
                  type="button"
                  className={`ps-inspector-tab ${inspectorTab === 'adjust' ? 'is-active' : ''}`}
                  onClick={() => setInspectorTab('adjust')}
                >
                  {t.editor.inspectorTabs.adjust}
                </button>
                <button
                  type="button"
                  className={`ps-inspector-tab ${inspectorTab === 'filters' ? 'is-active' : ''}`}
                  onClick={() => setInspectorTab('filters')}
                >
                  {t.editor.inspectorTabs.filters}
                </button>
                <button
                  type="button"
                  className={`ps-inspector-tab ${inspectorTab === 'resize' ? 'is-active' : ''}`}
                  onClick={() => setInspectorTab('resize')}
                >
                  {t.editor.inspectorTabs.resize}
                </button>
              </div>

              {inspectorTab === 'layers' && (
                <div className="image-tool-section">
                  <div className="image-layer-header">
                    <h3 className="image-tool-title">
                      <Layers size={13} />
                      <span>{t.editor.layersCount(layerMetas.length)}</span>
                    </h3>
                    <div className="image-layer-header-actions">
                      <button type="button" className="mini-btn" onClick={handleAddLayer} title={t.editor.addLayerTitle}>
                        <Plus size={12} />
                        <span>{t.editor.add}</span>
                      </button>
                      {layerMetas.length > 1 && (
                        <button type="button" className="mini-btn" onClick={handleMergeVisibleLayers} title={t.editor.mergeLayersTitle}>
                          <span>{t.editor.merge}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="image-layer-list">
                    {[...layerMetas].reverse().map((layer) => {
                      const isActive = layer.id === activeLayerId;
                      return (
                        <div
                          key={layer.id}
                          className={`image-layer-row ${isActive ? 'is-active' : ''}`}
                          onClick={() => setActiveLayerId(layer.id)}
                          onDoubleClick={() => {
                            if (layer.kind !== 'text') return;
                            const target = layersRef.current.find((l) => l.id === layer.id);
                            if (!target?.textData) return;
                            setTool('text');
                            setActiveLayerId(target.id);
                            setEditingTextLayerId(target.id);
                            setTextValue(target.textData.text);
                            setTextSize(target.textData.fontSize);
                            setTextColor({ ...target.textData.color });
                            setTextFont(target.textData.fontFamily);
                            setTextBold(target.textData.bold);
                            setTextPos({ x: target.textData.x, y: target.textData.y });
                            setIsEditingText(true);
                            requestAnimationFrame(() => textAreaRef.current?.focus());
                          }}
                          title={layer.kind === 'text' ? t.editor.doubleClickEditText : undefined}
                        >
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleLayerVisible(layer.id);
                            }}
                            title={layer.visible ? t.editor.hideLayer : t.editor.showLayer}
                          >
                            {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                          {layer.kind === 'text' && <span className="ps-layer-badge">T</span>}
                          <span className="image-layer-name">{layer.name}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveLayer(layer.id, 'up');
                            }}
                            title={t.editor.moveUp}
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveLayer(layer.id, 'down');
                            }}
                            title={t.editor.moveDown}
                          >
                            <ArrowDown size={11} />
                          </button>
                          {layerMetas.length > 1 && (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLayer(layer.id);
                              }}
                              title={t.editor.deleteLayerTitle}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {activeLayerMeta && (
                    <label className="image-slider-row">
                      <div className="image-slider-head">
                        <span>{t.editor.layerOpacity}</span>
                        <span>{activeLayerMeta.opacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeLayerMeta.opacity}
                        onChange={(e) => handleLayerOpacityChange(activeLayerMeta.id, Number(e.target.value))}
                      />
                    </label>
                  )}
                </div>
              )}

              {inspectorTab === 'adjust' && (
                <div className="image-tool-section">
                  <h3 className="image-tool-title">
                    <Sliders size={13} />
                    <span>{t.editor.adjustTitle}</span>
                  </h3>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.brightness}</span>
                      <span>{brightness}%</span>
                    </div>
                    <input type="range" min={30} max={200} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.contrast}</span>
                      <span>{contrast}%</span>
                    </div>
                    <input type="range" min={30} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.saturation}</span>
                      <span>{saturation}%</span>
                    </div>
                    <input type="range" min={0} max={200} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.hue}</span>
                      <span>{hue}°</span>
                    </div>
                    <input type="range" min={-180} max={180} value={hue} onChange={(e) => setHue(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.exposure}</span>
                      <span>{exposure}</span>
                    </div>
                    <input type="range" min={-100} max={100} value={exposure} onChange={(e) => setExposure(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.sharpness}</span>
                      <span>{sharpness}%</span>
                    </div>
                    <input type="range" min={0} max={100} value={sharpness} onChange={(e) => setSharpness(Number(e.target.value))} />
                  </label>
                  <label className="image-slider-row">
                    <div className="image-slider-head">
                      <span>{t.editor.abstractLabel}</span>
                      <span>{abstractLevel}%</span>
                    </div>
                    <input type="range" min={0} max={100} value={abstractLevel} onChange={(e) => setAbstractLevel(Number(e.target.value))} />
                  </label>

                  <ToneCurveEditor
                    points={curvePoints}
                    t={t}
                    onChange={setCurvePoints}
                    onReset={() => setCurvePoints(DEFAULT_CURVE_POINTS)}
                  />

                  {hasAdjustmentsOrFilter && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="mini-btn mini-btn-primary" style={{ flex: 1 }} onClick={handleBakeAdjustments}>
                        {t.editor.applyToLayer}
                      </button>
                      <button type="button" className="mini-btn" onClick={handleResetAdjustments}>
                        {t.editor.reset}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'filters' && (
                <div className="image-tool-section">
                  <h3 className="image-tool-title">
                    <Sparkles size={13} />
                    <span>{t.editor.filtersSectionTitle}</span>
                  </h3>
                  <div className="ps-filter-grid">
                    {PHOTO_FILTER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`ps-filter-chip ${activeFilterId === preset.id ? 'is-active' : ''}`}
                        onClick={() => setActiveFilterId(preset.id)}
                      >
                        {t.editor.filterPresets[preset.id] ?? preset.label}
                      </button>
                    ))}
                  </div>
                  {hasAdjustmentsOrFilter && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <button type="button" className="mini-btn mini-btn-primary" style={{ flex: 1 }} onClick={handleBakeAdjustments}>
                        {t.editor.bakeFilters}
                      </button>
                      <button type="button" className="mini-btn" onClick={handleResetAdjustments}>
                        {t.editor.reset}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'resize' && (
                <div className="image-tool-section">
                  <h3 className="image-tool-title">
                    <Maximize2 size={13} />
                    <span>{t.editor.resize}</span>
                  </h3>
                  <div className="image-resize-row">
                    <input
                      type="number"
                      min={1}
                      max={8000}
                      value={resizeW}
                      onChange={(e) => setResizeW(Number(e.target.value))}
                      aria-label={t.editor.width}
                    />
                    <span>×</span>
                    <input
                      type="number"
                      min={1}
                      max={8000}
                      value={resizeH}
                      onChange={(e) => setResizeH(Number(e.target.value))}
                      aria-label={t.editor.height}
                    />
                    <button type="button" className="mini-btn" onClick={handleApplyResize}>
                      {t.editor.apply}
                    </button>
                  </div>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
