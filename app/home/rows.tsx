"use client";

import { Check, Clock, LoaderCircle, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelRequestAction, respondInviteAction } from "@/app/actions/groups";

const row = "flex flex-wrap items-center gap-3 rounded-2xl border border-seam bg-raised px-4 py-3";
const small = "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors disabled:opacity-60";

export function InviteRow({ invite }: { invite: { id: string; community: string; city: string; inviter: string } }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const respond = (accept: boolean) =>
    start(async () => {
      const res = await respondInviteAction(invite.id, accept);
      if (res?.error) setError(res.error);
    });
  return (
    <li className={row}>
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">{invite.inviter}</span> invited you to <span className="font-semibold">{invite.community}</span>{" "}
        <span className="text-ink-3">· {invite.city}</span>
      </p>
      {error && <p className="w-full text-sm text-guard-ink" role="alert">{error}</p>}
      <button type="button" disabled={pending} onClick={() => respond(true)} className={`${small} bg-host text-on-host`}>
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} Join
      </button>
      <button type="button" disabled={pending} onClick={() => respond(false)} className={`${small} border border-seam hover:border-seam-strong`}>
        <X className="size-4" aria-hidden /> Decline
      </button>
    </li>
  );
}

const LABEL = { pending: "Your host is reviewing", approved: "Approved", declined: "Declined" } as const;

export function RequestRow({
  request,
}: {
  request: { id: string; community_id: string; community: string; status: "pending" | "approved" | "declined" | "cancelled"; reason: string | null };
}) {
  const [pending, start] = useTransition();
  if (request.status === "cancelled") return null;
  return (
    <li className={row}>
      <div className="min-w-0 flex-1 text-sm">
        <p>
          <span className="font-semibold">{request.community}</span>{" "}
          <span className={request.status === "declined" ? "text-guard-ink" : request.status === "approved" ? "text-ok-ink" : "text-ink-3"}>
            · {LABEL[request.status]}
          </span>
        </p>
        {request.reason && <p className="mt-0.5 text-ink-2">{request.reason}</p>}
      </div>
      {request.status === "approved" && (
        <Link href={`/c/${request.community_id}`} className={`${small} bg-host text-on-host`}>
          Open
        </Link>
      )}
      {request.status === "pending" && (
        <>
          <Clock className="size-4 text-ink-3 motion-safe:animate-pulse" aria-hidden />
          <button
            type="button"
            disabled={pending}
            onClick={() => start(() => cancelRequestAction(request.id))}
            className={`${small} border border-seam hover:border-seam-strong`}
          >
            Cancel
          </button>
        </>
      )}
    </li>
  );
}
