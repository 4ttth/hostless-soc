import { cantMakeItAction } from "@/app/actions/notify";
import { OneActionPage } from "@/components/shared/one-action-page";

export default async function CantMakeIt({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ t?: string }> }) {
  const { eventId } = await params;
  const { t } = await searchParams;
  return (
    <OneActionPage
      title="Can't make it?"
      body="We'll free your spot so someone on the waitlist can go. No need to explain."
      action="Free my spot"
      done="Your spot is free. Thanks for the heads-up!"
      failed="We couldn't update this meetup. Open Hostless to change your RSVP."
      run={async () => {
        "use server";
        return (await cantMakeItAction(eventId, t)).ok;
      }}
    />
  );
}
