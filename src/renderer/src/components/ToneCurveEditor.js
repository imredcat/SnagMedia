import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { buildCurveLut, DEFAULT_CURVE_POINTS } from './imageEditorUtils';
export default function ToneCurveEditor({ points, t, onChange, onReset }) {
    const svgRef = useRef(null);
    const [draggingIdx, setDraggingIdx] = useState(null);
    const pathD = useMemo(() => {
        const lut = buildCurveLut(points);
        const cmds = [];
        for (let x = 0; x <= 255; x += 4) {
            const y = lut[x];
            const sx = (x / 255) * 200;
            const sy = 120 - (y / 255) * 120;
            cmds.push(`${x === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
        }
        const lastY = 120 - (lut[255] / 255) * 120;
        cmds.push(`L200.0,${lastY.toFixed(1)}`);
        return cmds.join(' ');
    }, [points]);
    const updatePointFromEvent = (clientX, clientY, idx) => {
        const svg = svgRef.current;
        if (!svg)
            return;
        const rect = svg.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
        const nextValY = Math.round(ny * 255);
        let nextValX = Math.round(nx * 255);
        if (idx === 0)
            nextValX = 0;
        else if (idx === points.length - 1)
            nextValX = 255;
        else {
            const minX = points[idx - 1].x + 8;
            const maxX = points[idx + 1].x - 8;
            nextValX = Math.max(minX, Math.min(maxX, nextValX));
        }
        onChange(points.map((p, i) => (i === idx ? { x: nextValX, y: nextValY } : p)));
    };
    return (_jsxs("div", { className: "ps-curve-box", children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, children: [_jsx("span", { style: { fontSize: 11.5, fontWeight: 600 }, children: t.editor.toneCurveTitle }), _jsx("button", { type: "button", className: "mini-btn", onClick: () => onReset(), title: t.editor.toneCurveResetTitle, children: t.editor.reset })] }), _jsxs("svg", { ref: svgRef, viewBox: "0 0 200 120", className: "ps-curve-svg", onPointerMove: (e) => {
                    if (draggingIdx === null)
                        return;
                    updatePointFromEvent(e.clientX, e.clientY, draggingIdx);
                }, onPointerUp: () => setDraggingIdx(null), onPointerLeave: () => setDraggingIdx(null), children: [_jsx("line", { x1: "50", y1: "0", x2: "50", y2: "120", stroke: "rgba(255,255,255,0.08)", strokeWidth: "1" }), _jsx("line", { x1: "100", y1: "0", x2: "100", y2: "120", stroke: "rgba(255,255,255,0.12)", strokeWidth: "1" }), _jsx("line", { x1: "150", y1: "0", x2: "150", y2: "120", stroke: "rgba(255,255,255,0.08)", strokeWidth: "1" }), _jsx("line", { x1: "0", y1: "30", x2: "200", y2: "30", stroke: "rgba(255,255,255,0.08)", strokeWidth: "1" }), _jsx("line", { x1: "0", y1: "60", x2: "200", y2: "60", stroke: "rgba(255,255,255,0.12)", strokeWidth: "1" }), _jsx("line", { x1: "0", y1: "90", x2: "200", y2: "90", stroke: "rgba(255,255,255,0.08)", strokeWidth: "1" }), _jsx("line", { x1: "0", y1: "120", x2: "200", y2: "0", stroke: "rgba(255,255,255,0.18)", strokeDasharray: "3 3", strokeWidth: "1" }), _jsx("path", { d: pathD, fill: "none", stroke: "#4f8cff", strokeWidth: "2" }), points.map((pt, idx) => {
                        const cx = (pt.x / 255) * 200;
                        const cy = 120 - (pt.y / 255) * 120;
                        return (_jsx("circle", { cx: cx, cy: cy, r: 5, fill: draggingIdx === idx ? '#facc15' : '#ffffff', stroke: "#4f8cff", strokeWidth: "2", style: { cursor: 'grab' }, onPointerDown: (e) => {
                                e.stopPropagation();
                                e.target.setPointerCapture(e.pointerId);
                                setDraggingIdx(idx);
                            } }, idx));
                    })] }), _jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--muted)' }, children: [_jsx("span", { children: t.editor.toneCurveShadows }), _jsx("span", { children: t.editor.toneCurveMidtones }), _jsx("span", { children: t.editor.toneCurveHighlights })] })] }));
}
export { DEFAULT_CURVE_POINTS };
