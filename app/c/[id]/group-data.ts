import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { UUID } from "@/lib/authz";
import { demoModeOn } from "@/lib/config";
import { roleIn } from "@/lib/groups/data";
import { loadCommunityPage } from "@/lib/data/member";
import { requireOnboardedUserId } from "@/lib/session";
import { assignHues } from "@/lib/ui/hue";
import type { ChatMember } from "./chat";

/**
 * Everything the group's layout and tabs share, loaded once per request (React cache): the
 * viewer, the community, its members with their firefly hues, and which roadmap tabs are on.
 * Non-members get a 404 (the data layer returns nothing for them).
 */
export const loadGroup = cache(async (id: string) => {
  if (!UUID.test(id)) notFound();
  const userId = await requireOnboardedUserId();
  const page = await loadCommunityPage(userId, id);
  if (!page) notFound();
  const [demo, role] = await Promise.all([demoModeOn(), roleIn(userId, id)]);

  const members: ChatMember[] = page.members
    .map((m) => ({ id: m.id, name: m.display_name, avatarUrl: m.avatar_url, bio: m.bio, isPersona: m.is_persona }))
    .sort((a, b) => Number(b.id === userId) - Number(a.id === userId) || a.name.localeCompare(b.name));
  const hues = assignHues(members.map((m) => m.id));

  return {
    userId,
    community: page.community,
    messages: page.messages,
    actions: page.actions,
    members,
    hues,
    demo,
    role,
    tabs: { home: false, weekAhead: false },
  };
});

export type GroupData = Awaited<ReturnType<typeof loadGroup>>;
