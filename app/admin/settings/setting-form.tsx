"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminResetSetting, adminSetSetting, type AdminResult } from "@/app/actions/admin";
import { btn, btnPrimary, field } from "../styles";

export function SettingForm({
  settingKey,
  kind,
  value,
  min,
  max,
  overridden,
}: {
  settingKey: string;
  kind: "boolean" | "number";
  value: boolean | number;
  min?: number;
  max?: number;
  overridden: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(String(value));
  const [pending, start] = useTransition();
  const [res, setRes] = useState<AdminResult | null>(null);
  const run = (fn: () => Promise<AdminResult>) =>
    start(async () => {
      setRes(await fn());
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {kind === "boolean" ? (
        <select value={draft} onChange={(e) => setDraft(e.target.value)} className={field} aria-label={settingKey}>
          <option value="true">On</option>
          <option value="false">Off</option>
        </select>
      ) : (
        <input type="number" value={draft} min={min} max={max} onChange={(e) => setDraft(e.target.value)} className={`${field} tabular w-44`} aria-label={settingKey} />
      )}
      <button type="button" disabled={pending} onClick={() => run(() => adminSetSetting(settingKey, draft))} className={btnPrimary}>
        Save
      </button>
      {overridden && (
        <button type="button" disabled={pending} onClick={() => run(() => adminResetSetting(settingKey))} className={btn}>
          Reset to default
        </button>
      )}
      {kind === "number" && min !== undefined && <span className="text-xs text-ink-3">{min}–{max?.toLocaleString("en-US")}</span>}
      {res?.error && <span role="alert" className="text-xs text-guard-ink">{res.error}</span>}
      {res?.ok && <span className="text-xs text-ok-ink">{res.ok}</span>}
    </div>
  );
}
