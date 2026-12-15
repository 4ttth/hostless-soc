import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export const LEGAL_UPDATED = "December 15, 2026";

/** Shared layout for the Terms and Conditions and the Privacy Policy. */
export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      <Link href="/" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Hostless
      </Link>
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-4 text-ink-2">{intro}</div>
      </header>
      <div className="flex flex-col gap-7 leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-1 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
      <footer className="border-t border-border pt-5 text-sm text-muted-foreground">
        <Link href="/terms">Terms and Conditions</Link> · <Link href="/privacy">Privacy Policy</Link>
      </footer>
    </main>
  );
}
