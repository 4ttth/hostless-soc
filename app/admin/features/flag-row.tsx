"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { adminSetFlag } from "@/app/actions/admin-features";
import type { AdminResult } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export function FlagRow({ flag, label, enabled, percent }: { flag: string; label: string; enabled: boolean; percent: number }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [pct, setPct] = useState(String(percent));
  const [pending, start] = useTransition();
  const [res, setRes] = useState<AdminResult | null>(null);
  const save = (next: { enabled: boolean; percent: number }) =>
    start(async () => {
      const result = await adminSetFlag(flag, next);
      setRes(result);
      if (result.ok) toast.success(result.ok);
      else setOn(enabled);
      router.refresh();
    });

  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-border py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{label}</p>
        <p className="tabular text-xs text-subtle-foreground">flag:{flag}</p>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <Input
          type="number"
          min={0}
          max={100}
          value={pct}
          onChange={(e) => setPct(e.target.value)}
          className="tabular h-9 w-20"
          aria-label={`${label} rollout percent`}
        />
        %
      </label>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => save({ enabled: on, percent: Number(pct) || 0 })}>
        Save
      </Button>
      <Switch
        checked={on}
        disabled={pending}
        aria-label={`${label} ${on ? "on" : "off"}`}
        onCheckedChange={(v) => {
          setOn(v);
          save({ enabled: v, percent: Number(pct) || 0 });
        }}
      />
      {res?.error && <p role="alert" className="w-full text-xs text-destructive-foreground">{res.error}</p>}
    </li>
  );
}
