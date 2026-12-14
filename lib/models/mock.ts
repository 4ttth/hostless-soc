import type {
  ChatOptions,
  ChatResult,
  ImageModel,
  ImageOptions,
  ImageResult,
  JsonOptions,
  SegmentationModel,
  SegmentResult,
  TextModel,
  WebJsonOptions,
} from "./types";

// Offline stand-ins so the app runs with MODELS_MODE=mock (no key, no cost).
// Features register canned structured outputs by schema name.

const fixtures = new Map<string, unknown>();

export function registerMockFixture(schemaName: string, data: unknown) {
  fixtures.set(schemaName, data);
}

const noUsage = { inputTokens: 0, outputTokens: 0 };

export const mockText: TextModel = {
  async chat(opts: ChatOptions): Promise<ChatResult> {
    const last = opts.messages.at(-1);
    const echo = last && "content" in last && last.content ? last.content.slice(0, 80) : "";
    return { content: `[mock reply] ${echo}`, toolCalls: [], usage: noUsage };
  },
  async json<T>(opts: JsonOptions): Promise<{ data: T; usage: typeof noUsage }> {
    if (!fixtures.has(opts.schemaName)) {
      throw new Error(`No mock fixture registered for schema "${opts.schemaName}"`);
    }
    return { data: fixtures.get(opts.schemaName) as T, usage: noUsage };
  },
  async webJson<T>(opts: WebJsonOptions) {
    if (!fixtures.has(opts.schemaName)) {
      throw new Error(`No mock fixture registered for schema "${opts.schemaName}"`);
    }
    return { data: fixtures.get(opts.schemaName) as T, sources: [], usage: noUsage };
  },
};

function hue(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export const mockImage: ImageModel = {
  async generate(opts: ImageOptions): Promise<ImageResult> {
    const [w, h] = (opts.size ?? "1536x640").split("x").map(Number);
    const c = hue(opts.prompt);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${c} 70% 55%)"/><stop offset="1" stop-color="hsl(${(c + 60) % 360} 70% 35%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
    return { bytes: new TextEncoder().encode(svg), mimeType: "image/svg+xml" };
  },
};

export const mockSam: SegmentationModel = {
  async segmentByText(): Promise<SegmentResult> {
    return { objects: [{ id: "0", box: { left: 100, top: 80, right: 220, bottom: 230 } }] };
  },
};
