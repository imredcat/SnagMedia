import { type RgbaColor } from './imageEditorUtils';
export default function RgbaColorPicker({ color, onChange, title, pickBaseColorTitle }: {
    color: RgbaColor;
    onChange: (next: RgbaColor) => void;
    title?: string;
    pickBaseColorTitle?: string;
}): import("react").JSX.Element;
