"use server";

import { z } from "zod";
import { clearRsvp, setRsvp } from "@/lib/data/rsvp";
import { getDb } from "@/lib/db";
import { eq } from "drizzle-orm";
import { events } from "@/db/schema";
import { isMember } from "@/lib/authz";
import { SuggestionError, submitSuggestion } from "@/lib/plans/anonymous";
import { PlanError, respond, saveTrip, TRIP_MODES, withdraw } from "@/lib/plans/data";
import { requireOnboardedUserId } from "@/lib/session";
import { track } from "@/lib/analytics/track";
import { runHostTick } from "@/lib/agent/tick";
import { after } from "next/server";

export type PlanResult = { ok?: true; error?: string; inCount?: number; status?: string };

async function guard(fn: () => Promise<PlanResult>): Promise<PlanResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof PlanError || err instanceof SuggestionError) return { error: err.message };
    console.error("plan action failed", err);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function respondToSuggestion(suggestionId: string, response: "in" | "out"): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(suggestionId).success || (response !== "in" && response !== "out")) return { error: "Bad request." };
  return guard(async () => {
    const { inCount, promotedIn } = await respond(userId, suggestionId, response);
    // The idea just reached quorum: plan it on the full lane right away (time, place, poll).
    if (promotedIn) after(() => runHostTick(promotedIn, (task) => after(task), { trigger: "plan" }).then(() => undefined));
    return { ok: true, inCount };
  });
}

/** Going / Can't go on a confirmed plan: event_rsvps is the one record of attendance. */
export async function respondToPlan(eventId: string, choice: "going" | "not_going"): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(eventId).success || (choice !== "going" && choice !== "not_going")) return { error: "Bad request." };
  return guard(async () => {
    const db = await getDb();
    const [e] = await db.select({ community_id: events.community_id, status: events.status }).from(events).where(eq(events.id, eventId));
    if (!e || !(await isMember(userId, e.community_id))) throw new PlanError("Not found.");
    if (e.status !== "scheduled") throw new PlanError("This meetup isn't open for RSVPs.");
    const status = await setRsvp(e.community_id, eventId, userId, choice);
    await track("plan_rsvp", { choice }, { userId, communityId: e.community_id });
    return { ok: true, status };
  });
}

const trip = z.object({ eventId: z.string().uuid(), mode: z.enum(TRIP_MODES), leaveAt: z.string().max(40), withUserId: z.string().uuid().nullable() });

export async function saveTripAction(input: unknown): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  const p = trip.safeParse(input);
  if (!p.success) return { error: "Check the trip details." };
  return guard(async () => {
    await saveTrip(userId, p.data.eventId, p.data.mode, p.data.leaveAt, p.data.withUserId);
    return { ok: true };
  });
}

/** A private plan suggestion: the group never learns who sent it. */
export async function suggestPlan(communityId: string, idea: string): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(communityId).success || typeof idea !== "string") return { error: "Bad request." };
  return guard(async () => {
    await submitSuggestion(userId, communityId, idea);
    return { ok: true };
  });
}

export async function undoSuggestionResponse(suggestionId: string): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(suggestionId).success) return { error: "Bad request." };
  return guard(async () => {
    await withdraw(userId, suggestionId);
    return { ok: true };
  });
}

export async function undoPlanResponse(eventId: string): Promise<PlanResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(eventId).success) return { error: "Bad request." };
  return guard(async () => {
    const db = await getDb();
    const [e] = await db.select({ community_id: events.community_id, status: events.status }).from(events).where(eq(events.id, eventId));
    if (!e || !(await isMember(userId, e.community_id))) throw new PlanError("Not found.");
    if (e.status !== "scheduled") throw new PlanError("This meetup isn't open for RSVPs.");
    await clearRsvp(e.community_id, eventId, userId);
    return { ok: true };
  });
}
