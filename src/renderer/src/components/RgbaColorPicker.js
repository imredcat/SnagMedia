import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { hexToRgbaObj, rgbaToCss, rgbaToHex } from './imageEditorUtils';
export default function RgbaColorPicker({ color, onChange, title, pickBaseColorTitle }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 80, left: 80 });
    const btnRef = useRef(null);
    const popRef = useRef(null);
    useEffect(() => {
        if (!open)
            return;
        const onDown = (e) => {
            if (popRef.current &&
                !popRef.current.contains(e.target) &&
                btnRef.current &&
                !btnRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        window.addEventListener('mousedown', onDown);
        return () => window.removeEventListener('mousedown', onDown);
    }, [open]);
    const toggleOpen = () => {
        if (!open && btnRef.current) {
            const rect = btnRef.current.getBoundingClientRect();
            setPos({
                top: Math.min(window.innerHeight - 210, rect.bottom + 6),
                left: Math.min(window.innerWidth - 245, Math.max(8, rect.left))
            });
        }
        setOpen((v) => !v);
    };
    const updateChannel = (key, val) => {
        const clamped = Math.max(0, Math.min(255, Math.round(Number.isFinite(val) ? val : 0)));
        onChange({ ...color, [key]: clamped });
    };
    return (_jsxs("div", { className: "ps-rgba-wrap", children: [_jsx("button", { ref: btnRef, type: "button", className: "ps-rgba-btn", title: title ?? `RGBA(${color.r}, ${color.g}, ${color.b}, ${color.a})`, onClick: toggleOpen, children: _jsx("span", { style: { background: rgbaToCss(color) } }) }), open && (_jsxs("div", { ref: popRef, className: "ps-rgba-popover", style: { top: `${pos.top}px`, left: `${pos.left}px` }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, children: [_jsx("input", { type: "color", value: rgbaToHex(color), onChange: (e) => onChange(hexToRgbaObj(e.target.value, color.a)), title: pickBaseColorTitle ?? 'Pick base color' }), _jsxs("span", { style: { fontSize: 11, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }, children: ["rgba(", color.r, ", ", color.g, ", ", color.b, ", ", Math.round((color.a / 255) * 100), "%)"] })] }), ['r', 'g', 'b', 'a'].map((ch) => (_jsxs("label", { className: "ps-rgba-row", children: [_jsx("span", { style: { fontWeight: 700, textTransform: 'uppercase' }, children: ch }), _jsx("input", { type: "range", min: 0, max: 255, value: color[ch], onChange: (e) => updateChannel(ch, Number(e.target.value)) }), _jsx("input", { type: "number", min: 0, max: 255, value: color[ch], onChange: (e) => updateChannel(ch, Number(e.target.value)) })] }, ch)))] }))] }));
}
