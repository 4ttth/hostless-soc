// Pre-recorded lines for the onboarding host (ElevenLabs). Takes 1 and 2 use eleven_v4 with mood
// tags ([warmly], [happy], [curious], [excited], [softly]) for a livelier read; take 3 uses
// eleven_multilingual_v2. The tags are not spoken and are left out of the text below. Each step has
// three takes, one per voice: take 1 = Francisco (4XgbiOOXS72nK419EF11), take 2 = Kyle
// (RqTAxplItFwTHc895WcE), take 3 = Micah (vejyPliX34CBZsf5cOEP). One take is picked at random per visit.
// Clips are leveled to -16 LUFS after download so every voice sits at the same loudness.
// Audio lives at /audio/<folder>/<step>-<n>.mp3 (n = 1..3). Keep this text in sync with the clips.

/** A flow's spoken lines: three takes per step, and where the clips live. */
export type VoiceScript<S extends string = string> = {
  folder: string;
  lines: Record<S, readonly [string, string, string]>;
  /** Takes written but not recorded yet ("<step>-<n>"); they are skipped until the clip exists. */
  missing?: ReadonlySet<string>;
};

// Sign-up. "matching" plays while the host finds the person's group, after they submit.
export type SignupVoiceStep = "intro" | "name" | "city" | "interests" | "times" | "privacy" | "review" | "matching";

export const SIGNUP_VOICE: VoiceScript<SignupVoiceStep> = {
  folder: "onboarding",
  lines: {
    intro: [
      "Hi, welcome to Hostless. I'm your host. Let's find your people, together.",
      "Hello, and welcome. Take a breath. I'll help you meet good people nearby.",
      "Hey there, I'm so glad you're here. Let's get you settled in, slowly.",
    ],
    name: [
      "What should everyone call you? Your first name or a nickname is perfect.",
      "Let's start simple. What name would you like your group to see?",
      "Tell me what to call you. And if you like, a little line about you.",
    ],
    city: [
      "Where are you based? Your group meets in person, so I'll keep it close.",
      "Pick your city, and I'll look for people just around the corner.",
      "Which city feels like home? That's where your people will be.",
    ],
    interests: [
      "Now the fun part. Spin the sphere and pick what you love.",
      "What are you into? Choose a few, and I'll find others who share them.",
      "Take your time. Every interest you pick helps me find your people.",
    ],
    times: [
      "When are you usually free? I'll plan meetups that fit everyone.",
      "Mornings, evenings, weekends? Pick the times that work for you.",
      "Let me know when you can meet. No pressure, you can change it later.",
    ],
    privacy: [
      "One more thing. Should I blur your face in tagged photos? It's your call.",
      "Your privacy matters. Choose how you'd like to appear in meetup photos.",
      "Photos are part of the fun, but you decide. Blur or show, it's up to you.",
    ],
    review: [
      "Here's everything. Take a look, and when it feels right, let's go.",
      "Almost there. Check your details, and I'll start finding your group.",
      "Looks lovely. Ready when you are, let's find your community.",
    ],
    matching: [
      "Lovely. I'm connecting you to a group now. Your people are close.",
      "Hang tight. I'm finding a group that fits you, just around the corner.",
      "Thank you. Give me a moment while I connect you with your community.",
    ],
  },
  missing: new Set(["matching-3"]),
};

// Start a group. "setup" plays while the group is being created, after they submit.
export type GroupVoiceStep = "intro" | "name" | "city" | "interests" | "visibility" | "review" | "setup";

export const GROUP_VOICE: VoiceScript<GroupVoiceStep> = {
  folder: "groups",
  lines: {
    intro: [
      "Hi, so you want to start a group? Love that. You start it, and I'll run it.",
      "Hello! Let's build something together. Tell me about your group, and I'll take care of the rest.",
      "Hey, starting a group is a lovely idea. I'll handle the busy parts, you just bring the spark.",
    ],
    name: [
      "What's the group called? Something short and friendly works best.",
      "Give your group a name. And if you like, tell me what you'll do together.",
      "Every group needs a name. What feels right for yours?",
    ],
    city: [
      "Where will the group meet? I'll plan meetups at public places nearby.",
      "Pick the city, and I'll help people close by find you.",
      "Which city is home for this group? That's where I'll look for members.",
    ],
    interests: [
      "Now the fun part. Spin the sphere and pick what the group is about.",
      "What brings everyone together? Choose a few interests, and I'll find the right people.",
      "Pick up to five interests. They help the right people discover your group.",
    ],
    visibility: [
      "Who can join? Keep it open, or make it private and I'll review each request.",
      "Public or private? Either way, I'll keep scams out and welcome everyone in.",
      "Decide who gets in. You can always change this later.",
    ],
    review: [
      "Here's your group. Take a look, and when it feels right, let's open it.",
      "Almost there. Check the details, and I'll get everything ready.",
      "Looks wonderful. Ready when you are, let's open the doors.",
    ],
    setup: [
      "Perfect. I'm setting up your group now, and getting ready to welcome everyone.",
      "Hang tight. I'm putting your group together and opening the doors.",
      "Wonderful. Give me a moment while I set everything up for your group.",
    ],
  },
  // The ElevenLabs credits ran out mid-batch on 2026-12-15; record these, then remove them here.
  missing: new Set(["interests-2", "interests-3", "visibility-1", "visibility-2", "review-1", "review-2", "review-3", "setup-1"]),
};

/** The take numbers (1..3) that have a recorded clip for this step. */
export function recordedTakes(script: VoiceScript, step: string): number[] {
  if (!Object.hasOwn(script.lines, step)) return [];
  return [1, 2, 3].filter((n) => !script.missing?.has(`${step}-${n}`));
}

export const voiceClip = (script: VoiceScript, step: string, take: number) => `/audio/${script.folder}/${step}-${take}.mp3`;
export const MUSIC_SRC = "/audio/onboarding/ambient.mp3";
