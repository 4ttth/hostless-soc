import "server-only";
import { after } from "next/server";

/**
 * Runs side work (push notifications) without slowing the response: after the response inside a
 * request, or right away where there's no request (the cron heartbeat, scripts). Never throws.
 */
export async function runLater(task: () => Promise<unknown>): Promise<void> {
  const safe = () => task().then(
    () => undefined,
    (err) => console.error("background task failed", err),
  );
  try {
    after(safe);
  } catch {
    await safe();
  }
}
