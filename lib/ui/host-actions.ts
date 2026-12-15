import {
  BellRing,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  Flag,
  HandHeart,
  type LucideIcon,
  MessageCircle,
  MessageSquareHeart,
  Moon,
  NotebookPen,
  OctagonX,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Sparkles,
  UserCheck,
  Vote,
} from "lucide-react";

/** What the orb does when the host takes this action. */
export type HostMood = "planning" | "guarding" | "posting" | "welcoming" | "quiet";

export type ActionMeta = { label: string; icon: LucideIcon; mood: HostMood };

export const ACTIONS: Record<string, ActionMeta> = {
  post_message: { label: "Replied", icon: MessageCircle, mood: "posting" },
  introduce_members: { label: "Welcomed new members", icon: HandHeart, mood: "welcoming" },
  start_topic: { label: "Started a topic", icon: Sparkles, mood: "posting" },
  create_poll: { label: "Opened a poll", icon: Vote, mood: "planning" },
  start_planning: { label: "Started planning a meetup", icon: CalendarPlus, mood: "planning" },
  propose_event: { label: "Proposed a meetup", icon: CalendarPlus, mood: "planning" },
  set_aside_idea: { label: "Set aside an idea", icon: CalendarX, mood: "planning" },
  confirm_event: { label: "Confirmed a meetup", icon: CalendarCheck, mood: "planning" },
  cancel_event: { label: "Called off a meetup", icon: CalendarX, mood: "planning" },
  send_reminder: { label: "Sent a reminder", icon: BellRing, mood: "planning" },
  follow_up: { label: "Followed up", icon: MessageSquareHeart, mood: "posting" },
  flag_content: { label: "Flagged a message", icon: Flag, mood: "guarding" },
  remove_message: { label: "Removed a message", icon: ShieldX, mood: "guarding" },
  release_message: { label: "Released a held message", icon: ShieldCheck, mood: "guarding" },
  safety_nudge: { label: "Safety reminder", icon: ShieldAlert, mood: "guarding" },
  host_resting: { label: "Resting", icon: Moon, mood: "quiet" },
  update_memory: { label: "Updated its notes", icon: NotebookPen, mood: "quiet" },
  review_join_request: { label: "Reviewed a join request", icon: UserCheck, mood: "welcoming" },
};

export const BLOCKED: ActionMeta = { label: "Blocked by guardrails", icon: OctagonX, mood: "guarding" };

export function actionMeta(tool: string, status: string): ActionMeta {
  if (status !== "executed") return BLOCKED;
  return ACTIONS[tool] ?? { label: tool.replaceAll("_", " "), icon: Sparkles, mood: "quiet" };
}
