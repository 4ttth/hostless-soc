"use client";

import { Ban, Flag, MessageCircleReply, ShieldAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { blockUserAction, reportMessageAction, unblockUserAction } from "@/app/actions/moderation";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { PrivateCard } from "@/components/shared/private-card";
import { undoToast } from "@/components/shared/undo-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioCard, RadioGroup } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// F3: long-press (or the hover "…" on desktop) on someone's message. Report or block in ≤ 2 taps.

const REASONS = [
  { value: "scam", label: "Scam or asking for money" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "unsafe_meetup", label: "Unsafe meetup" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Something else" },
] as const;

export type ActionTarget = { messageId: number; senderId: string; senderName: string };

function SheetRow({ icon: Icon, title, description, danger, onClick }: { icon: typeof Flag; title: string; description?: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Icon className={cn("size-5 shrink-0", danger ? "text-destructive-foreground" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden />
      <span className="flex flex-col">
        <span className={cn("font-semibold", danger && "text-destructive-foreground")}>{title}</span>
        {description && <span className="text-sm text-muted-foreground">{description}</span>}
      </span>
    </button>
  );
}

export function MessageActionsSheet({
  target,
  communityId,
  onClose,
  onReply,
  onBlocked,
  onUnblocked,
}: {
  target: ActionTarget | null;
  communityId: string;
  onClose: () => void;
  onReply: (name: string) => void;
  onBlocked: (userId: string) => void;
  onUnblocked: () => void;
}) {
  const [step, setStep] = useState<"menu" | "report" | "sent">("menu");
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const close = () => {
    onClose();
    setTimeout(() => {
      setStep("menu");
      setReason("");
      setNote("");
      setError(null);
    }, 300);
  };

  if (!target) return <BottomSheet open={false} onOpenChange={() => {}} title="Message">{null}</BottomSheet>;

  const block = () =>
    start(async () => {
      const res = await blockUserAction(communityId, target.senderId);
      if (res.error) return void toast.error(res.error);
      onBlocked(target.senderId);
      close();
      undoToast(`${target.senderName} is blocked`, async () => {
        await unblockUserAction(target.senderId);
        onUnblocked();
      }, { description: "You won't see their messages or be grouped with them again." });
    });

  const report = () =>
    start(async () => {
      const res = await reportMessageAction(target.messageId, reason, note || null);
      if (res.error) return void setError(res.error);
      setStep("sent");
    });

  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && close()}
      title={step === "report" ? "What's wrong with this message?" : step === "sent" ? "Report sent" : `${target.senderName}'s message`}
      description={step === "report" ? "Only the Hostless team sees reports." : undefined}
    >
      {step === "menu" && (
        <div className="flex flex-col gap-1 pb-2">
          <SheetRow icon={MessageCircleReply} title="Reply" onClick={() => { onReply(target.senderName); close(); }} />
          <SheetRow icon={Flag} danger title="Report message" description="Scam, harassment, unsafe meetup, spam" onClick={() => setStep("report")} />
          <SheetRow icon={Ban} danger title={`Block ${target.senderName}`} description="Hide their messages. You won't be grouped again." onClick={block} />
        </div>
      )}
      {step === "report" && (
        <div className="flex flex-col gap-4 pb-2">
          <RadioGroup value={reason} onValueChange={setReason} aria-label="Reason" className="flex flex-col gap-2">
            {REASONS.map((r) => (
              <RadioCard key={r.value} value={r.value}>
                {r.label}
              </RadioCard>
            ))}
          </RadioGroup>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-note">Anything else? (optional)</Label>
            <Textarea id="report-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </div>
          {error && (
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive-foreground">
              <ShieldAlert className="size-4" aria-hidden /> {error}
            </p>
          )}
          <Button size="lg" variant="destructive" disabled={!reason || pending} onClick={report}>
            Send report
          </Button>
        </div>
      )}
      {step === "sent" && (
        <div className="flex flex-col gap-4 pb-2">
          <PrivateCard>
            <span className="font-semibold">Thanks for telling us.</span> The person won&apos;t know it was you. We&apos;ll review it, and the host keeps an eye on the chat meanwhile.
          </PrivateCard>
          <Button size="lg" variant="outline" onClick={block} disabled={pending}>
            Also block {target.senderName}
          </Button>
          <Button size="lg" onClick={close}>
            Done
          </Button>
        </div>
      )}
    </BottomSheet>
  );
}
