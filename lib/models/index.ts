import "server-only";
import { AiPausedError } from "@/lib/ai/budget";
import { fastModelConfigured, fastText } from "./fast";
import { logged } from "./log";
import { imageModel, metaImage, metaSam, metaText, samModel, textModel } from "./meta";
import { mockImage, mockSam, mockText } from "./mock";
import type { ImageModel, JsonOptions, SegmentationModel, TextModel } from "./types";

// The ONLY entry point for model calls. Swapping provider or model = change here or in env.

const mockMode = () => process.env.MODELS_MODE === "mock";

/**
 * Calls that run on the fast model instead of Muse Spark, by structured schema name or chat route:
 * high-volume or latency-sensitive work where reasoning depth adds little. That covers the host's
 * quick chat turns ("host_reply": answering @Host, welcomes, topics, reminders) and the safety second
 * review. The host's planning and safety decisions ("host_turn"), community naming and venue search
 * stay on Muse Spark. A fast call that fails or is declined is retried once on Muse Spark.
 * Override with FAST_MODEL_ROUTES (comma-separated names, or "none" for all-Muse).
 */
const DEFAULT_FAST_ROUTES = ["persona_turn", "safety_labels", "safety_second_review", "interest_tag", "host_reply"];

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

/**
 * Tries the fast model, then Muse Spark if it fails or declines, so a fast-model outage slows a
 * reply down instead of dropping it. Spending-guard stops are not retried: Muse would stop too.
 */
async function fastThenMuse<T>(route: string, fast: () => Promise<T>, muse: () => Promise<T>): Promise<T> {
  try {
    return await fast();
  } catch (err) {
    if (err instanceof AiPausedError) throw err;
    console.warn(`[models] fast model failed on ${route}, retrying on Muse Spark:`, err instanceof Error ? err.message : err);
    return muse();
  }
}

export const fastModelName = () => process.env.FAST_TEXT_MODEL ?? "fast";

/** Muse Spark (host planning and safety decisions, naming, venues) + the fast model for the fast routes. */
export const text: TextModel = {
  chat: (opts) => {
    const route = opts.route ?? "chat";
    if (mockMode()) return logged({ provider: "mock", model: "mock", op: "chat", route }, () => mockText.chat(opts), usage);
    const muse = () => logged({ provider: "meta", model: textModel(), op: "chat", route }, () => metaText.chat(opts), usage);
    if (!routesToFast(route)) return muse();
    return fastThenMuse(route, () => logged({ provider: "fast", model: fastModelName(), op: "chat", route }, () => fastText.chat(opts), usage), muse);
  },
  json: <T>(opts: JsonOptions) => {
    const route = opts.schemaName;
    if (mockMode()) return logged({ provider: "mock", model: "mock", op: "json", route }, () => mockText.json<T>(opts), usage);
    const muse = () => logged({ provider: "meta", model: textModel(), op: "json", route }, () => metaText.json<T>(opts), usage);
    if (!routesToFast(route)) return muse();
    return fastThenMuse(route, () => logged({ provider: "fast", model: fastModelName(), op: "json", route }, () => fastText.json<T>(opts), usage), muse);
  },
  webJson: (opts) =>
    mockMode()
      ? mockText.webJson(opts)
      : logged({ provider: "meta", model: textModel(), op: "web", route: opts.schemaName }, () => metaText.webJson(opts), usage),
};

export type ReviewEngine = "haiku" | "ember" | "spark";

export const emberModel = () => process.env.META_EMBER_MODEL ?? "muse-ember-1.1";
export const sparkModel = () => process.env.META_SPARK_MODEL ?? "muse-spark-1.3";

/**
 * One structured call on a named model, for the report review chain where each reviewer must be a
 * different model. "haiku" is the fast model (FAST_TEXT_MODEL); without its key it falls back to Ember.
 * No silent retry onto another model: the caller decides what a failed reviewer means.
 */
export function reviewJson<T>(engine: ReviewEngine, opts: JsonOptions): Promise<{ data: T; usage: { inputTokens: number; outputTokens: number } }> {
  const route = opts.schemaName;
  if (mockMode()) return logged({ provider: "mock", model: "mock", op: "json", route }, () => mockText.json<T>(opts), usage);
  if (engine === "haiku" && fastModelConfigured()) {
    return logged({ provider: "fast", model: fastModelName(), op: "json", route }, () => fastText.json<T>(opts), usage);
  }
  const model = engine === "spark" ? sparkModel() : emberModel();
  return logged({ provider: "meta", model, op: "json", route }, () => metaText.json<T>({ ...opts, model }), usage);
}

/** Which provider a structured call or chat route would try first right now (for logs and tests). */
export function providerFor(route: string): "mock" | "fast-model" | "muse-spark" {
  return mockMode() ? "mock" : routesToFast(route) ? "fast-model" : "muse-spark";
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
