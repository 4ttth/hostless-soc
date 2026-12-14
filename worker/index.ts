import { exports } from "cloudflare:workers";
import handler from "vinext/server/fetch-handler";
import "../lib/jobs/register";
import { runScheduled } from "../lib/jobs/run";
import { isMember, UUID } from "../lib/authz";
import { currentUser } from "../lib/session";

export { CommunityRoom } from "../lib/live/room";

const LIVE_PATH = /^\/api\/live\/([^/]+)$/;

/**
 * Opens a member's live socket: the session cookie and membership are checked here, then the
 * upgrade is handed to the community's room with the verified user id (never one from the client).
 */
async function openLiveSocket(request: Request, communityId: string): Promise<Response> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected WebSocket", { status: 426 });
  // Cross-site WebSocket hijacking: the browser always sends Origin on WebSocket handshakes.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== new URL(request.url).host) return new Response("Forbidden", { status: 403 });
  if (!UUID.test(communityId)) return new Response("Not found", { status: 404 });

  const user = await currentUser(request.headers);
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!(await isMember(user.id, communityId))) return new Response("Not found", { status: 404 });

  const headers = new Headers(request.headers);
  headers.set("x-hostless-user", user.id);
  const rooms = exports.CommunityRoom as unknown as DurableObjectNamespace;
  return rooms.getByName(communityId).fetch(new Request(request.url, { method: "GET", headers }));
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const live = LIVE_PATH.exec(new URL(request.url).pathname);
    if (live) return openLiveSocket(request, live[1]);
    return handler.fetch(request, env, ctx);
  },

  /**
   * Every minute: the jobs due on this minute (lib/jobs/schedule.ts): the host's heartbeat, the
   * email outbox, plan lifecycle, spend checks, weekly planning and wraps, media clean-up.
   */
  async scheduled(controller: ScheduledController, _env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      runScheduled(controller.scheduledTime, (task) => ctx.waitUntil(task())).then(
        (report) => console.log("cron", JSON.stringify(report)),
        (err) => console.error("cron failed", err),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
