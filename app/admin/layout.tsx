import type { Metadata } from "next";
import Link from "next/link";
import { HostOrb } from "@/components/orb";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminNav } from "./nav";

export const metadata: Metadata = { title: "Hostless admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-seam px-4 py-5 md:sticky md:top-0 md:h-dvh md:w-56 md:border-r md:border-b-0">
        <Link href="/admin" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <HostOrb size={22} halo={false} still />
          Hostless admin
        </Link>
        <AdminNav />
        <p className="mt-auto hidden truncate text-xs text-ink-3 md:block" title={admin.email}>
          {admin.email}
        </p>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-6 sm:px-8">{children}</main>
    </div>
  );
}
