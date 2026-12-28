export interface RgbaColor {
    r: number;
    g: number;
    b: number;
    a: number;
}
export declare function rgbaToCss(c: RgbaColor): string;
export declare function rgbaToHex(c: RgbaColor): string;
export declare function hexToRgbaObj(hex: string, alpha?: number): RgbaColor;
export interface CurvePoint {
    x: number;
    y: number;
}
export declare const DEFAULT_CURVE_POINTS: CurvePoint[];
export declare function isDefaultCurve(points: CurvePoint[]): boolean;
/** Builds a smooth 256-entry LUT from sorted curve control points. */
export declare function buildCurveLut(points: CurvePoint[]): number[];
export interface FilterPresetItem {
    id: string;
    label: string;
}
/** 30 popular photo filter presets + original ('none') executed in Rust */
export declare const PHOTO_FILTER_PRESETS: FilterPresetItem[];
export declare const FONT_SIZE_OPTIONS: number[];
export declare const FONT_OPTIONS: readonly [{
    readonly labelKey: "system";
    readonly value: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif";
}, {
    readonly labelKey: "appleSd";
    readonly value: "\"Apple SD Gothic Neo\", sans-serif";
}, {
    readonly labelKey: "gothic";
    readonly value: "\"Nanum Gothic\", \"Malgun Gothic\", sans-serif";
}, {
    readonly labelKey: "serif";
    readonly value: "\"AppleMyungjo\", \"NanumMyungjo\", Batang, serif";
}, {
    readonly labelKey: "mono";
    readonly value: "\"SF Mono\", Menlo, Consolas, monospace";
}, {
    readonly labelKey: "impact";
    readonly value: "Impact, \"Apple SD Gothic Neo\", sans-serif";
}];
