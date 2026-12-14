"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UUID } from "@/lib/authz";
import {
  cancelJoinRequest,
  createGroup,
  GroupError,
  inviteByEmail,
  leaveGroup,
  requestJoin,
  respondToInvite,
  updateGroup,
} from "@/lib/groups/data";
import { reviewJoinRequest } from "@/lib/groups/review";
import { customTagsApproved } from "@/lib/interests/normalize";
import { requireUser, requireUserId } from "@/lib/session";
import { CITIES, TAG_PATTERN } from "@/lib/taxonomy";

// Groups API for the browser. The viewer always comes from the session; inputs are validated here
// and the rules live in lib/groups/data.ts.

/** `redirectTo`: where to go next. The client navigates, so the host can finish its line first. */
export type GroupFormState = { error?: string; ok?: string; redirectTo?: string } | undefined;

const name = z.string().trim().min(3, "Give the group a name (at least 3 characters)").max(60);
const description = z.string().trim().max(200, "Keep the description under 200 characters").optional().default("");
const visibility = z.enum(["public", "private"]);

const newGroup = z.object({
  name,
  description,
  city: z.enum(CITIES, "Pick a city"),
  interests: z
    .array(z.string().regex(TAG_PATTERN))
    .min(1, "Pick at least one interest")
    .max(5, "Pick up to 5 interests")
    .transform((t) => [...new Set(t)]),
  visibility,
});

const fail = (err: unknown): { error: string } => {
  if (err instanceof GroupError) return { error: err.message };
  console.error("group action failed", err);
  return { error: "Something went wrong. Try again in a moment." };
};

export async function createGroupAction(_prev: GroupFormState, form: FormData): Promise<GroupFormState> {
  const user = await requireUser();
  const parsed = newGroup.safeParse({
    name: form.get("name"),
    description: form.get("description") ?? "",
    city: form.get("city"),
    interests: form.getAll("interests"),
    visibility: form.get("visibility"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!(await customTagsApproved(parsed.data.interests))) return { error: "Pick interests from the list." };

  let id: string;
  try {
    id = (await createGroup(user.id, parsed.data)).id;
  } catch (err) {
    return fail(err);
  }
  return { redirectTo: `/c/${id}` };
}

export async function updateGroupAction(communityId: string, _prev: GroupFormState, form: FormData): Promise<GroupFormState> {
  const userId = await requireUserId();
  if (!UUID.test(communityId)) return { error: "Unknown group." };
  const parsed = z.object({ name, description, visibility }).safeParse({
    name: form.get("name"),
    description: form.get("description") ?? "",
    visibility: form.get("visibility"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    await updateGroup(userId, communityId, parsed.data);
  } catch (err) {
    return fail(err);
  }
  revalidatePath(`/c/${communityId}`);
  return { ok: "Saved." };
}

/** Join a public group now, or ask a private group's host. */
export async function joinGroupAction(
  communityId: string,
  note: string,
): Promise<{ status?: "joined" | "pending"; error?: string }> {
  const userId = await requireUserId();
  if (!UUID.test(communityId) || typeof note !== "string") return { error: "Unknown group." };
  try {
    const res = await requestJoin(userId, communityId, note.slice(0, 280));
    if (res.requestId) {
      const id = res.requestId;
      after(() => reviewJoinRequest(id).then(() => undefined));
    }
    revalidatePath("/home");
    revalidatePath("/groups");
    return { status: res.status };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelRequestAction(requestId: string): Promise<void> {
  const userId = await requireUserId();
  if (!UUID.test(requestId)) return;
  await cancelJoinRequest(userId, requestId);
  revalidatePath("/home");
  revalidatePath("/groups");
}

export async function leaveGroupAction(communityId: string): Promise<void> {
  const userId = await requireUserId();
  if (!UUID.test(communityId)) return;
  await leaveGroup(userId, communityId);
  redirect("/home");
}

export async function inviteAction(communityId: string, _prev: GroupFormState, form: FormData): Promise<GroupFormState> {
  const userId = await requireUserId();
  if (!UUID.test(communityId)) return { error: "Unknown group." };
  const email = z.email("Enter a valid email").max(254).safeParse(String(form.get("email") ?? "").trim());
  if (!email.success) return { error: email.error.issues[0]?.message };
  try {
    await inviteByEmail(userId, communityId, email.data);
  } catch (err) {
    return fail(err);
  }
  // Same answer either way: invites can't reveal who has an account.
  return { ok: "If they have a Hostless account, they'll see your invite on their home page." };
}

export async function respondInviteAction(inviteId: string, accept: boolean): Promise<{ error?: string }> {
  const userId = await requireUserId();
  if (!UUID.test(inviteId)) return { error: "Unknown invite." };
  let joined: string | null;
  try {
    joined = await respondToInvite(userId, inviteId, accept === true);
  } catch (err) {
    return fail(err);
  }
  if (joined) redirect(`/c/${joined}`);
  revalidatePath("/home");
  return {};
}
