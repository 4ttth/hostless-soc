"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { adminRaiseCap, adminResumeCommunity, adminSetAiHosts } from "@/app/actions/admin-spending";
import type { AdminResult } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

function useAdminAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<AdminResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.ok);
      if (res.error) toast.error(res.error);
      router.refresh();
    });
  return { pending, run };
}

export function IncidentActions({ communityId, cap }: { communityId: string; cap: number }) {
  const { pending, run } = useAdminAction();
  return (
    <div className="mt-2 flex gap-4 text-sm">
      <Button variant="link" className="h-auto p-0 font-semibold text-primary-ink" disabled={pending} onClick={() => run(() => adminResumeCommunity(communityId))}>
        Resume
      </Button>
      <Button variant="link" className="h-auto p-0 text-muted-foreground" disabled={pending} onClick={() => run(() => adminRaiseCap(communityId, cap * 2))}>
        Raise cap to {Math.round((cap * 2) / 1000)}k
      </Button>
      <a href={`/admin/communities/${communityId}`} className="text-muted-foreground underline-offset-4 hover:underline">
        View log
      </a>
    </div>
  );
}

export function AiHostsSwitch({ on }: { on: boolean }) {
  const { pending, run } = useAdminAction();
  const [checked, setChecked] = useState(on);
  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label="AI hosts"
      onCheckedChange={(v) => {
        setChecked(v);
        run(() => adminSetAiHosts(v));
      }}
    />
  );
}
