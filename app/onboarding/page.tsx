import { eq } from "drizzle-orm";
import { profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { OnboardingFlow } from "./flow";

export default async function OnboardingPage() {
  const user = await requireUser();
  const db = await getDb();
  const [profile] = await db
    .select({
      display_name: profiles.display_name,
      bio: profiles.bio,
      city: profiles.city,
      interests: profiles.interests,
      availability: profiles.availability,
      photo_opt_out: profiles.photo_opt_out,
      onboarded_at: profiles.onboarded_at,
    })
    .from(profiles)
    .where(eq(profiles.id, user.id));

  const onboarded = !!profile?.onboarded_at;
  return (
    <main className="flex-1">
      <OnboardingFlow
        editing={onboarded}
        isDemo={user.isDemo}
        initial={{
          // New accounts start with a placeholder name ("Guest AB12"); let them pick their own.
          display_name: onboarded ? (profile?.display_name ?? "") : "",
          bio: profile?.bio ?? "",
          city: profile?.city ?? "",
          interests: profile?.interests ?? [],
          availability: profile?.availability ?? [],
          photo_opt_out: profile?.photo_opt_out ?? false,
        }}
      />
    </main>
  );
}
