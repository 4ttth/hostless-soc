// Pre-recorded lines for the onboarding host (ElevenLabs). Takes 1 and 2 use eleven_v4 with mood
// tags ([warmly], [happy], [curious], [excited], [softly]) for a livelier read; take 3 uses
// eleven_multilingual_v2. The tags are not spoken and are left out of the text below. Each step has
// three takes, one per voice: take 1 = Francisco (4XgbiOOXS72nK419EF11), take 2 = Kyle
// (RqTAxplItFwTHc895WcE), take 3 = Micah (vejyPliX34CBZsf5cOEP). One take is picked at random per visit.
// Clips are leveled to -16 LUFS after download so every voice sits at the same loudness.
// Audio lives at /audio/onboarding/<step>-<n>.mp3 (n = 1..3). Keep this text in sync with the clips.

export type VoiceStep = "intro" | "name" | "city" | "interests" | "times" | "privacy" | "review";

export const HOST_LINES: Record<VoiceStep, readonly [string, string, string]> = {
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
};

export const voiceClip = (step: VoiceStep, take: number) => `/audio/onboarding/${step}-${take}.mp3`;
export const MUSIC_SRC = "/audio/onboarding/ambient.mp3";
