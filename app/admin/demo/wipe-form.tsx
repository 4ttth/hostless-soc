"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminCleanup, type AdminResult } from "@/app/actions/admin";
import { btnDanger, field } from "../styles";

/** The full reset needs the word typed out, not just a click. */
export function WipeForm() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const [res, setRes] = useState<AdminResult | null>(null);
  return (
    <form
      className="flex flex-wrap items-center justify-between gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setRes(await adminCleanup("wipe_all", typed));
          setTyped("");
          router.refresh();
        });
      }}
    >
      <p className="max-w-[60ch]">
        <span className="font-semibold text-guard-ink">Wipe everything:</span> every community, simulated member and demo account. Real
        accounts and profiles stay. Type <span className="tabular font-semibold">WIPE</span> to confirm.
      </p>
      <span className="flex items-center gap-2">
        <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type WIPE to confirm" className={`${field} w-28`} />
        <button type="submit" disabled={typed !== "WIPE" || pending} className={btnDanger}>
          {pending ? "Wiping…" : "Wipe"}
        </button>
      </span>
      {res?.error && <p role="alert" className="w-full text-guard-ink">{res.error}</p>}
      {res?.ok && <p className="w-full text-ok-ink">{res.ok}</p>}
    </form>
  );
}
