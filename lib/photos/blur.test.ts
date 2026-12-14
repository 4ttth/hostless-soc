import jpeg from "jpeg-js";
import { describe, expect, it } from "vitest";
import { blurFaces, buildBlurMask, normalizePhoto, padBox, UnsupportedImageError } from "./blur";

const W = 240;
const H = 160;

/** High-detail synthetic image: a random-noise pattern (detail is what blurring destroys). */
function noiseImage(width = W, height = H): Uint8Array {
  const px = new Uint8Array(width * height * 4);
  let seed = 7;
  for (let i = 0; i < px.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    px[i] = i % 4 === 3 ? 255 : seed & 0xff;
  }
  return new Uint8Array(jpeg.encode({ data: px, width, height }, 95).data);
}

function raw(img: Uint8Array) {
  return jpeg.decode(img, { useTArray: true, formatAsRGBA: true }).data;
}

/** Mean absolute difference between neighboring pixels in a region (a proxy for detail). */
function detail(px: Uint8Array, x0: number, y0: number, x1: number, y1: number) {
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1 - 1; x++) {
      const i = (y * W + x) * 4;
      sum += Math.abs(px[i] - px[i + 4]);
      n++;
    }
  }
  return sum / n;
}

/** A JPEG with an EXIF APP1 segment (GPS-like payload) spliced in after SOI. */
function withExif(img: Uint8Array): Uint8Array {
  const payload = new TextEncoder().encode("Exif\0\0GPSLatitude 14/1 59/1 secret-location");
  const len = payload.length + 2;
  const app1 = new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...payload]);
  return new Uint8Array([...img.slice(0, 2), ...app1, ...img.slice(2)]);
}

const hasBytes = (hay: Uint8Array, needle: string) => Buffer.from(hay).includes(Buffer.from(needle));

describe("padBox", () => {
  it("grows the box and clamps to the image", () => {
    expect(padBox({ left: 0, top: 10, right: 50, bottom: 60 }, 100, 100, 0.2)).toEqual({ left: 0, top: 0, right: 60, bottom: 70 });
  });
});

describe("buildBlurMask", () => {
  it("covers the face and leaves far-away pixels untouched", async () => {
    const mask = await buildBlurMask(W, H, [{ box: { left: 100, top: 50, right: 140, bottom: 100 } }]);
    expect(mask[75 * W + 120]).toBeGreaterThan(200); // face center
    expect(mask[5 * W + 5]).toBe(0); // far corner
  });

  it("adds the SAM mask outside the face ellipse, and never leaves holes inside it", async () => {
    // Mask: only the left half "on", with a hole in the middle (like glasses SAM left out).
    const data = new Uint8Array(10 * 10).map((_, i) => (i % 10 < 5 && i !== 44 && i !== 45 ? 1 : 0));
    const box = { left: 60, top: 20, right: 160, bottom: 120 };
    const mask = await buildBlurMask(W, H, [{ box, mask: { width: 10, height: 10, data } }]);
    // Padded box is 40..180 x 0..140; its top-left corner is outside the ellipse but inside the mask.
    expect(mask[8 * W + 48]).toBeGreaterThan(200);
    // The top-right corner is outside both.
    expect(mask[8 * W + 172]).toBeLessThan(40);
    // The hole at the center is still covered by the ellipse.
    expect(mask[70 * W + 110]).toBeGreaterThan(200);
  });
});

describe("blurFaces", () => {
  it("destroys detail inside the face and keeps the rest of the photo", async () => {
    const img = noiseImage();
    const out = raw(await blurFaces(img, [{ box: { left: 100, top: 50, right: 140, bottom: 100 } }]));
    const before = raw(img);
    expect(detail(out, 108, 60, 132, 90)).toBeLessThan(detail(before, 108, 60, 132, 90) * 0.2);
    // Far from the face, the image is essentially unchanged (only lossy re-encoding).
    expect(Math.abs(detail(out, 5, 5, 60, 40) - detail(before, 5, 5, 60, 40))).toBeLessThan(25);
  });

  it("returns the photo unchanged in content when nobody needs blurring", async () => {
    const img = noiseImage();
    const out = raw(await blurFaces(img, []));
    const before = raw(img);
    expect(Math.abs(detail(out, 100, 50, 140, 100) - detail(before, 100, 50, 140, 100))).toBeLessThan(25);
  });
});

describe("normalizePhoto", () => {
  it("strips metadata such as GPS and caps the size", async () => {
    const input = withExif(noiseImage(3000, 1000));
    expect(hasBytes(input, "secret-location")).toBe(true);

    const { bytes, width, height } = await normalizePhoto(input);
    expect(hasBytes(bytes, "secret-location")).toBe(false);
    expect(hasBytes(bytes, "Exif")).toBe(false);
    expect(Math.max(width, height)).toBeLessThanOrEqual(2048);
    expect(width / height).toBeCloseTo(3, 1);
  });

  it("rejects files that aren't JPEG images", async () => {
    await expect(normalizePhoto(new TextEncoder().encode("not an image"))).rejects.toBeInstanceOf(UnsupportedImageError);
  });
});
