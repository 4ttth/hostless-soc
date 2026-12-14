import "server-only";
import { fastModelConfigured, fastText } from "./fast";
import { logged } from "./log";
import { imageModel, metaImage, metaSam, metaText, samModel, textModel } from "./meta";
import { mockImage, mockSam, mockText } from "./mock";
import type { ImageModel, SegmentationModel, TextModel } from "./types";

// The ONLY entry point for model calls. Swapping provider or model = change here or in env.

const mockMode = () => process.env.MODELS_MODE === "mock";

/**
 * Structured calls (by schema name) that run on the fast model instead of Muse Spark: high-volume
 * work where reasoning depth adds little. Everything else, the host agent's decisions, the safety
 * second review, community naming and venue search, stays on Muse Spark.
 * Override with FAST_MODEL_ROUTES (comma-separated schema names, or "none" for all-Muse).
 */
const DEFAULT_FAST_ROUTES = ["persona_turn", "safety_labels", "interest_tag"];

function fastRoutes(): Set<string> {
  const env = process.env.FAST_MODEL_ROUTES?.trim();
  if (!env) return new Set(DEFAULT_FAST_ROUTES);
  if (env === "none") return new Set();
  return new Set(env.split(",").map((s) => s.trim()).filter(Boolean));
}

let warnedNoKey = false;
function routesToFast(schemaName: string): boolean {
  if (!fastRoutes().has(schemaName)) return false;
  if (fastModelConfigured()) return true;
  if (!warnedNoKey) {
    console.warn("[models] fast model not configured: fast routes use Muse Spark");
    warnedNoKey = true;
  }
  return false;
}

const usage = (r: { usage?: { inputTokens: number; outputTokens: number } }) => r.usage;
const noUsage = () => undefined;

/** Muse Spark (host agent, safety review, naming, venues) + the fast model for the fast routes. */
export const text: TextModel = {
  chat: (opts) =>
    mockMode()
      ? logged({ provider: "mock", model: "mock", op: "chat", route: opts.route ?? "chat" }, () => mockText.chat(opts), usage)
      : logged({ provider: "meta", model: textModel(), op: "chat", route: opts.route ?? "chat" }, () => metaText.chat(opts), usage),
  json: (opts) => {
    if (mockMode()) return logged({ provider: "mock", model: "mock", op: "json", route: opts.schemaName }, () => mockText.json(opts), usage);
    if (routesToFast(opts.schemaName)) {
      const model = process.env.FAST_TEXT_MODEL ?? "fast";
      return logged({ provider: "fast", model, op: "json", route: opts.schemaName }, () => fastText.json(opts), usage);
    }
    return logged({ provider: "meta", model: textModel(), op: "json", route: opts.schemaName }, () => metaText.json(opts), usage);
  },
  webJson: (opts) =>
    mockMode()
      ? mockText.webJson(opts)
      : logged({ provider: "meta", model: textModel(), op: "web", route: opts.schemaName }, () => metaText.webJson(opts), usage),
};

/** Which provider a structured call would use right now (for logs and tests). */
export function providerFor(schemaName: string): "mock" | "fast-model" | "muse-spark" {
  return mockMode() ? "mock" : routesToFast(schemaName) ? "fast-model" : "muse-spark";
}

/** Muse Image: community banners and event invites. */
export const image: ImageModel = {
  generate: (opts) =>
    mockMode()
      ? mockImage.generate(opts)
      : logged({ provider: "meta", model: imageModel(), op: "image", route: opts.route ?? "image" }, () => metaImage.generate(opts), noUsage),
};

/** SAM 3.1: face segmentation for photo privacy. */
export const segmentation: SegmentationModel = {
  segmentByText: (img, phrase) =>
    mockMode()
      ? mockSam.segmentByText(img, phrase)
      : logged({ provider: "meta", model: samModel(), op: "segment", route: "photo_faces" }, () => metaSam.segmentByText(img, phrase), noUsage),
};

export { registerMockFixture } from "./mock";
export type * from "./types";
