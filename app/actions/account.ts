"use server";

import { redirect } from "next/navigation";
import { deleteAccount } from "@/lib/account/delete";
import { track } from "@/lib/analytics/track";
import { requireUserId } from "@/lib/session";

export type DeleteAccountState = { error?: string } | null;

/** Profile → Account: deletes the signed-in member's account after they type DELETE. */
export async function deleteMyAccount(_prev: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  const userId = await requireUserId();
  if (String(form.get("confirm") ?? "").trim() !== "DELETE") return { error: "Type DELETE to confirm." };
  try {
    await deleteAccount(userId);
  } catch (err) {
    console.error("account deletion failed", err);
    return { error: "We couldn't delete your account just now. Please try again." };
  }
  // Counted without the user id: the account no longer exists.
  await track("account_deleted");
  redirect("/?deleted=1");
}
