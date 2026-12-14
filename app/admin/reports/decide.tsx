"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { adminDecideAppeal, adminDecideReport } from "@/app/actions/admin-moderation";
import type { AdminResult } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return {
    pending,
    run: (fn: () => Promise<AdminResult>) =>
      start(async () => {
        const r = await fn();
        if (r.ok) toast.success(r.ok);
        if (r.error) toast.error(r.error);
        router.refresh();
      }),
  };
}

export function ReportButtons({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="destructive-outline" disabled={pending} onClick={() => run(() => adminDecideReport(id, "actioned"))}>
        Action
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => adminDecideReport(id, "dismissed"))}>
        Dismiss
      </Button>
    </div>
  );
}

export function AppealButtons({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => adminDecideAppeal(id, true))}>
        Restore
      </Button>
      <Button size="sm" variant="destructive-outline" disabled={pending} onClick={() => run(() => adminDecideAppeal(id, false))}>
        Uphold
      </Button>
    </div>
  );
}
