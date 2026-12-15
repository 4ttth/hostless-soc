import "server-only";
import { runLater } from "@/lib/defer";

/**
 * Someone just joined a group: take a host turn now, so the welcome arrives in seconds instead of at
 * the next heartbeat. After the response inside a request; right away from the cron or scripts.
 * If a host turn is already running, this one is skipped and the heartbeat welcomes them.
 */
export function welcomeSoon(communityId: string): Promise<void> {
  return runLater(async () => {
    // Imported here: the host turn pulls in most of the app, and the join paths are imported by it.
    const { runHostTick } = await import("./tick");
    await runHostTick(communityId, (task) => void runLater(task));
  });
}
