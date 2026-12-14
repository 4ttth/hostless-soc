"use client";

import { ShieldAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { appealHeldAction, withdrawHeldAction } from "@/app/actions/moderation";
import { Button } from "@/components/ui/button";

const OUTCOME: Record<string, string> = {
  restored: "Second look done: it's fine. Your message is visible now.",
  upheld: "Second look agreed it breaks the group's safety rules, so it stays hidden.",
  pending_human: "A person from the Hostless team will take a look, usually within a day.",
  pending: "Already asked. We'll update this when it's reviewed.",
};

/** F3: a held message, as its sender sees it. Edit it, or ask for a second look. */
export function HeldNotice({ messageId, onEdit }: { messageId: number; onEdit: (body: string) => void }) {
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-1.5 rounded-2xl border border-dashed border-destructive/60 px-3 py-2.5 text-sm">
      <p className="flex items-center gap-2 font-semibold text-destructive-foreground">
        <ShieldAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        Held, only you can see this
      </p>
      <p className="mt-1 text-muted-foreground">
        {status ? OUTCOME[status] : "It looked like it might ask for money, contact off the app, or a private place to meet. The host is checking."}
      </p>
      {error && <p role="alert" className="mt-1 text-destructive-foreground">{error}</p>}
      {!status && (
        <div className="mt-2 flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await withdrawHeldAction(messageId);
                if (res.body) onEdit(res.body);
                else setError(res.error ?? "Couldn't edit it.");
              })
            }
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await appealHeldAction(messageId);
                if (res.status) setStatus(res.status);
                else setError(res.error ?? "Couldn't ask for a second look.");
              })
            }
          >
            Ask for a second look
          </Button>
        </div>
      )}
    </div>
  );
}
