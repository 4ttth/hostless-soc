"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { adminInsertRow, adminUpdateRow } from "@/app/actions/admin";
import type { ColumnInfo } from "@/lib/admin/tables";
import { btnPrimary, field } from "../../styles";

function initial(c: ColumnInfo, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (c.kind === "json") return JSON.stringify(v, null, 2);
  return String(v);
}

/** Edit one row (or add one). Empty = null; on insert, empty columns with defaults use the default. */
export function RowEditor({
  table,
  columns,
  row,
  rowKey,
  closeHref,
}: {
  table: string;
  columns: ColumnInfo[];
  row: Record<string, unknown> | null;
  rowKey: string | null;
  closeHref: string;
}) {
  const router = useRouter();
  const action = rowKey ? adminUpdateRow.bind(null, table, rowKey) : adminInsertRow.bind(null, table);
  const [state, submit, pending] = useActionState(action, undefined);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={submit} className="enter flex flex-col gap-4 rounded-2xl border border-host-ink/40 bg-raised p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{rowKey ? "Edit row" : "Add row"}</h2>
        <Link href={closeHref} aria-label="Close editor" className="text-ink-3 hover:text-ink">
          <X className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {columns.map((c) => {
          const locked = c.secret || (rowKey !== null && c.primary);
          const value = row ? initial(c, row[c.name]) : "";
          const label = (
            <span className="flex items-baseline justify-between gap-2 text-xs">
              <span className="tabular font-medium">{c.name}</span>
              <span className="text-ink-3">
                {c.kind}
                {c.notNull && !c.hasDefault ? " · required" : c.hasDefault ? " · has default" : " · nullable"}
                {locked ? (c.secret ? " · secret" : " · key") : ""}
              </span>
            </span>
          );
          if (c.kind === "boolean") {
            return (
              <label key={c.name} className="flex flex-col gap-1">
                {label}
                <input type="hidden" name={`__present_${c.name}`} value="1" />
                <span className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={c.name} defaultChecked={row ? row[c.name] === true : false} disabled={locked} className="size-4 accent-[var(--host-ink)]" />
                  true
                </span>
              </label>
            );
          }
          if (c.enumValues) {
            return (
              <label key={c.name} className="flex flex-col gap-1">
                {label}
                <select name={locked ? undefined : c.name} defaultValue={value} disabled={locked} className={field}>
                  {!c.notNull && <option value="">∅ null</option>}
                  {c.hasDefault && !row && <option value="">(default)</option>}
                  {c.enumValues.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            );
          }
          if (c.kind === "json" || (c.kind === "text" && value.length > 80)) {
            return (
              <label key={c.name} className="flex flex-col gap-1 md:col-span-2">
                {label}
                <textarea name={locked ? undefined : c.name} defaultValue={value} disabled={locked} rows={Math.min(10, Math.max(2, value.split("\n").length))} className={`${field} tabular text-xs`} />
              </label>
            );
          }
          return (
            <label key={c.name} className="flex flex-col gap-1">
              {label}
              <input
                name={locked ? undefined : c.name}
                defaultValue={value}
                disabled={locked}
                inputMode={c.kind === "integer" || c.kind === "real" ? "decimal" : undefined}
                placeholder={c.kind === "timestamp" ? "ISO date or ms" : !row && c.hasDefault ? "(default)" : ""}
                className={`${field} ${c.kind !== "text" ? "tabular" : ""}`}
              />
            </label>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Saving…" : rowKey ? "Save changes" : "Add row"}
        </button>
        {state?.error && <span role="alert" className="text-sm text-guard-ink">{state.error}</span>}
        {state?.ok && <span className="text-sm text-ok-ink">{state.ok}</span>}
      </div>
    </form>
  );
}
