import jpeg from "jpeg-js";
import type { Box } from "@/lib/models";

// Image work for photo privacy, in plain JavaScript so it runs the same in Workers, local dev and
// Node tests (no native modules, no WebAssembly). Pure: bytes in, bytes out. Tested in blur.test.ts.
// Uploads arrive as JPEG: the browser downscales and re-encodes every photo before sending it.

export const MAX_SIDE = 2048;
const MAX_INPUT_MP = 50;

export type FaceRegion = {
  box: Box;
  /** Row-major 0/1 raster covering `box` (from SAM 3.1), added to the always-on face ellipse. */
  mask?: { width: number; height: number; data: Uint8Array };
};

type Rgba = { width: number; height: number; data: Uint8Array };

export class UnsupportedImageError extends Error {}

function decode(bytes: Uint8Array): Rgba {
  try {
    const img = jpeg.decode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: MAX_INPUT_MP,
      maxMemoryUsageInMB: 1024,
    });
    return { width: img.width, height: img.height, data: img.data };
  } catch {
    throw new UnsupportedImageError("not a readable JPEG");
  }
}

function encode(img: Rgba, quality: number): Uint8Array {
  return new Uint8Array(jpeg.encode({ data: img.data, width: img.width, height: img.height }, quality).data);
}

/** Area-average downscale (or bilinear upscale) of an RGBA image. */
function resize(src: Rgba, width: number, height: number): Rgba {
  const out = new Uint8Array(width * height * 4);
  if (width <= src.width && height <= src.height) {
    const sx = src.width / width;
    const sy = src.height / height;
    for (let y = 0; y < height; y++) {
      const y0 = Math.floor(y * sy);
      const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
      for (let x = 0; x < width; x++) {
        const x0 = Math.floor(x * sx);
        const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
        let r = 0, g = 0, b = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) {
          let i = (yy * src.width + x0) * 4;
          for (let xx = x0; xx < x1; xx++, i += 4) {
            r += src.data[i];
            g += src.data[i + 1];
            b += src.data[i + 2];
            n++;
          }
        }
        const o = (y * width + x) * 4;
        out[o] = r / n;
        out[o + 1] = g / n;
        out[o + 2] = b / n;
        out[o + 3] = 255;
      }
    }
  } else {
    for (let y = 0; y < height; y++) {
      const fy = Math.max(0, Math.min(src.height - 1, ((y + 0.5) * src.height) / height - 0.5));
      const y0 = Math.floor(fy);
      const y1 = Math.min(src.height - 1, y0 + 1);
      const wy = fy - y0;
      for (let x = 0; x < width; x++) {
        const fx = Math.max(0, Math.min(src.width - 1, ((x + 0.5) * src.width) / width - 0.5));
        const x0 = Math.floor(fx);
        const x1 = Math.min(src.width - 1, x0 + 1);
        const wx = fx - x0;
        const o = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const a = src.data[(y0 * src.width + x0) * 4 + c] * (1 - wx) + src.data[(y0 * src.width + x1) * 4 + c] * wx;
          const b = src.data[(y1 * src.width + x0) * 4 + c] * (1 - wx) + src.data[(y1 * src.width + x1) * 4 + c] * wx;
          out[o + c] = a * (1 - wy) + b * wy;
        }
        out[o + 3] = 255;
      }
    }
  }
  return { width, height, data: out };
}

/** In-place separable box blur of a single-channel float image (two passes ≈ Gaussian). */
function boxBlur(values: Float32Array, width: number, height: number, radius: number, passes = 2) {
  if (radius < 1) return;
  const tmp = new Float32Array(values.length);
  const span = radius * 2 + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let acc = 0;
      for (let x = -radius; x <= radius; x++) acc += values[row + Math.min(width - 1, Math.max(0, x))];
      for (let x = 0; x < width; x++) {
        tmp[row + x] = acc / span;
        acc += values[row + Math.min(width - 1, x + radius + 1)] - values[row + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let y = -radius; y <= radius; y++) acc += tmp[Math.min(height - 1, Math.max(0, y)) * width + x];
      for (let y = 0; y < height; y++) {
        values[y * width + x] = acc / span;
        acc += tmp[Math.min(height - 1, y + radius + 1) * width + x] - tmp[Math.max(0, y - radius) * width + x];
      }
    }
  }
}

/**
 * Re-encode an upload: cap the size and drop ALL metadata (GPS location, device, timestamps).
 * Decoding to pixels and encoding fresh carries nothing over but the picture.
 */
export async function normalizePhoto(input: Uint8Array): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  let img = decode(input);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  if (scale < 1) img = resize(img, Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)));
  return { bytes: encode(img, 88), width: img.width, height: img.height };
}

/** Grow a box by `pad` of its size on every side (covers hair and edges), clamped to the image. */
export function padBox(box: Box, width: number, height: number, pad = 0.2): Box {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  return {
    left: Math.max(0, Math.floor(box.left - w * pad)),
    top: Math.max(0, Math.floor(box.top - h * pad)),
    right: Math.min(width, Math.ceil(box.right + w * pad)),
    bottom: Math.min(height, Math.ceil(box.bottom + h * pad)),
  };
}

/** Single-channel 0..255 mask of everything to blur, feathered at the edges. */
export async function buildBlurMask(width: number, height: number, faces: FaceRegion[]): Promise<Uint8Array> {
  const alpha = new Float32Array(width * height);
  for (const face of faces) {
    const b = padBox(face.box, width, height);
    const bw = b.right - b.left;
    const bh = b.bottom - b.top;
    if (bw <= 0 || bh <= 0) continue;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        // Always a full ellipse over the padded face box: SAM masks can have holes (e.g. it may
        // treat glasses as a separate object), and a hole over the eyes would leak identity.
        const nx = (x + 0.5) / bw - 0.5;
        const ny = (y + 0.5) / bh - 0.5;
        let on = nx * nx + ny * ny <= 0.25;
        if (!on && face.mask && face.mask.width > 0 && face.mask.height > 0) {
          // Plus the SAM mask scaled into the padded box, for anything outside the ellipse (hair, jaw).
          const mx = Math.min(face.mask.width - 1, Math.floor((x / bw) * face.mask.width));
          const my = Math.min(face.mask.height - 1, Math.floor((y / bh) * face.mask.height));
          on = face.mask.data[my * face.mask.width + mx] === 1;
        }
        if (on) alpha[(b.top + y) * width + (b.left + x)] = 255;
      }
    }
  }
  boxBlur(alpha, width, height, Math.max(2, Math.round(Math.min(width, height) * 0.006)));
  return Uint8Array.from(alpha, (v) => Math.round(v));
}

/**
 * Blur the given faces irreversibly: the face area is replaced by a heavily downsampled and
 * smoothed copy (no detail survives to "unblur"), blended in through the feathered mask.
 */
export async function blurFaces(image: Uint8Array, faces: FaceRegion[]): Promise<Uint8Array> {
  const img = decode(image);
  if (faces.length === 0) return encode(img, 85);
  const { width, height } = img;

  // 1/40 scale keeps only colour blobs; smoothing the tiny image and upscaling removes the blocks.
  const tiny = resize(img, Math.max(1, Math.round(width / 40)), Math.max(1, Math.round(height / 40)));
  for (let c = 0; c < 3; c++) {
    const ch = new Float32Array(tiny.width * tiny.height);
    for (let i = 0; i < ch.length; i++) ch[i] = tiny.data[i * 4 + c];
    boxBlur(ch, tiny.width, tiny.height, 1);
    for (let i = 0; i < ch.length; i++) tiny.data[i * 4 + c] = ch[i];
  }
  const obscured = resize(tiny, width, height);

  const mask = await buildBlurMask(width, height, faces);
  const out = img.data;
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i];
    if (a === 0) continue;
    const t = a / 255;
    const o = i * 4;
    out[o] = out[o] * (1 - t) + obscured.data[o] * t;
    out[o + 1] = out[o + 1] * (1 - t) + obscured.data[o + 1] * t;
    out[o + 2] = out[o + 2] * (1 - t) + obscured.data[o + 2] * t;
  }
  return encode(img, 85);
}
