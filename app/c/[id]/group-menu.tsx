"use client";

import { ChevronDown, LoaderCircle, LogOut, QrCode, Settings2, UserPlus } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { getInviteLink } from "@/app/actions/forming";
import { inviteAction, leaveGroupAction, updateGroupAction } from "@/app/actions/groups";
import { InviteShareSheet } from "@/components/shared/invite-share-sheet";
import { INVITE_DAYS } from "@/constants/invites";

const field = "w-full rounded-xl border border-seam bg-ground px-3 py-2 text-sm focus:border-host-ink focus:outline-none";
const primary = "flex items-center justify-center gap-1.5 rounded-full bg-host px-4 py-2 text-sm font-semibold text-on-host disabled:opacity-60";

/** Invite people, change the group (owner), or leave. Nobody moderates by hand; the host does that. */
export function GroupMenu({
  communityId,
  role,
  name,
  description,
  visibility,
}: {
  communityId: string;
  role: "owner" | "member";
  name: string;
  description: string | null;
  visibility: "public" | "private";
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"invite" | "settings">("invite");
  const ref = useRef<HTMLDivElement>(null);
  const [inviteState, invite, inviting] = useActionState(inviteAction.bind(null, communityId), undefined);
  const [saveState, save, saving] = useActionState(updateGroupAction.bind(null, communityId), undefined);
  const [leaving, startLeave] = useTransition();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [linking, startLink] = useTransition();

  const openShare = () =>
    startLink(async () => {
      const res = await getInviteLink(communityId);
      if (res.url) {
        setShareUrl(res.url);
        setOpen(false);
        setShareOpen(true);
      } else toast.error(res.error ?? "Couldn't make a link. Try again.");
    });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Group menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink"
      >
        <UserPlus className="size-4" strokeWidth={1.75} aria-hidden />
        <span className="hidden sm:inline">Group</span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="enter absolute right-0 z-40 mt-2 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-4 rounded-2xl border border-seam bg-raised p-4 shadow-xl">
          {role === "owner" && (
            <div className="flex gap-1 rounded-full border border-seam p-1 text-sm" role="tablist">
              {(["invite", "settings"] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-full px-3 py-1 capitalize ${tab === t ? "bg-host font-medium text-on-host" : "text-ink-2"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {(tab === "invite" || role !== "owner") && (
            <button type="button" onClick={openShare} disabled={linking} className={primary}>
              {linking ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <QrCode className="size-4" aria-hidden />} Share invite link · QR code
            </button>
          )}

          {(tab === "invite" || role !== "owner") && (
            <form action={invite} className="flex flex-col gap-2">
              <label htmlFor="invite-email" className="text-sm font-semibold">
                Or invite someone by email
              </label>
              <p className="text-xs text-ink-2">They need a Hostless account. They&apos;ll see your invite on their home page.</p>
              <input id="invite-email" name="email" type="email" required maxLength={254} className={field} />
              <button type="submit" disabled={inviting} className={primary}>
                {inviting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />} Send invite
              </button>
              {inviteState?.error && <p role="alert" className="text-sm text-guard-ink">{inviteState.error}</p>}
              {inviteState?.ok && <p className="text-sm text-ok-ink">{inviteState.ok}</p>}
            </form>
          )}

          {tab === "settings" && role === "owner" && (
            <form action={save} className="flex flex-col gap-2">
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Name
                <input name="name" defaultValue={name} required minLength={3} maxLength={60} className={`${field} font-normal`} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Description
                <textarea name="description" defaultValue={description ?? ""} maxLength={200} rows={2} className={`${field} font-normal`} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Who can join
                <select name="visibility" defaultValue={visibility} className={`${field} font-normal`}>
                  <option value="public">Public: anyone joins right away</option>
                  <option value="private">Private: the AI host reviews requests</option>
                </select>
              </label>
              <button type="submit" disabled={saving} className={primary}>
                {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Settings2 className="size-4" aria-hidden />} Save
              </button>
              {saveState?.error && <p role="alert" className="text-sm text-guard-ink">{saveState.error}</p>}
              {saveState?.ok && <p className="text-sm text-ok-ink">{saveState.ok}</p>}
            </form>
          )}

          <div className="border-t border-seam pt-3">
            {confirmLeave ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="flex-1">Leave this group?</span>
                <button
                  type="button"
                  disabled={leaving}
                  onClick={() => startLeave(() => leaveGroupAction(communityId))}
                  className="rounded-full bg-guard px-3 py-1.5 font-semibold text-white disabled:opacity-60"
                >
                  {leaving ? "Leaving…" : "Leave"}
                </button>
                <button type="button" onClick={() => setConfirmLeave(false)} className="rounded-full px-3 py-1.5 text-ink-2">
                  Stay
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmLeave(true)} className="flex min-h-6 items-center gap-1.5 text-sm text-ink-2 hover:text-guard-ink">
                <LogOut className="size-4" strokeWidth={1.75} aria-hidden /> Leave group
              </button>
            )}
          </div>
        </div>
      )}
      <InviteShareSheet open={shareOpen} onOpenChange={setShareOpen} url={shareUrl} groupName={name} days={INVITE_DAYS} />
    </div>
  );
}
