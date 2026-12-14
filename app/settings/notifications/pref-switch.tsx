"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setPrefAction } from "@/app/actions/notify";
import { Switch } from "@/components/ui/switch";

export function PrefSwitch({ prefKey, label, on }: { prefKey: string; label: string; on: boolean }) {
  const [checked, setChecked] = useState(on);
  const [pending, start] = useTransition();
  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={label}
      onCheckedChange={(v) => {
        setChecked(v);
        start(async () => {
          const r = await setPrefAction(prefKey, v);
          if (r.error) {
            setChecked(!v);
            toast.error(r.error);
          }
        });
      }}
    />
  );
}
