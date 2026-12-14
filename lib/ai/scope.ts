import { AsyncLocalStorage } from "node:async_hooks";
import type { AiBucket } from "@/db/schema";

// Which community and budget bucket a model call belongs to. Entry points (host tick, safety pass,
// persona turns) wrap their work in withAiScope; the model wrapper reads it to count and gate spend.

export type AiScope = { communityId: string | null; bucket: AiBucket };

const storage = new AsyncLocalStorage<AiScope>();

export function withAiScope<T>(scope: AiScope, fn: () => Promise<T>): Promise<T> {
  return storage.run(scope, fn);
}

export function currentAiScope(): AiScope {
  return storage.getStore() ?? { communityId: null, bucket: "other" };
}
