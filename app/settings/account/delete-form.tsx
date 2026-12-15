"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { deleteMyAccount } from "@/app/actions/account";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteMyAccount, null);
  const [typed, setTyped] = useState("");
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Type DELETE to confirm
        <input
          name="confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="rounded-xl border border-border bg-background px-3 py-2.5 text-base font-normal focus:outline-none focus-visible:ring-2 focus-visible:ring-guard"
        />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-guard-ink">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || typed.trim() !== "DELETE"}
        className="flex items-center justify-center gap-2 rounded-full bg-guard px-6 py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
