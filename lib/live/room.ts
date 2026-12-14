import { DurableObject } from "cloudflare:workers";

// One live room per community. Members hold a WebSocket here (hibernating between messages);
// server code publishes changes with publish(). The room never reads the database: it only
// fans out events the server already authorized, to the audience the server chose.

export type LiveEvent =
  | { type: "message"; message: Record<string, unknown> }
  | { type: "poll"; pollId: string }
  | { type: "event"; eventId: string }
  | { type: "action"; action: Record<string, unknown> }
  /** Someone is typing (a member, "host" while the AI host thinks, or a simulated member). Never stored. */
  | { type: "typing"; userId: string; active: boolean }
  /** Server state the page renders changed (host resting, plan updated, ...): re-render the route. */
  | { type: "refresh"; scope: string }
  /** F10: someone tapped the orb. Never stored. */
  | { type: "wave"; userId: string };

const TYPING_EVERY_MS = 1500;

/** "all" = every connected member; otherwise only that user's sockets (e.g. their held message). */
export type Audience = "all" | { userId: string };

export class CommunityRoom extends DurableObject {
  /** Per-member typing throttle (in memory; a reset after hibernation only allows one extra event). */
  private lastTyping = new Map<string, number>();

  /** Called by the Worker after it verified the session and membership. */
  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get("x-hostless-user");
    if (!userId || request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    // Tag each socket with its member so targeted events reach only them.
    this.ctx.acceptWebSocket(pair[1], [`user:${userId}`]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** `exclude`: members who must not get this event (they blocked its sender, F3). */
  async publish(event: LiveEvent, audience: Audience = "all", exclude: string[] = []): Promise<number> {
    const all = audience === "all" ? this.ctx.getWebSockets() : this.ctx.getWebSockets(`user:${audience.userId}`);
    const skip = new Set(exclude.map((id) => `user:${id}`));
    const sockets = skip.size ? all.filter((ws) => !this.ctx.getTags(ws).some((t) => skip.has(t))) : all;
    const data = JSON.stringify(event);
    let sent = 0;
    for (const ws of sockets) {
      try {
        ws.send(data);
        sent++;
      } catch {
        // A closing socket: the runtime cleans it up.
      }
    }
    return sent;
  }

  /** Members connected right now (to skip push notifications for people already looking). */
  async onlineUsers(): Promise<string[]> {
    const ids = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      for (const tag of this.ctx.getTags(ws)) if (tag.startsWith("user:")) ids.add(tag.slice(5));
    }
    return [...ids];
  }

  /**
   * Clients send "ping" (keep-alive) and "typing" / "typing:stop". Typing is relayed to everyone else with
   * the sender's verified id from the socket's tag, never an id from the message.
   */
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (message === "ping") {
      ws.send("pong");
      return;
    }
    if (message !== "typing" && message !== "typing:stop") return;
    const userId = this.ctx.getTags(ws).find((t) => t.startsWith("user:"))?.slice(5);
    if (!userId) return;
    const active = message === "typing";
    const now = Date.now();
    if (active && now - (this.lastTyping.get(userId) ?? 0) < TYPING_EVERY_MS) return;
    this.lastTyping.set(userId, active ? now : 0);
    const data = JSON.stringify({ type: "typing", userId, active } satisfies LiveEvent);
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws || this.ctx.getTags(other).includes(`user:${userId}`)) continue;
      try {
        other.send(data);
      } catch {
        // Closing socket.
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    // 1005/1006 mean "no code" / "dropped": they can't be sent back, so answer with a normal close.
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "closing");
    } catch {
      // Already closed.
    }
  }
}
