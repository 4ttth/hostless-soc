// Imports every module that registers background jobs, email kinds or scheduled runners, so the
// Worker entry gets them all with one import. Each feature adds its line here.
import "@/lib/media-purge";
import "@/lib/notify/owner-alert";
import "@/lib/notify/meetup";
import { spendCheck } from "@/lib/ai/budget";
import { drainOutbox } from "@/lib/notify/outbox";
import { assignCodes } from "@/lib/checkin/data";
import { runWeeklyPlanner } from "@/lib/plans/data";
import { postDailyQuestions } from "@/lib/icebreakers/data";
import { registerScheduled } from "./run";

registerScheduled("outbox", () => drainOutbox(25));
registerScheduled("spend_check", () => spendCheck());
registerScheduled("checkin", () => assignCodes());
registerScheduled("weekly_planner", () => runWeeklyPlanner());
registerScheduled("icebreaker_post", () => postDailyQuestions());
