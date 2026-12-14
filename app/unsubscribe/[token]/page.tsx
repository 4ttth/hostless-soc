import { unsubscribeAction } from "@/app/actions/notify";
import { OneActionPage } from "@/components/shared/one-action-page";

export default async function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <OneActionPage
      title="Turn off Hostless emails?"
      body="You'll stop getting meetup reminders and updates by email. You can turn them back on in Profile → Notifications."
      action="Turn off emails"
      done="Emails are off"
      failed="That link doesn't work anymore. Sign in and change it in Notifications."
      run={async () => {
        "use server";
        return (await unsubscribeAction(token)).ok;
      }}
    />
  );
}
