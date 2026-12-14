import { groupGradient } from "@/lib/ui/gradient";

/** The top of the conversation: the group's gradient cover and its description. */
export function CommunityIntro({ communityId, description }: { communityId: string; description: string | null }) {
  return (
    <div className="mb-8">
      <div className="aspect-[12/5] w-full overflow-hidden rounded-2xl border border-seam" style={groupGradient(communityId)} aria-hidden />
      {description && <p className="mt-4 text-[0.9375rem] text-ink-2">{description}</p>}
    </div>
  );
}
