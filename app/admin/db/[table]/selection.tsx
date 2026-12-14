"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminDeleteRows, type AdminResult } from "@/app/actions/admin";
import { btn, btnDanger } from "../../styles";

/** Bulk delete for the rows ticked in the table (checkboxes belong to this form via form="..."). */
export function SelectionBar({ table }: { table: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<string[] | null>(null);
  const [res, setRes] = useState<AdminResult | null>(null);

  return (
    <form
      id="admin-selection"
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const keys = new FormData(e.currentTarget).getAll("key").map(String);
        if (keys.length) setAsking(keys);
      }}
    >
      {asking ? (
        <>
          <span className="text-guard-ink">
            Delete {asking.length} row{asking.length === 1 ? "" : "s"}? Rows that depend on them are deleted too.
          </span>
          <button
            type="button"
            disabled={pending}
            className={btnDanger}
            onClick={() =>
              start(async () => {
                setRes(await adminDeleteRows(table, asking));
                setAsking(null);
                router.refresh();
              })
            }
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
          <button type="button" className={btn} onClick={() => setAsking(null)}>
            Cancel
          </button>
        </>
      ) : (
        <button type="submit" className={btn}>
          Delete selected
        </button>
      )}
      {res?.error && <span role="alert" className="text-guard-ink">{res.error}</span>}
      {res?.ok && <span className="text-ok-ink">{res.ok}</span>}
    </form>
  );
}
