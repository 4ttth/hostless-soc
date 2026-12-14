import { eq } from "drizzle-orm";
import { profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { requireOnboardedUserId } from "@/lib/session";
import { NewGroupFlow } from "./flow";

export default async function NewGroupPage() {
  const userId = await requireOnboardedUserId();
  const db = await getDb();
  const [me] = await db.select({ city: profiles.city, interests: profiles.interests }).from(profiles).where(eq(profiles.id, userId));
  return (
    <main className="flex-1">
      <NewGroupFlow defaultCity={me?.city ?? ""} suggested={me?.interests ?? []} />
    </main>
  );
}
