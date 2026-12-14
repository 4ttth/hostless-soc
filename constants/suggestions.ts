/** Private plan suggestions (lib/plans/anonymous.ts). */
export const SUGGESTION_LIMITS = {
  minLength: 4,
  maxLength: 140,
  /** Per member, per group, in any 7 days. */
  perWeek: 2,
  /** Posted after a random wait so the time doesn't point at whoever was just online. */
  minDelayMinutes: 3,
  maxDelayMinutes: 30,
  /** An open idea nobody picks up disappears quietly after this. */
  expiryDays: 7,
} as const;
