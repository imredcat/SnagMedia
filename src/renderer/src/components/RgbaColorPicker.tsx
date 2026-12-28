import { useEffect, useRef, useState } from 'react';
import { hexToRgbaObj, rgbaToCss, rgbaToHex, type RgbaColor } from './imageEditorUtils';

export default function RgbaColorPicker({
  color,
  onChange,
  title,
  pickBaseColorTitle
}: {
  color: RgbaColor;
  onChange: (next: RgbaColor) => void;
  title?: string;
  pickBaseColorTitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 80, left: 80 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        popRef.current &&
        !popRef.current.contains(e.target as Node) &&
        btnRef.current &&
        !btnRef.current.contains(e.target as Node)
      ) {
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

  const updateChannel = (key: keyof RgbaColor, val: number) => {
    const clamped = Math.max(0, Math.min(255, Math.round(Number.isFinite(val) ? val : 0)));
    onChange({ ...color, [key]: clamped });
  };

  return (
    <div className="ps-rgba-wrap">
      <button
        ref={btnRef}
        type="button"
        className="ps-rgba-btn"
        title={title ?? `RGBA(${color.r}, ${color.g}, ${color.b}, ${color.a})`}
        onClick={toggleOpen}
      >
        <span style={{ background: rgbaToCss(color) }} />
      </button>

      {open && (
        <div
          ref={popRef}
          className="ps-rgba-popover"
          style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <input
              type="color"
              value={rgbaToHex(color)}
              onChange={(e) => onChange(hexToRgbaObj(e.target.value, color.a))}
              title={pickBaseColorTitle ?? 'Pick base color'}
            />
            <span style={{ fontSize: 11, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
              rgba({color.r}, {color.g}, {color.b}, {Math.round((color.a / 255) * 100)}%)
            </span>
          </div>

          {(['r', 'g', 'b', 'a'] as const).map((ch) => (
            <label key={ch} className="ps-rgba-row">
              <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>{ch}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={color[ch]}
                onChange={(e) => updateChannel(ch, Number(e.target.value))}
              />
              <input
                type="number"
                min={0}
                max={255}
                value={color[ch]}
                onChange={(e) => updateChannel(ch, Number(e.target.value))}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
