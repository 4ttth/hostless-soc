// Live end-to-end test of the event flow: proposal with real venues → votes → auto-confirm →
// invite image → RSVP capacity/waitlist → reminder → follow-up. Calls Muse Spark (web search)
// and Muse Image; venues are verified on OpenStreetMap. Run: npm run test:events  (local D1)
import { and, eq } from "drizzle-orm";
import { agent_actions, agent_runs, communities, event_rsvps, events, memberships, messages, nowIso, poll_votes, polls, profiles } from "../db/schema";
import { runHostTick } from "../lib/agent/tick";
import { rsvpEvent } from "../lib/data/member";
import { setRsvp } from "../lib/data/rsvp";
import { getDb } from "../lib/db";
import { placeUser } from "../lib/matching/place";
import { connectScriptPlatform } from "./lib/platform.mts";
import { cleanupHuman, expect, finish, newHuman } from "./lib/test-kit.mts";

const { dispose } = await connectScriptPlatform();
const db = await getDb();
const H = 3600_000;
const userId = await newHuman({
  display_name: "Ana",
  city: "Angeles",
  interests: ["coffee", "board games", "photography"],
  availability: ["weekend_afternoons", "weekday_evenings"],
  onboarded_at: nowIso(),
});

try {
  const { communityId } = await placeUser(userId, true);
  await db.update(memberships).set({ welcomed_at: nowIso() }).where(eq(memberships.user_id, userId));
  const personaRows = await db
    .select({ id: memberships.user_id })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(and(eq(memberships.community_id, communityId), eq(profiles.is_persona, true)));
  const personas = personaRows.map((p) => p.id);

  // A group that has been chatting for a while, with no event yet.
  const past = new Date(Date.now() - 15 * 60_000).toISOString();
  await db.update(communities).set({ created_at: past }).where(eq(communities.id, communityId));
  await db.update(messages).set({ created_at: past }).where(eq(messages.community_id, communityId));
  const chatter = [
    "Board game cafe hangout sana one weekend!",
    "Catan + kape sounds perfect",
    "Afternoons work better for me",
    "Same, weekend afternoon pls",
    "May alam ba kayong spacious na cafe sa Angeles?",
    "Yung may malaking table para sa group",
    "Game ako basta hapon",
    "Tara na this week!",
  ];
  for (const [i, body] of chatter.entries()) {
    await db.insert(messages).values({ community_id: communityId, sender_id: personas[i % personas.length], body, created_at: past });
  }

  // 1. Proposal with real venues
  let tick = await runHostTick(communityId);
  for (let i = 0; i < 2 && tick.tool !== "propose_event"; i++) tick = await runHostTick(communityId);
  const [proposed] = await db.select().from(events).where(eq(events.community_id, communityId));
  const [poll] = proposed ? await db.select().from(polls).where(eq(polls.event_id, proposed.id)) : [];
  const options = (proposed?.options ?? []) as {
    starts_at: string;
    venue: { name: string; verified: boolean; verifiedBy: string | null } | null;
  }[];
  expect(
    "host proposes a meetup with time + venue options",
    proposed?.status === "polling" && options.length >= 2 && options.every((o) => o.venue?.name),
    `${proposed?.title}\n      ${(poll?.options ?? []).join("\n      ")}`,
  );
  console.log(`      verification: ${options.map((o) => `${o.venue?.name}: ${o.venue?.verifiedBy ?? "unverified"}`).join(" · ")}`);
  expect("at least one venue is verified (OpenStreetMap or cited web source)", options.some((o) => o.venue?.verified));

  // 2. Agreement → auto-confirm (+ invite image, awaited here because no defer is passed)
  await db.insert(poll_votes).values(personas.slice(0, 4).map((user_id) => ({ poll_id: poll.id, user_id, option_index: 0 })));
  await runHostTick(communityId);
  const [confirmed] = await db.select().from(events).where(eq(events.id, proposed.id));
  const rsvps = await db.select().from(event_rsvps).where(eq(event_rsvps.event_id, proposed.id));
  expect(
    "4 matching votes auto-confirm the event at the winning time and venue",
    confirmed?.status === "scheduled" &&
      Date.parse(confirmed.starts_at!) === Date.parse(options[0].starts_at) &&
      confirmed.venue_name === options[0].venue?.name,
    `${confirmed?.venue_name} @ ${confirmed?.starts_at}`,
  );
  expect("voters for the winning option are RSVP'd as going", rsvps.filter((r) => r.status === "going").length === 4);
  expect("Muse Image invite art is attached (stored in R2)", !!confirmed?.invite_image_path, confirmed?.invite_image_path ?? "");
  const actions = await db
    .select({ reason: agent_actions.reason })
    .from(agent_actions)
    .where(and(eq(agent_actions.community_id, communityId), eq(agent_actions.tool, "confirm_event")));
  expect("confirmation is logged with its reason", actions.length === 1, actions[0]?.reason);

  // 3. Capacity + waitlist (the member path checks membership; capacity is atomic SQL)
  await db.update(events).set({ capacity: 5 }).where(eq(events.id, proposed.id));
  const mine = await rsvpEvent(userId, proposed.id, "going");
  expect("member RSVPs going and takes the 5th spot", mine === "going", String(mine));
  const extra = personas[4];
  const extraStatus = await setRsvp(communityId, proposed.id, extra, "going");
  expect("the 6th 'going' lands on the waitlist", extraStatus === "waitlist", extraStatus);
  await rsvpEvent(userId, proposed.id, "not_going");
  const [promoted] = await db
    .select({ status: event_rsvps.status })
    .from(event_rsvps)
    .where(and(eq(event_rsvps.event_id, proposed.id), eq(event_rsvps.user_id, extra)));
  expect("when a spot opens, the waitlist moves up", promoted?.status === "going");

  // 4. Reminder within 24h
  await db.update(events).set({ starts_at: new Date(Date.now() + 2 * H).toISOString(), ends_at: null }).where(eq(events.id, proposed.id));
  await runHostTick(communityId);
  const [reminded] = await db.select({ at: events.reminder_sent_at }).from(events).where(eq(events.id, proposed.id));
  expect("a reminder goes out within 24 hours of the start", !!reminded?.at);

  // 5. Follow-up after it ends
  await db
    .update(events)
    .set({ starts_at: new Date(Date.now() - 4 * H).toISOString(), ends_at: new Date(Date.now() - H).toISOString() })
    .where(eq(events.id, proposed.id));
  await runHostTick(communityId);
  const [done] = await db.select({ status: events.status, at: events.followup_sent_at }).from(events).where(eq(events.id, proposed.id));
  expect("after the meetup the host follows up and marks it done", done?.status === "done" && !!done.at);

  const runs = await db.select({ t: agent_runs.input_tokens }).from(agent_runs).where(eq(agent_runs.community_id, communityId));
  console.log(`\n      tokens across ${runs.length} runs: ${runs.reduce((s, r) => s + r.t, 0)}`);
} finally {
  await cleanupHuman(userId);
  await dispose();
}

finish("event flow");
