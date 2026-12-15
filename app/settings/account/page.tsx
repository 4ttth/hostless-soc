import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { requireUserId } from "@/lib/session";
import { DeleteAccountForm } from "./delete-form";

/** Profile → Account: legal pages and deleting your account. */
export default async function AccountPage() {
  await requireUserId();
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-8">
      <Link href="/home" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        <p className="mt-1 text-muted-foreground">
          How Hostless handles your data is in the{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>{" "}
          and the{" "}
          <Link href="/terms" className="underline underline-offset-4">
            Terms and Conditions
          </Link>
          .
        </p>
      </div>
      <section className="flex flex-col gap-4 rounded-2xl border border-guard/40 bg-card p-5">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Delete your account</h2>
          <p className="mt-1 text-sm text-muted-foreground">This can&apos;t be undone. Deleting your account:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>removes your profile, your messages, votes and RSVPs, and your place in every group;</li>
            <li>deletes the photos you shared, from the chat and from storage;</li>
            <li>blurs your face, for good, in photos other members shared;</li>
            <li>signs you out everywhere and deletes your sign-in.</li>
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">Groups you started stay for the other members.</p>
        </div>
        <DeleteAccountForm />
      </section>
    </main>
  );
}
