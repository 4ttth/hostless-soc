import "server-only";
import { registerMockFixture, text } from "@/lib/models";

export type CommunityIdentity = {
  name: string;
  description: string;
  welcome_message: string;
};

const schema = {
  type: "object",
  properties: {
    name: { type: "string", description: "2-5 words, warm and local, no emojis" },
    description: { type: "string", description: "One sentence, under 160 characters" },
    welcome_message: {
      type: "string",
      description: "The AI host's first message to the group: friendly, 2-3 sentences, invites intros",
    },
  },
  required: ["name", "description", "welcome_message"],
  additionalProperties: false,
} as const;

registerMockFixture("community_identity", {
  name: "Trail & Kape Crew",
  description: "Weekend hikes, coffee after, and good company.",
  welcome_message: "Welcome, everyone! I'm your AI host. Say hi and tell us one place you'd love to explore together.",
});

/**
 * Inputs are fixed-vocabulary values (city + interests from lib/taxonomy), never free text,
 * so there is no member-controlled content in this prompt.
 */
export async function generateIdentity(city: string, interests: string[]): Promise<CommunityIdentity> {
  try {
    const { data } = await text.json<CommunityIdentity>({
      schemaName: "community_identity",
      schema,
      reasoningEffort: "low",
      maxTokens: 1500,
      messages: [
        {
          role: "system",
          content:
            "You name small local friend groups (6-12 people) in the Philippines for Hostless, " +
            "a community app where an AI host runs each group. Names feel local and inviting; " +
            "Taglish touches are welcome. Never mention real businesses or real people.",
        },
        { role: "user", content: JSON.stringify({ city, shared_interests: interests }) },
      ],
    });
    return {
      name: data.name.slice(0, 60),
      description: data.description.slice(0, 200),
      welcome_message: data.welcome_message.slice(0, 600),
    };
  } catch (err) {
    console.error("generateIdentity failed, using fallback", err);
    const label = interests.slice(0, 2).map((i) => i[0].toUpperCase() + i.slice(1)).join(" & ");
    return {
      name: `${city} ${label} Crew`,
      description: `Locals in ${city} into ${interests.join(", ")}.`,
      welcome_message: "Welcome, everyone! I'm your AI host. Say hi and share what you're hoping to do together.",
    };
  }
}

