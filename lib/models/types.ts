// Provider-neutral shapes for every model call in Hostless.
// The rest of the app imports from "@/lib/models" and never from a provider SDK.

export type ChatRole = "system" | "user" | "assistant" | "tool";

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      toolCalls?: ToolCall[];
      /** The provider's own reply blocks (ChatResult.raw), replayed as-is to the same provider. */
      raw?: unknown;
    }
  | { role: "tool"; toolCallId: string; content: string };

export type ToolDefinition = {
  name: string;
  description: string;
  /** JSON Schema for the arguments. Arguments are re-validated with zod before any tool runs. */
  parameters: Record<string, unknown>;
};

export type ToolCall = {
  id: string;
  name: string;
  /** Raw JSON string from the model. Untrusted until validated. */
  arguments: string;
};

export type Usage = { inputTokens: number; outputTokens: number };

export type ChatResult = {
  content: string | null;
  toolCalls: ToolCall[];
  usage: Usage;
  /**
   * The provider's reply blocks, for a follow-up turn (e.g. after a rejected tool call). The fast
   * model needs its thinking blocks passed back unchanged; other providers ignore this.
   */
  raw?: unknown;
};

/** Muse Spark always reasons; lower effort is faster and cheaper. */
export type ReasoningEffort = "minimal" | "low" | "medium" | "high" | "xhigh";

export type ChatOptions = {
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  /** Only one tool call per turn. The host agent takes ONE action per tick. */
  singleToolCall?: boolean;
  /** Output cap, including reasoning tokens. */
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  /** What the call is for, in the admin statistics (e.g. "host_turn"). */
  route?: string;
};

export type JsonOptions = {
  messages: ChatMessage[];
  schemaName: string;
  /** JSON Schema the response must match. */
  schema: Record<string, unknown>;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  /** Meta model id for this one call (e.g. "muse-spark-1.3"); defaults to META_TEXT_MODEL. */
  model?: string;
};

export type WebJsonOptions = {
  /** Task description. Search results are untrusted web content; the schema constrains output. */
  prompt: string;
  schemaName: string;
  schema: Record<string, unknown>;
  location?: { country: string; city?: string };
  reasoningEffort?: ReasoningEffort;
};

export type ImageOptions = {
  prompt: string;
  /** "WxH". Sets aspect ratio, not exact pixels. */
  size?: string;
  /** Output encoding. WebP (default) for art; JPEG for photos that go through the privacy pipeline. */
  format?: "webp" | "jpeg";
  /** What the image is for, in the admin statistics (e.g. "banner"). */
  route?: string;
};

export type ImageResult = {
  bytes: Uint8Array;
  mimeType: string;
};

export type Box = { left: number; top: number; right: number; bottom: number };

/** Half-open source-pixel box: `right` and `bottom` are exclusive. */
export type SegmentedObject = {
  id: string;
  box: Box;
  confidence?: number;
  /** Row-major 0/1 raster, `height` rows × `width` columns, covering `box`. */
  mask?: { width: number; height: number; data: Uint8Array };
  /** The compact encoded mask as returned by the API, for storage (decode with decodeMaskToRaster). */
  encodedMask?: EncodedMask;
};

export type EncodedMask = { encoding: "lossless" | "one_bit"; payload: string; width: number; height: number };

export type SegmentResult = { objects: SegmentedObject[] };

export interface TextModel {
  chat(opts: ChatOptions): Promise<ChatResult>;
  json<T>(opts: JsonOptions): Promise<{ data: T; usage: Usage }>;
  /** Grounded in live web search (Muse Spark web_search), returning structured JSON. */
  webJson<T>(opts: WebJsonOptions): Promise<{ data: T; sources: string[]; usage: Usage }>;
}

export interface ImageModel {
  generate(opts: ImageOptions): Promise<ImageResult>;
}

export interface SegmentationModel {
  /** Segment every instance of a short noun phrase, e.g. "human face". */
  segmentByText(image: ImageInput, phrase: string): Promise<SegmentResult>;
}

export type ImageInput = { url: string } | { bytes: Uint8Array; mimeType: string };
