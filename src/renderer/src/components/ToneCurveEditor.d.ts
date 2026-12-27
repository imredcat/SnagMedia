import { DEFAULT_CURVE_POINTS, type CurvePoint } from './imageEditorUtils';
export default function ToneCurveEditor({ points, onChange, onReset }: {
    points: CurvePoint[];
    onChange: (next: CurvePoint[]) => void;
    onReset: () => void;
}): import("react").JSX.Element;
export { DEFAULT_CURVE_POINTS };
