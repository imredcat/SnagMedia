use napi::bindgen_prelude::Buffer;
use napi_derive::napi;
use rayon::prelude::*;

#[napi(object)]
pub struct ImageAdjustParams {
    pub brightness: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub hue: f64,
    pub exposure: f64,
    pub sharpness: f64,
    pub abstract_level: f64,
    pub curve_lut: Option<Vec<u8>>,
    pub filter_id: String,
}

#[inline(always)]
fn clamp_u8(v: f32) -> u8 {
    if v <= 0.0 {
        0
    } else if v >= 255.0 {
        255
    } else {
        v as u8
    }
}

#[inline(always)]
fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline(always)]
fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let rf = r / 255.0;
    let gf = g / 255.0;
    let bf = b / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let l = (max + min) * 0.5;
    if (max - min).abs() < 1e-6 {
        return (0.0, 0.0, l);
    }
    let d = max - min;
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let h = if (max - rf).abs() < 1e-6 {
        (gf - bf) / d + if gf < bf { 6.0 } else { 0.0 }
    } else if (max - gf).abs() < 1e-6 {
        (bf - rf) / d + 2.0
    } else {
        (rf - gf) / d + 4.0
    };
    (h / 6.0, s, l)
}

#[inline(always)]
fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 {
        t += 1.0;
    }
    if t > 1.0 {
        t -= 1.0;
    }
    if t < 1.0 / 6.0 {
        return p + (q - p) * 6.0 * t;
    }
    if t < 0.5 {
        return q;
    }
    if t < 2.0 / 3.0 {
        return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    }
    p
}

#[inline(always)]
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s <= 1e-6 {
        let v = l * 255.0;
        return (v, v, v);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    (
        hue_to_rgb(p, q, h + 1.0 / 3.0) * 255.0,
        hue_to_rgb(p, q, h) * 255.0,
        hue_to_rgb(p, q, h - 1.0 / 3.0) * 255.0,
    )
}

#[inline(always)]
fn apply_filter_preset(
    filter_id: &str,
    mut r: f32,
    mut g: f32,
    mut b: f32,
    nx: f32,
    ny: f32,
) -> (f32, f32, f32) {
    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let dx = nx - 0.5;
    let dy = ny - 0.5;
    let dist2 = dx * dx + dy * dy;

    match filter_id {
        "vivid" => {
            r = (r - 128.0) * 1.18 + 128.0;
            g = (g - 128.0) * 1.18 + 128.0;
            b = (b - 128.0) * 1.18 + 128.0;
            r = mix(lum, r, 1.32);
            g = mix(lum, g, 1.32);
            b = mix(lum, b, 1.32);
        }
        "warm_sun" => {
            r = r * 1.08 + 12.0;
            g = g * 1.03 + 4.0;
            b = b * 0.90;
        }
        "cool_breeze" => {
            r = r * 0.90;
            g = g * 1.02 + 3.0;
            b = b * 1.12 + 12.0;
        }
        "vintage_film" => {
            r = r * 0.92 + 18.0;
            g = g * 0.90 + 16.0;
            b = b * 0.78 + 22.0;
            r = mix(lum, r, 0.82);
            g = mix(lum, g, 0.82);
            b = mix(lum, b, 0.82);
        }
        "noir" => {
            let v = (lum - 128.0) * 1.45 + 124.0;
            r = v;
            g = v;
            b = v;
        }
        "mono_soft" => {
            let v = (lum - 128.0) * 0.88 + 134.0;
            r = v;
            g = v;
            b = v;
        }
        "sepia" => {
            let nr = 0.393 * r + 0.769 * g + 0.189 * b;
            let ng = 0.349 * r + 0.686 * g + 0.168 * b;
            let nb = 0.272 * r + 0.534 * g + 0.131 * b;
            r = nr;
            g = ng;
            b = nb;
        }
        "cinematic" => {
            // Teal shadows & warm orange highlights
            let t = (lum / 255.0).clamp(0.0, 1.0);
            r = mix(r * 0.86, r * 1.12 + 10.0, t);
            g = mix(g * 1.02 + 6.0, g * 1.01, t);
            b = mix(b * 1.14 + 14.0, b * 0.86, t);
            r = (r - 128.0) * 1.14 + 128.0;
            g = (g - 128.0) * 1.14 + 128.0;
            b = (b - 128.0) * 1.14 + 128.0;
        }
        "pastel_dream" => {
            r = mix(lum, r, 0.72) * 1.05 + 22.0;
            g = mix(lum, g, 0.72) * 1.02 + 18.0;
            b = mix(lum, b, 0.72) * 1.06 + 26.0;
        }
        "golden_hour" => {
            r = r * 1.15 + 16.0;
            g = g * 1.02 + 6.0;
            b = b * 0.78;
        }
        "cyberpunk" => {
            let t = (lum / 255.0).clamp(0.0, 1.0);
            r = mix(r * 0.85 + 20.0, r * 1.25 + 18.0, t);
            g = mix(g * 1.12, g * 0.85, t);
            b = mix(b * 1.32 + 24.0, b * 1.15 + 10.0, 1.0 - t);
            r = (r - 128.0) * 1.22 + 128.0;
            g = (g - 128.0) * 1.22 + 128.0;
            b = (b - 128.0) * 1.22 + 128.0;
        }
        "fade_matte" => {
            r = r * 0.82 + 28.0;
            g = g * 0.82 + 26.0;
            b = b * 0.82 + 30.0;
        }
        "arctic" => {
            r = r * 0.88 + 12.0;
            g = g * 1.04 + 14.0;
            b = b * 1.18 + 20.0;
        }
        "forest" => {
            r = r * 0.88;
            g = g * 1.08 + 8.0;
            b = b * 0.86 + 4.0;
            r = (r - 128.0) * 1.1 + 128.0;
            g = (g - 128.0) * 1.1 + 128.0;
            b = (b - 128.0) * 1.1 + 128.0;
        }
        "sunset_glow" => {
            r = r * 1.14 + 14.0;
            g = g * 0.94 + 8.0;
            b = b * 0.92 + 12.0;
        }
        "high_key" => {
            r = (r * 1.16 + 22.0).min(255.0);
            g = (g * 1.16 + 22.0).min(255.0);
            b = (b * 1.16 + 22.0).min(255.0);
            r = mix(lum, r, 0.85);
            g = mix(lum, g, 0.85);
            b = mix(lum, b, 0.85);
        }
        "low_key" => {
            r = (r - 128.0) * 1.28 + 102.0;
            g = (g - 128.0) * 1.28 + 102.0;
            b = (b - 128.0) * 1.28 + 102.0;
        }
        "retro_70s" => {
            r = r * 1.08 + 16.0;
            g = g * 1.01 + 10.0;
            b = b * 0.72 + 18.0;
        }
        "kodak_portra" => {
            r = r * 1.04 + 8.0;
            g = g * 1.02 + 5.0;
            b = b * 0.95 + 6.0;
            r = mix(lum, r, 1.08);
            g = mix(lum, g, 1.08);
            b = mix(lum, b, 1.08);
        }
        "fuji_velvia" => {
            r = mix(lum, r, 1.42);
            g = mix(lum, g, 1.42);
            b = mix(lum, b, 1.42);
            r = (r - 128.0) * 1.16 + 128.0;
            g = (g - 128.0) * 1.16 + 128.0;
            b = (b - 128.0) * 1.16 + 128.0;
        }
        "bleach_bypass" => {
            r = mix(lum, r, 0.42);
            g = mix(lum, g, 0.42);
            b = mix(lum, b, 0.42);
            r = (r - 128.0) * 1.35 + 128.0;
            g = (g - 128.0) * 1.35 + 128.0;
            b = (b - 128.0) * 1.35 + 128.0;
        }
        "cross_process" => {
            let t = (lum / 255.0).clamp(0.0, 1.0);
            r = mix(r * 0.88, r * 1.16 + 14.0, t);
            g = mix(g * 1.10 + 6.0, g * 1.04, t);
            b = mix(b * 1.18 + 14.0, b * 0.78, t);
        }
        "lomo" => {
            let vig = (1.0 - dist2 * 1.65).clamp(0.28, 1.0);
            r = mix(lum, r, 1.35) * vig;
            g = mix(lum, g, 1.35) * vig;
            b = mix(lum, b, 1.35) * vig;
            r = (r - 128.0) * 1.25 + 128.0;
            g = (g - 128.0) * 1.25 + 128.0;
            b = (b - 128.0) * 1.25 + 128.0;
        }
        "cherry_blossom" => {
            r = r * 1.08 + 20.0;
            g = g * 0.96 + 10.0;
            b = b * 1.04 + 18.0;
        }
        "midnight_blue" => {
            r = r * 0.76;
            g = g * 0.84 + 4.0;
            b = b * 1.16 + 18.0;
        }
        "autumn_amber" => {
            r = r * 1.16 + 10.0;
            g = g * 0.98 + 4.0;
            b = b * 0.74;
        }
        "emerald" => {
            r = r * 0.82;
            g = g * 1.12 + 10.0;
            b = b * 0.98 + 8.0;
        }
        "duotone_purple" => {
            let t = (lum / 255.0).clamp(0.0, 1.0);
            r = mix(46.0, 245.0, t);
            g = mix(18.0, 168.0, t);
            b = mix(92.0, 255.0, t);
        }
        "sketch_ink" => {
            let v = if lum > 132.0 { 242.0 } else if lum > 88.0 { 130.0 } else { 22.0 };
            r = v;
            g = v;
            b = v;
        }
        "pop_art" => {
            r = mix(lum, r, 1.5);
            g = mix(lum, g, 1.5);
            b = mix(lum, b, 1.5);
            r = (r / 64.0).round() * 64.0;
            g = (g / 64.0).round() * 64.0;
            b = (b / 64.0).round() * 64.0;
        }
        _ => {}
    }

    (r, g, b)
}

#[napi]
pub fn process_image_rgba(
    rgba: Buffer,
    width: u32,
    height: u32,
    params: ImageAdjustParams,
) -> napi::Result<Buffer> {
    let w = width as usize;
    let h = height as usize;
    let expected = w * h * 4;
    let src = rgba.as_ref();
    if src.len() < expected || w == 0 || h == 0 {
        return Err(napi::Error::from_reason("Invalid RGBA buffer dimensions"));
    }

    let mut out = src[..expected].to_vec();

    // 1. Sharpness (3x3 Unsharp Mask) if sharpness > 0
    if params.sharpness > 0.5 && w >= 3 && h >= 3 {
        let amount = (params.sharpness as f32 / 100.0) * 1.6;
        let snapshot = out.clone();
        out.par_chunks_mut(w * 4).enumerate().for_each(|(y, row)| {
            if y == 0 || y + 1 >= h {
                return;
            }
            for x in 1..(w - 1) {
                let idx = (y * w + x) * 4;
                for c in 0..3 {
                    let center = snapshot[idx + c] as f32;
                    let neighbors = (snapshot[idx - 4 + c] as f32
                        + snapshot[idx + 4 + c] as f32
                        + snapshot[idx - w * 4 + c] as f32
                        + snapshot[idx + w * 4 + c] as f32)
                        * 0.25;
                    let sharpened = center + (center - neighbors) * amount;
                    row[x * 4 + c] = clamp_u8(sharpened);
                }
            }
        });
    }

    let bright_factor = (params.brightness as f32) / 100.0;
    let contrast_factor = (params.contrast as f32) / 100.0;
    let sat_factor = (params.saturation as f32) / 100.0;
    let hue_shift = (params.hue as f32) / 360.0;
    let exp_mult = 2.0_f32.powf((params.exposure as f32) / 50.0);
    let abs_t = (params.abstract_level as f32).clamp(0.0, 100.0) / 100.0;
    let curve_lut = params.curve_lut.as_deref();
    let filter_id = params.filter_id.as_str();
    let wf = w as f32;
    let hf = h as f32;

    out.par_chunks_mut(w * 4).enumerate().for_each(|(y, row)| {
        let ny = y as f32 / hf;
        for x in 0..w {
            let i = x * 4;
            if row[i + 3] == 0 {
                continue;
            }
            let mut r = row[i] as f32;
            let mut g = row[i + 1] as f32;
            let mut b = row[i + 2] as f32;

            // Exposure & Brightness
            r *= exp_mult * bright_factor;
            g *= exp_mult * bright_factor;
            b *= exp_mult * bright_factor;

            // Contrast
            r = (r - 128.0) * contrast_factor + 128.0;
            g = (g - 128.0) * contrast_factor + 128.0;
            b = (b - 128.0) * contrast_factor + 128.0;

            // Hue & Saturation
            if hue_shift.abs() > 1e-4 {
                let (mut hh, ss, ll) = rgb_to_hsl(clamp_u8(r) as f32, clamp_u8(g) as f32, clamp_u8(b) as f32);
                hh = (hh + hue_shift).rem_euclid(1.0);
                let (nr, ng, nb) = hsl_to_rgb(hh, ss, ll);
                r = nr;
                g = ng;
                b = nb;
            }
            if (sat_factor - 1.0).abs() > 1e-3 {
                let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                r = mix(lum, r, sat_factor);
                g = mix(lum, g, sat_factor);
                b = mix(lum, b, sat_factor);
            }

            // Filter preset
            if filter_id != "none" && !filter_id.is_empty() {
                let nx = x as f32 / wf;
                let (fr, fg, fb) = apply_filter_preset(filter_id, r, g, b, nx, ny);
                r = fr;
                g = fg;
                b = fb;
            }

            // Curve LUT
            if let Some(lut) = curve_lut {
                if lut.len() == 256 {
                    r = lut[clamp_u8(r) as usize] as f32;
                    g = lut[clamp_u8(g) as usize] as f32;
                    b = lut[clamp_u8(b) as usize] as f32;
                }
            }

            // Abstract / Posterize
            if abs_t > 0.001 {
                let levels = (24.0 - abs_t * 20.0).round().max(3.0);
                let step = 255.0 / (levels - 1.0);
                let hs = abs_t * 0.45;
                let nr = r * (1.0 - hs) + b * hs;
                let ng = g * (1.0 - hs * 0.5) + r * (hs * 0.5);
                let nb = b * (1.0 - hs) + g * hs;
                r = (nr / step).round() * step;
                g = (ng / step).round() * step;
                b = (nb / step).round() * step;
            }

            row[i] = clamp_u8(r);
            row[i + 1] = clamp_u8(g);
            row[i + 2] = clamp_u8(b);
        }
    });

    Ok(Buffer::from(out))
}

#[inline(always)]
fn within_tolerance(
    data: &[u8],
    idx: usize,
    tr: i32,
    tg: i32,
    tb: i32,
    ta: i32,
    max_rgb_dist_sq: f64,
    max_alpha_diff: i32,
) -> bool {
    let da = (data[idx + 3] as i32 - ta).abs();
    if da > max_alpha_diff {
        return false;
    }
    if ta == 0 && data[idx + 3] == 0 {
        return true;
    }
    let dr = (data[idx] as i32 - tr) as f64;
    let dg = (data[idx + 1] as i32 - tg) as f64;
    let db = (data[idx + 2] as i32 - tb) as f64;
    (dr * dr + dg * dg + db * db) <= max_rgb_dist_sq
}

#[napi]
pub fn flood_fill_rgba(
    rgba: Buffer,
    width: u32,
    height: u32,
    start_x: u32,
    start_y: u32,
    tolerance: f64,
    fill_rgba: Vec<u8>,
    mode: String,
) -> napi::Result<Buffer> {
    let w = width as usize;
    let h = height as usize;
    let sx = start_x as usize;
    let sy = start_y as usize;
    let expected = w * h * 4;
    let src = rgba.as_ref();
    if src.len() < expected || sx >= w || sy >= h {
        return Err(napi::Error::from_reason("Invalid flood fill parameters"));
    }

    let mut data = src[..expected].to_vec();
    let start_idx = (sy * w + sx) * 4;
    let tr = data[start_idx] as i32;
    let tg = data[start_idx + 1] as i32;
    let tb = data[start_idx + 2] as i32;
    let ta = data[start_idx + 3] as i32;

    let tol_norm = tolerance.clamp(0.0, 100.0) / 100.0;
    let max_rgb_dist = tol_norm * 441.67295593;
    let max_rgb_dist_sq = max_rgb_dist * max_rgb_dist;
    let max_alpha_diff = (tol_norm * 255.0).round() as i32;

    let fr = *fill_rgba.first().unwrap_or(&0);
    let fg = *fill_rgba.get(1).unwrap_or(&0);
    let fb = *fill_rgba.get(2).unwrap_or(&0);
    let fa = *fill_rgba.get(3).unwrap_or(&255);

    if mode == "fill"
        && data[start_idx] == fr
        && data[start_idx + 1] == fg
        && data[start_idx + 2] == fb
        && data[start_idx + 3] == fa
    {
        return Ok(Buffer::from(data));
    }

    if mode == "erase-global" {
        for pos in 0..(w * h) {
            let idx = pos * 4;
            if data[idx + 3] == 0 {
                continue;
            }
            if within_tolerance(&data, idx, tr, tg, tb, ta, max_rgb_dist_sq, max_alpha_diff) {
                data[idx + 3] = 0;
            }
        }
        return Ok(Buffer::from(data));
    }

    let mut visited = vec![0u8; w * h];
    let mut stack = Vec::with_capacity(4096);
    let start_pos = sy * w + sx;
    stack.push(start_pos);
    visited[start_pos] = 1;

    while let Some(pos) = stack.pop() {
        let px = pos % w;
        let py = pos / w;
        let idx = pos * 4;

        if mode == "erase-flood" {
            data[idx + 3] = 0;
        } else if fa < 255 && data[idx + 3] > 0 {
            // Alpha blending for semi-transparent RGBA fill
            let src_a = (fa as f32) / 255.0;
            let dst_a = (data[idx + 3] as f32) / 255.0;
            let out_a = src_a + dst_a * (1.0 - src_a);
            if out_a > 0.001 {
                data[idx] = clamp_u8(((fr as f32) * src_a + (data[idx] as f32) * dst_a * (1.0 - src_a)) / out_a);
                data[idx + 1] = clamp_u8(((fg as f32) * src_a + (data[idx + 1] as f32) * dst_a * (1.0 - src_a)) / out_a);
                data[idx + 2] = clamp_u8(((fb as f32) * src_a + (data[idx + 2] as f32) * dst_a * (1.0 - src_a)) / out_a);
                data[idx + 3] = clamp_u8(out_a * 255.0);
            }
        } else {
            data[idx] = fr;
            data[idx + 1] = fg;
            data[idx + 2] = fb;
            data[idx + 3] = fa;
        }

        let neighbors = [
            if px > 0 { Some(pos - 1) } else { None },
            if px + 1 < w { Some(pos + 1) } else { None },
            if py > 0 { Some(pos - w) } else { None },
            if py + 1 < h { Some(pos + w) } else { None },
        ];
        for n in neighbors.into_iter().flatten() {
            if visited[n] == 0
                && within_tolerance(&data, n * 4, tr, tg, tb, ta, max_rgb_dist_sq, max_alpha_diff)
            {
                visited[n] = 1;
                stack.push(n);
            }
        }
    }

    Ok(Buffer::from(data))
}

#[napi]
pub fn magic_wand_mask(
    rgba: Buffer,
    width: u32,
    height: u32,
    start_x: u32,
    start_y: u32,
    tolerance: f64,
    global: bool,
) -> napi::Result<Buffer> {
    let w = width as usize;
    let h = height as usize;
    let sx = start_x as usize;
    let sy = start_y as usize;
    let expected = w * h * 4;
    let data = rgba.as_ref();
    if data.len() < expected || sx >= w || sy >= h {
        return Err(napi::Error::from_reason("Invalid magic wand parameters"));
    }

    let start_idx = (sy * w + sx) * 4;
    let tr = data[start_idx] as i32;
    let tg = data[start_idx + 1] as i32;
    let tb = data[start_idx + 2] as i32;
    let ta = data[start_idx + 3] as i32;

    let tol_norm = tolerance.clamp(0.0, 100.0) / 100.0;
    let max_rgb_dist = tol_norm * 441.67295593;
    let max_rgb_dist_sq = max_rgb_dist * max_rgb_dist;
    let max_alpha_diff = (tol_norm * 255.0).round() as i32;

    let mut mask = vec![0u8; w * h];

    if global {
        for pos in 0..(w * h) {
            if within_tolerance(data, pos * 4, tr, tg, tb, ta, max_rgb_dist_sq, max_alpha_diff) {
                mask[pos] = 1;
            }
        }
        return Ok(Buffer::from(mask));
    }

    let mut stack = Vec::with_capacity(4096);
    let start_pos = sy * w + sx;
    stack.push(start_pos);
    mask[start_pos] = 1;

    while let Some(pos) = stack.pop() {
        let px = pos % w;
        let py = pos / w;
        let neighbors = [
            if px > 0 { Some(pos - 1) } else { None },
            if px + 1 < w { Some(pos + 1) } else { None },
            if py > 0 { Some(pos - w) } else { None },
            if py + 1 < h { Some(pos + w) } else { None },
        ];
        for n in neighbors.into_iter().flatten() {
            if mask[n] == 0
                && within_tolerance(data, n * 4, tr, tg, tb, ta, max_rgb_dist_sq, max_alpha_diff)
            {
                mask[n] = 1;
                stack.push(n);
            }
        }
    }

    Ok(Buffer::from(mask))
}
