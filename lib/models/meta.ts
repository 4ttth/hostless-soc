import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import { decodeMaskToRaster, parseImageStream, recordsOfKind } from "@meta-sam/parser";
import type {
  ChatMessage,
  ChatOptions,
  ChatResult,
  ImageInput,
  ImageModel,
  ImageOptions,
  ImageResult,
  JsonOptions,
  SegmentationModel,
  SegmentResult,
  SegmentedObject,
  TextModel,
  ToolDefinition,
  Usage,
  WebJsonOptions,
} from "./types";

// Meta Model API is OpenAI-compatible: https://dev.meta.ai/docs/models

let client: OpenAI | null = null;

function meta(): OpenAI {
  if (!client) {
    const apiKey = process.env.MODEL_API_KEY;
    if (!apiKey) throw new Error("MODEL_API_KEY is not set");
    client = new OpenAI({
      apiKey,
      baseURL: process.env.META_API_BASE_URL ?? "https://api.meta.ai/v1",
      maxRetries: 2,
      timeout: 90_000,
    });
  }
  return client;
}

export const textModel = () => process.env.META_TEXT_MODEL ?? "muse-spark-1.3";
export const imageModel = () => process.env.META_IMAGE_MODEL ?? "muse-image-1.0";
export const samModel = () => process.env.META_SAM_MODEL ?? "sam-3.1";

function toOpenAIMessages(messages: ChatMessage[]): ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (m.role === "tool") {
      return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
    }
    if (m.role === "assistant") {
      return {
        role: "assistant",
        content: m.content,
        tool_calls: m.toolCalls?.map((tc) => ({
          id: tc.id,
          type: "function" as const,
          function: { name: tc.name, arguments: tc.arguments },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });
}

function toOpenAITools(tools: ToolDefinition[]): ChatCompletionTool[] {
  return tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

function usageOf(u: OpenAI.CompletionUsage | undefined): Usage {
  return { inputTokens: u?.prompt_tokens ?? 0, outputTokens: u?.completion_tokens ?? 0 };
}

export const metaText: TextModel = {
  async chat(opts: ChatOptions): Promise<ChatResult> {
    const res = await meta().chat.completions.create({
      model: textModel(),
      messages: toOpenAIMessages(opts.messages),
      tools: opts.tools?.length ? toOpenAITools(opts.tools) : undefined,
      parallel_tool_calls: opts.tools?.length ? !opts.singleToolCall : undefined,
      max_completion_tokens: opts.maxTokens ?? 4000,
      reasoning_effort: opts.reasoningEffort,
    });
    const msg = res.choices[0]?.message;
    const toolCalls = (msg?.tool_calls ?? [])
      .filter((tc) => tc.type === "function")
      .map((tc) => ({ id: tc.id, name: tc.function.name, arguments: tc.function.arguments }));
    return { content: msg?.content ?? null, toolCalls, usage: usageOf(res.usage) };
  },

  async json<T>(opts: JsonOptions): Promise<{ data: T; usage: Usage }> {
    const res = await meta().chat.completions.create({
      model: opts.model ?? textModel(),
      messages: toOpenAIMessages(opts.messages),
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.schemaName, schema: opts.schema, strict: true },
      },
      max_completion_tokens: opts.maxTokens ?? 4000,
      reasoning_effort: opts.reasoningEffort,
    });
    const content = res.choices[0]?.message?.content;
    if (!content) throw new Error(`Empty structured response for ${opts.schemaName}`);
    return { data: JSON.parse(content) as T, usage: usageOf(res.usage) };
  },

  async webJson<T>(opts: WebJsonOptions): Promise<{ data: T; sources: string[]; usage: Usage }> {
    type Block = { type: string; text?: string; annotations?: { type: string; url?: string }[] };
    type Item = { type: string; content?: Block[] };
    const res = (await meta().responses.create({
      model: textModel(),
      input: opts.prompt,
      tools: [
        {
          type: "web_search",
          ...(opts.location && { user_location: { type: "approximate", ...opts.location } }),
        } as never,
      ],
      text: { format: { type: "json_schema", name: opts.schemaName, schema: opts.schema, strict: true } },
      reasoning: { effort: opts.reasoningEffort ?? "low" },
    })) as unknown as { output: Item[]; usage?: { input_tokens?: number; output_tokens?: number } };

    // The model posts progress notes as it searches; the answer is the LAST message.
    const final = res.output.filter((o) => o.type === "message").at(-1);
    const block = final?.content?.find((c) => c.type === "output_text");
    if (!block?.text) throw new Error(`Empty web search response for ${opts.schemaName}`);
    const sources = res.output
      .flatMap((o) => o.content ?? [])
      .flatMap((c) => c.annotations ?? [])
      .map((a) => a.url)
      .filter((u): u is string => !!u);
    return {
      data: JSON.parse(block.text) as T,
      sources: [...new Set(sources)],
      usage: { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 },
    };
  },
};

export const metaImage: ImageModel = {
  async generate(opts: ImageOptions): Promise<ImageResult> {
    const res = await meta().images.generate({
      model: imageModel(),
      prompt: opts.prompt,
      n: 1,
      size: opts.size,
      response_format: "b64_json",
      output_format: opts.format ?? "webp",
    });
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new Error("Muse Image returned no image");
    return { bytes: Buffer.from(b64, "base64"), mimeType: opts.format === "jpeg" ? "image/jpeg" : "image/webp" };
  },
};

function imageUrlOf(image: ImageInput): string {
  if ("url" in image) return image.url;
  return `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`;
}

export const metaSam: SegmentationModel = {
  async segmentByText(image: ImageInput, phrase: string): Promise<SegmentResult> {
    const stream = await meta().responses.create({
      model: samModel(),
      input: [
        {
          type: "message",
          role: "user",
          content: [
            { type: "input_text", text: phrase },
            { type: "input_image", image_url: imageUrlOf(image), detail: "auto" },
          ],
        },
      ],
      stream: true,
      metadata: { include_confidence: "true", mask_encoding: "one_bit" },
    });

    const parsed = parseImageStream(stream);
    // Drain progressive snapshots; only the final result matters here.
    for await (const snapshot of parsed) void snapshot;
    const result = await parsed.finalResult;
    if (result.outcome.status !== "completed") {
      throw new Error(`SAM segmentation ended early: ${JSON.stringify(result.outcome)}`);
    }

    const objects = new Map<string, SegmentedObject>();
    for (const box of recordsOfKind(result.records, "box")) {
      objects.set(box.objectId, {
        id: box.objectId,
        box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        confidence: box.confidence,
      });
    }
    for (const rec of recordsOfKind(result.records, "mask")) {
      const obj = objects.get(rec.objectId) ?? {
        id: rec.objectId,
        box: { ...rec.bounds },
        confidence: rec.confidence,
      };
      obj.box = { ...rec.bounds };
      obj.mask = {
        width: rec.mask.width,
        height: rec.mask.height,
        data: decodeMaskToRaster(rec.mask),
      };
      obj.encodedMask = {
        encoding: rec.mask.encoding,
        payload: rec.mask.payload,
        width: rec.mask.width,
        height: rec.mask.height,
      };
      objects.set(rec.objectId, obj);
    }
    return { objects: [...objects.values()] };
  },
};
