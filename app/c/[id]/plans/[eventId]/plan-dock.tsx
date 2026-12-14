"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { respondToPlan, undoPlanResponse } from "@/app/actions/plans";
import { DecisionDock } from "@/components/shared/decision-dock";
import { undoToast } from "@/components/shared/undo-toast";

/** F5: Going / Can't go on a confirmed plan, with undo. */
export function PlanDock({ eventId, title, context, mine }: { eventId: string; title: string; context: string; mine: string | null }) {
  const router = useRouter();
  const [status, setStatus] = useState(mine);
  const [pending, start] = useTransition();
  const send = (choice: "going" | "not_going", previous: string | null, quiet = false) =>
    start(async () => {
      setStatus(choice);
      const r = await respondToPlan(eventId, choice);
      if (r.error) {
        setStatus(previous);
        toast.error(r.error);
        return;
      }
      setStatus(r.status ?? choice);
      router.refresh();
      if (!quiet) {
        const label = r.status === "waitlist" ? "You're on the waitlist" : choice === "going" ? "You're going" : "Marked as can't go";
        undoToast(label, () => {
          if (previous === choice) return;
          if (previous) return send(previous as "going" | "not_going", choice, true);
          // First answer: undo removes it rather than recording "can't go".
          start(async () => {
            const undone = await undoPlanResponse(eventId);
            if (undone.error) return void toast.error(undone.error);
            setStatus(null);
            router.refresh();
          });
        });
      }
    });
  const going = status === "going" || status === "waitlist";
  return (
    <DecisionDock
      className="sticky bottom-0 mt-6"
      title={going ? (status === "waitlist" ? "You're on the waitlist" : "You're going") : title}
      context={context}
      note={going ? "Plans change? Tap Can't go and your spot goes to the next person." : undefined}
      secondary={{ label: "Can't go", onClick: () => send("not_going", status), disabled: pending || status === "not_going" }}
      primary={{ label: going ? "Going ✓" : "I'm going", onClick: () => send("going", status), disabled: pending || going }}
    />
  );
}
