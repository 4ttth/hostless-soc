import { HostRestingCard } from "@/components/shared/host-resting";
import { CommunityIntro } from "./banner";
import { FormingCard } from "./forming-card";
import { Chat } from "./chat";
import { DemoControls } from "./demo-controls";
import { loadGroup } from "./group-data";
import { HostPanel, MobileHostButton, type PanelMember } from "./host-panel";
import { AccountLinks } from "./account-links";

/** The Chat tab: the conversation, with the host's column beside it (or in a sheet on phones). */
export default async function GroupChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const { community, members, userId } = g;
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
              {g.forming && (
                <FormingCard communityId={community.id} groupName={community.name} here={g.forming.here} threshold={g.forming.threshold} widened={g.forming.widened} />
              )}
              {community.host_state === "resting" && <HostRestingCard untilTomorrow={!!community.host_resting_until} />}
              {g.demo && community.sandbox_owner === userId && (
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
        />
        <HostPanel members={panelMembers} />
      </div>
    </>
  );
}
