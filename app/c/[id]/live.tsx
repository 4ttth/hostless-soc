"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { LiveEvent } from "@/lib/live/room";

// One WebSocket per community page, to the community's live room (a Durable Object). The server
// verifies the session and membership before the socket opens; events are already filtered for
// this member (a held message only reaches its sender). On reconnect, subscribers get a
// "resync" so they can reload anything they missed while offline.

type Listener = (event: LiveEvent | { type: "resync" }) => void;

type Live = {
  connected: boolean;
  subscribe: (listener: Listener) => () => void;
  /** Tells the room this member is (or stopped) typing. Dropped while disconnected. */
  typing: (active: boolean) => void;
};

const Ctx = createContext<Live | null>(null);

export function LiveProvider({ communityId, children }: { communityId: string; children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const listeners = useRef(new Set<Listener>());
  const socketRef = useRef<WebSocket | null>(null);
  const [live] = useState<Live>(() => ({
    connected: false,
    subscribe(listener) {
      listeners.current.add(listener);
      return () => listeners.current.delete(listener);
    },
    typing(active) {
      const s = socketRef.current;
      if (s?.readyState === WebSocket.OPEN) s.send(active ? "typing" : "typing:stop");
    },
  }));

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let attempts = 0;
    let everConnected = false;
    let stopped = false;

    const emit = (event: LiveEvent | { type: "resync" }) => {
      for (const l of listeners.current) l(event);
    };

    const connect = () => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${proto}//${location.host}/api/live/${communityId}`);
      socketRef.current = socket;
      socket.onopen = () => {
        attempts = 0;
        setConnected(true);
        if (everConnected) emit({ type: "resync" });
        everConnected = true;
        ping = setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send("ping"), 25_000);
      };
      socket.onmessage = (msg) => {
        if (msg.data === "pong") return;
        try {
          emit(JSON.parse(msg.data as string) as LiveEvent);
        } catch {
          // Ignore anything that isn't a live event.
        }
      };
      socket.onclose = () => {
        setConnected(false);
        clearInterval(ping);
        if (stopped) return;
        // Back off up to ~20s; jitter avoids a thundering herd after a deploy.
        const delay = Math.min(20_000, 500 * 2 ** attempts++) + Math.random() * 500;
        retry = setTimeout(connect, delay);
      };
    };

    connect();
    // A tab coming back from the background reconnects right away instead of waiting.
    const onVisible = () => {
      if (document.visibilityState === "visible" && socket?.readyState === WebSocket.CLOSED) {
        clearTimeout(retry);
        connect();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
    };
  }, [communityId]);

  return <Ctx.Provider value={{ ...live, connected }}>{children}</Ctx.Provider>;
}

/** Sends this member's typing state to the room. */
export function useTypingSignal(): (active: boolean) => void {
  return useContext(Ctx)?.typing ?? noop;
}
const noop = () => {};

export function useLiveStatus(): boolean {
  return useContext(Ctx)?.connected ?? false;
}

/** Runs `handler` for every live event (and "resync" after a reconnect). */
export function useLiveEvents(handler: Listener) {
  const live = useContext(Ctx);
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  const subscribe = live?.subscribe;
  useEffect(() => {
    if (!subscribe) return;
    return subscribe((e) => ref.current(e));
  }, [subscribe]);
}
