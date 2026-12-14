"use client";

import { createContext, useContext } from "react";

// Data a card can start with instead of fetching it on mount: server preloads, and the
// design harness (which renders the real cards with sample data).

export type PollData = { id: string; question: string; options: string[]; status: string; closes_at: string | null };
export type PollVote = { user_id: string; option_index: number };

export type EventData = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  starts_at: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_maps_url: string | null;
  venue_verified: boolean;
  venue_place_id: string | null;
  invite_image_path: string | null;
  capacity: number;
  risk_level: string;
  risk_reasons: string[];
};
export type EventRsvp = { user_id: string; status: string };

export type PhotoData = { src: string; blurred: number; width: number | null; height: number | null };

export type PreloadedCards = {
  polls?: Record<string, { poll: PollData; votes: PollVote[] }>;
  events?: Record<string, { event: EventData; rsvps: EventRsvp[] }>;
  photos?: Record<string, PhotoData>;
};

const Ctx = createContext<PreloadedCards>({});

export const CardPreloadProvider = Ctx.Provider;
export const usePreloadedCards = () => useContext(Ctx);
