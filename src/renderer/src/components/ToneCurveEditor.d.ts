import type { AppMessages } from '../i18n';
import { DEFAULT_CURVE_POINTS, type CurvePoint } from './imageEditorUtils';
export default function ToneCurveEditor({ points, t, onChange, onReset }: {
    points: CurvePoint[];
    t: AppMessages;
    onChange: (next: CurvePoint[]) => void;
    onReset: () => void;
}): import("react").JSX.Element;
export { DEFAULT_CURVE_POINTS };
