// Feature flags for the staged rollout of every roadmap feature (IMPLEMENTATION-PLAN H6, §10).
// Each is an app_config row "flag:<name>" with { enabled, percent }. Without a row, the default here applies.

export const FEATURE_FLAGS = {
  spending_guard: { label: "F4 · AI spending guard", default: true },
  report_block: { label: "F3 · Report, block & appeal", default: true },
  group_forming: { label: "F1 · Group still forming", default: true },
  reminders: { label: "F2 · Reminders outside the app", default: true },
  week_ahead: { label: "F5 · Week ahead", default: true },
  smart_decisions: { label: "F6 · Smart decisions", default: true },
  icebreakers: { label: "F7 · Daily icebreakers", default: true },
  host_rating: { label: "F8 · Ask & rate the host", default: true },
  checkin: { label: "F9 · Meetup check-in", default: true },
  living_orb: { label: "F10 · Living orb & weekly wrap", default: true },
  anonymous_suggest: { label: "Private plan suggestions", default: true },
} as const;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;
export const FEATURE_FLAG_NAMES = Object.keys(FEATURE_FLAGS) as FeatureFlag[];
export const isFeatureFlag = (name: string): name is FeatureFlag => Object.hasOwn(FEATURE_FLAGS, name);
