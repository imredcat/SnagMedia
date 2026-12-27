import { type RgbaColor } from './imageEditorUtils';
export default function RgbaColorPicker({ color, onChange, title }: {
    color: RgbaColor;
    onChange: (next: RgbaColor) => void;
    title?: string;
}): import("react").JSX.Element;
