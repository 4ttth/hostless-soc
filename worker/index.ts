import { exports } from "cloudflare:workers";
import handler from "vinext/server/fetch-handler";
import { runAllTicks } from "../lib/agent/tick";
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

  /** The AI host's heartbeat: every 2 minutes, give due communities a turn. */
  async scheduled(_controller: ScheduledController, _env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      runAllTicks((task) => ctx.waitUntil(task()), 80_000).then(
        (results) => console.log("heartbeat", JSON.stringify(results.map((r) => [r.communityId.slice(0, 8), r.outcome]))),
        (err) => console.error("heartbeat failed", err),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
