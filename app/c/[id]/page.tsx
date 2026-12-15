import { HostRestingCard } from "@/components/shared/host-resting";
import { CommunityIntro } from "./banner";
import { FormingCard } from "./forming-card";
import { FeedbackCard } from "./feedback-card";
import { IcebreakerCard } from "./icebreaker-card";
import { todaysQuestion } from "@/lib/icebreakers/data";
import { myRatings } from "@/lib/feedback/host";
import type { SuggestionData } from "./suggestion-card";
import { pendingFeedback } from "@/lib/checkin/data";
import { suggestionsFor } from "@/lib/plans/data";
import { Chat } from "./chat";
import { DemoControls } from "./demo-controls";
import { canDirectDemo } from "@/lib/demo/director";
import { loadGroup } from "./group-data";
import { HostPanel, MobileHostButton, type PanelMember } from "./host-panel";
import { AccountLinks } from "./account-links";

/** The Chat tab: the conversation, with the host's column beside it (or in a sheet on phones). */
export default async function GroupChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const { community, members, userId } = g;
  const [suggestions, feedback, question] = await Promise.all([suggestionsFor(id, userId), pendingFeedback(userId, id), todaysQuestion(id, userId)]);
  const ratings = await myRatings(userId, id);
  const director = g.demo && (await canDirectDemo(userId, id));
  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const person = (uid: string) => {
    const m = members.find((x) => x.id === uid);
    return { id: uid, name: uid === userId ? "You" : (m?.name ?? "Member"), avatarUrl: m?.avatarUrl ?? null, hue: g.hues.get(uid) ?? "var(--seam-strong)" };
  };
  const ideas: Record<number, SuggestionData> = {};
  for (const s of suggestions) {
    if (s.source !== "planner" && s.source_message_id != null) {
      ideas[s.source_message_id] = { id: s.id, title: s.title, day_label: s.day_label, source: s.source, status: s.status, mine: s.mine, event: s.event, inPeople: s.inIds.map(person) };
    }
  }
  const panelMembers: PanelMember[] = members.map((m) => ({ ...m, hue: g.hues.get(m.id)!, you: m.id === userId }));

  return (
    <>
      <MobileHostButton members={panelMembers} footer={<AccountLinks />} />
      <div className="flex min-h-0 flex-1">
        <Chat
          communityId={community.id}
          simulate={g.demo && community.simulation_enabled}
          intro={<CommunityIntro communityId={community.id} description={community.description} />}
          dock={
            <>
              {question && <IcebreakerCard communityId={community.id} q={question} viewerId={userId} names={names} />}
              {feedback && <FeedbackCard eventId={feedback.id} title={feedback.title} />}
              {g.forming && (
                <FormingCard communityId={community.id} groupName={community.name} here={g.forming.here} threshold={g.forming.threshold} widenStep={g.forming.widenStep} />
              )}
              {community.host_state === "resting" && <HostRestingCard untilTomorrow={!!community.host_resting_until} />}
              {director && (
                <DemoControls
                  communityId={community.id}
                  simulationEnabled={community.simulation_enabled}
                  viewerId={userId}
                  members={members.map((m) => ({ id: m.id, name: m.name }))}
                />
              )}
            </>
          }
          viewerId={userId}
          members={members}
          initialMessages={g.messages}
          ideas={ideas}
          canSuggest={g.canSuggest}
          ratings={ratings}
        />
        <HostPanel members={panelMembers} />
      </div>
    </>
  );
}
