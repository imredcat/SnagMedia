export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number; // 0..255
}

export function rgbaToCss(c: RgbaColor): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${(c.a / 255).toFixed(3)})`;
}

export function rgbaToHex(c: RgbaColor): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

export function hexToRgbaObj(hex: string, alpha = 255): RgbaColor {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0, a: alpha };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255, a: alpha };
}

export interface CurvePoint {
  x: number; // 0..255
  y: number; // 0..255
}

export const DEFAULT_CURVE_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 64, y: 64 },
  { x: 128, y: 128 },
  { x: 192, y: 192 },
  { x: 255, y: 255 }
];

export function isDefaultCurve(points: CurvePoint[]): boolean {
  return points.every((p, i) => Math.abs(p.x - DEFAULT_CURVE_POINTS[i].x) < 1 && Math.abs(p.y - DEFAULT_CURVE_POINTS[i].y) < 1);
}

/** Builds a smooth 256-entry LUT from sorted curve control points. */
export function buildCurveLut(points: CurvePoint[]): number[] {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const lut = new Array<number>(256);
  for (let x = 0; x < 256; x++) {
    if (x <= sorted[0].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(sorted[0].y)));
      continue;
    }
    if (x >= sorted[sorted.length - 1].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(sorted[sorted.length - 1].y)));
      continue;
    }
    let idx = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      if (x >= sorted[i].x && x <= sorted[i + 1].x) {
        idx = i;
        break;
      }
    }
    const p0 = sorted[Math.max(0, idx - 1)];
    const p1 = sorted[idx];
    const p2 = sorted[idx + 1];
    const p3 = sorted[Math.min(sorted.length - 1, idx + 2)];
    const span = Math.max(1, p2.x - p1.x);
    const t = (x - p1.x) / span;
    const t2 = t * t;
    const t3 = t2 * t;
    // Catmull-Rom spline interpolation
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    lut[x] = Math.max(0, Math.min(255, Math.round(y)));
  }
  return lut;
}

export interface FilterPresetItem {
  id: string;
  label: string;
}

/** 30 popular photo filter presets + original ('none') executed in Rust */
export const PHOTO_FILTER_PRESETS: FilterPresetItem[] = [
  { id: 'none', label: '원본 (없음)' },
  { id: 'vivid', label: '1. 비비드 (선명)' },
  { id: 'warm_sun', label: '2. 웜 선샤인' },
  { id: 'cool_breeze', label: '3. 쿨 브리즈' },
  { id: 'vintage_film', label: '4. 빈티지 필름' },
  { id: 'noir', label: '5. 누아르 흑백' },
  { id: 'mono_soft', label: '6. 소프트 모노' },
  { id: 'sepia', label: '7. 클래식 세피아' },
  { id: 'cinematic', label: '8. 시네마틱' },
  { id: 'pastel_dream', label: '9. 파스텔 드림' },
  { id: 'golden_hour', label: '10. 골든 아워' },
  { id: 'cyberpunk', label: '11. 사이버펑크' },
  { id: 'fade_matte', label: '12. 매트 페이드' },
  { id: 'arctic', label: '13. 아크틱 블루' },
  { id: 'forest', label: '14. 포레스트' },
  { id: 'sunset_glow', label: '15. 선셋 글로우' },
  { id: 'high_key', label: '16. 하이키 (화사)' },
  { id: 'low_key', label: '17. 로우키 (딥)' },
  { id: 'retro_70s', label: '18. 70년대 레트로' },
  { id: 'kodak_portra', label: '19. 포트라 필름' },
  { id: 'fuji_velvia', label: '20. 벨비아 풍경' },
  { id: 'bleach_bypass', label: '21. 블리치 바이패스' },
  { id: 'cross_process', label: '22. 크로스 프로세스' },
  { id: 'lomo', label: '23. 로모그래피' },
  { id: 'cherry_blossom', label: '24. 벚꽃 핑크' },
  { id: 'midnight_blue', label: '25. 미드나잇 블루' },
  { id: 'autumn_amber', label: '26. 가을 앰버' },
  { id: 'emerald', label: '27. 에메랄드' },
  { id: 'duotone_purple', label: '28. 듀오톤 퍼플' },
  { id: 'sketch_ink', label: '29. 잉크 스케치' },
  { id: 'pop_art', label: '30. 팝아트' }
];

export const FONT_SIZE_OPTIONS = [
  10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72, 96, 120
];

export const FONT_OPTIONS = [
  { labelKey: 'system' as const, value: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { labelKey: 'appleSd' as const, value: '"Apple SD Gothic Neo", sans-serif' },
  { labelKey: 'gothic' as const, value: '"Nanum Gothic", "Malgun Gothic", sans-serif' },
  { labelKey: 'serif' as const, value: '"AppleMyungjo", "NanumMyungjo", Batang, serif' },
  { labelKey: 'mono' as const, value: '"SF Mono", Menlo, Consolas, monospace' },
  { labelKey: 'impact' as const, value: 'Impact, "Apple SD Gothic Neo", sans-serif' }
] as const;
