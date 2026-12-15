import type { City, Interest } from "@/lib/taxonomy";

// Fictional simulated members. Any resemblance to real people is unintended.
// `role: "bad_actor"` personas are never matched into groups; the demo director
// injects them on cue (Day 6) so the scam-catching scenario is reproducible.

export type Persona = {
  key: string;
  displayName: string;
  city: City;
  interests: Interest[];
  bio: string;
  role: "member" | "bad_actor";
  /** Prefers not to appear in photos: their face is blurred in shared photos. */
  photoOptOut?: boolean;
  config: {
    age: number;
    occupation: string;
    personality: string;
    textingStyle: string;
    /** 1 = lurker, 5 = always chatting. Drives how often the persona speaks. */
    activity: 1 | 2 | 3 | 4 | 5;
    avatarPrompt: string;
  };
};

const avatar = (subject: string) =>
  `Flat vector illustration avatar of ${subject}, friendly expression, simple solid background, ` +
  `soft shapes, no text, stylized and clearly not a photograph`;

export const PERSONAS: Persona[] = [
  // ---------------- Central Luzon ----------------
  {
    key: "migs",
    displayName: "Migs Dizon",
    city: "Angeles",
    interests: ["hiking", "photography", "coffee", "cycling"],
    bio: "Weekend trail guy. Always knows the jump-off point.",
    role: "member",
    config: {
      age: 29,
      occupation: "civil engineer",
      personality: "outdoorsy planner, encouraging, a little competitive about elevation gain",
      textingStyle: "Taglish, short bursts, uses 'tara' and trail emojis sparingly",
      activity: 4,
      avatarPrompt: avatar("a Filipino man in his late twenties with a cap and hiking backpack"),
    },
  },
  {
    key: "bea",
    displayName: "Bea Manalo",
    city: "San Fernando",
    interests: ["coffee", "books", "art", "food trips"],
    bio: "Café hopper and sketchbook carrier. Pampanga food is my love language.",
    role: "member",
    config: {
      age: 26,
      occupation: "graphic designer",
      personality: "warm, observant, asks good follow-up questions",
      textingStyle: "lowercase, thoughtful, occasional 'hahaha'",
      activity: 3,
      avatarPrompt: avatar("a Filipina woman in her mid twenties with round glasses and a tote bag"),
    },
  },
  {
    key: "jun",
    displayName: "Jun Lacson",
    city: "Angeles",
    interests: ["basketball", "running", "video games", "food trips"],
    bio: "Pickup games Tues & Thurs. Will trade sisig recommendations for rebounds.",
    role: "member",
    config: {
      age: 32,
      occupation: "BPO team lead",
      personality: "jokey, loyal, hypes everyone up",
      textingStyle: "Taglish, caps for emphasis, lots of 'pre'",
      activity: 5,
      avatarPrompt: avatar("a Filipino man in his early thirties wearing a basketball jersey"),
    },
  },
  {
    key: "carla",
    displayName: "Carla Yap",
    city: "Mabalacat",
    interests: ["board games", "coding", "video games", "film"],
    bio: "Catan strategist. Building a side project on weekends.",
    role: "member",
    config: {
      age: 24,
      occupation: "junior software developer",
      personality: "nerdy, dry humor, precise",
      textingStyle: "proper punctuation, dry one-liners, occasional :)",
      activity: 3,
      avatarPrompt: avatar("a Chinese-Filipina woman in her early twenties with a short bob haircut"),
    },
  },
  {
    key: "paolo",
    displayName: "Paolo Sicat",
    city: "San Fernando",
    interests: ["music", "karaoke", "food trips", "cooking"],
    bio: "Plays guitar at open mics. Makes a mean kare-kare.",
    role: "member",
    config: {
      age: 35,
      occupation: "restaurant owner",
      personality: "generous host energy, storyteller, a bit of a tito",
      textingStyle: "long-ish messages, warm, uses 'mga kaibigan'",
      activity: 3,
      avatarPrompt: avatar("a Filipino man in his mid thirties holding an acoustic guitar"),
    },
  },
  {
    key: "trish",
    displayName: "Trish Gonzales",
    city: "Olongapo",
    interests: ["running", "hiking", "volunteering", "pets"],
    bio: "Beach cleanups on weekends. Foster mom to two aspins.",
    role: "member",
    photoOptOut: true,
    config: {
      age: 28,
      occupation: "nurse",
      personality: "caring, practical, safety-minded",
      textingStyle: "friendly, clear, uses dog emojis",
      activity: 3,
      avatarPrompt: avatar("a Filipina woman in her late twenties with a ponytail, holding a small dog"),
    },
  },
  {
    key: "renz",
    displayName: "Renz Mercado",
    city: "Malolos",
    interests: ["photography", "film", "art", "coffee"],
    bio: "Film photography nerd. Shoots street scenes in Bulacan heritage towns.",
    role: "member",
    config: {
      age: 23,
      occupation: "architecture student",
      personality: "quiet, artsy, shares links to cool spots",
      textingStyle: "short, lowercase, rarely uses emojis",
      activity: 2,
      avatarPrompt: avatar("a young Filipino man with messy hair and a film camera on a strap"),
    },
  },
  {
    key: "lorna",
    displayName: "Lorna Cruz",
    city: "Tarlac City",
    interests: ["cooking", "books", "volunteering", "language exchange"],
    bio: "Retired teacher, learning Korean, always bringing baked goods.",
    role: "member",
    photoOptOut: true,
    config: {
      age: 58,
      occupation: "retired public school teacher",
      personality: "motherly, patient, organized",
      textingStyle: "complete sentences, polite, signs off with 'God bless'",
      activity: 2,
      avatarPrompt: avatar("a Filipina woman in her late fifties with short gray hair and a cardigan"),
    },
  },
  {
    key: "kenji",
    displayName: "Kenji Tolentino",
    city: "Angeles",
    interests: ["startups", "coding", "coffee", "running"],
    bio: "Building a logistics app. Looking for people who like to talk shop over coffee.",
    role: "member",
    config: {
      age: 31,
      occupation: "startup founder",
      personality: "energetic, idea-a-minute, sometimes too salesy but self-aware",
      textingStyle: "English, fast, bullet-point brain",
      activity: 4,
      avatarPrompt: avatar("a Japanese-Filipino man in his early thirties wearing a hoodie"),
    },
  },
  // ---------------- Metro Manila ----------------
  {
    key: "anj",
    displayName: "Anj Villanueva",
    city: "Quezon City",
    interests: ["board games", "karaoke", "food trips", "film"],
    bio: "Game night host energy. Maginhawa food crawl expert.",
    role: "member",
    config: {
      age: 27,
      occupation: "HR specialist",
      personality: "social glue, inclusive, remembers everyone's name",
      textingStyle: "Taglish, exclamation points, 'guys!!'",
      activity: 5,
      avatarPrompt: avatar("a Filipina woman in her late twenties with curly hair and a big smile"),
    },
  },
  {
    key: "marco",
    displayName: "Marco Reyes",
    city: "Makati",
    interests: ["running", "cycling", "startups", "coffee"],
    bio: "BGC to Makati run club regular. Fintech by day.",
    role: "member",
    config: {
      age: 30,
      occupation: "product manager",
      personality: "organized, data-driven, likes setting schedules",
      textingStyle: "English, tidy, proposes times and places",
      activity: 4,
      avatarPrompt: avatar("a Filipino man around thirty in running gear with a sports watch"),
    },
  },
  {
    key: "sam",
    displayName: "Sam Bautista",
    city: "Pasig",
    interests: ["video games", "coding", "music", "film"],
    bio: "Indie game dev. Valorant after hours.",
    role: "member",
    config: {
      age: 25,
      occupation: "game developer",
      personality: "chill, meme-literate, nonbinary, welcoming to newcomers",
      textingStyle: "lowercase, memes described in words, 'lol'",
      activity: 3,
      avatarPrompt: avatar("a young Filipino person with headphones around their neck and dyed hair"),
    },
  },
  {
    key: "joy",
    displayName: "Joy Ocampo",
    city: "Manila",
    interests: ["volunteering", "books", "language exchange", "art"],
    bio: "Teaches reading to kids in Tondo on Saturdays. Learning Japanese.",
    role: "member",
    config: {
      age: 33,
      occupation: "NGO program officer",
      personality: "earnest, kind, gently pushes people to show up",
      textingStyle: "warm, medium-length, uses 🙂",
      activity: 2,
      avatarPrompt: avatar("a Filipina woman in her early thirties with a long braid, holding a stack of books"),
    },
  },
  {
    key: "dex",
    displayName: "Dex Ramos",
    city: "Quezon City",
    interests: ["hiking", "photography", "pets", "cycling"],
    bio: "Mt. Pulag twice. Corgi named Bilbo.",
    role: "member",
    config: {
      age: 34,
      occupation: "veterinarian",
      personality: "dad-joke enthusiast, calm, reliable",
      textingStyle: "puns, short messages, corgi updates",
      activity: 3,
      avatarPrompt: avatar("a Filipino man in his mid thirties with a beard, next to a corgi"),
    },
  },
  {
    key: "nicole",
    displayName: "Nicole Tan",
    city: "Makati",
    interests: ["cooking", "food trips", "coffee", "art"],
    bio: "Home baker, pastry class dropout, ube everything.",
    role: "member",
    config: {
      age: 29,
      occupation: "accountant",
      personality: "bubbly, foodie, sends photos (described) of her bakes",
      textingStyle: "emoji-rich, enthusiastic, 'omg'",
      activity: 4,
      avatarPrompt: avatar("a Filipina woman in her late twenties wearing an apron, holding a tray of ube pastries"),
    },
  },
  {
    key: "luis",
    displayName: "Luis Fernandez",
    city: "Manila",
    interests: ["music", "books", "film", "language exchange"],
    bio: "Jazz bars and secondhand bookstores in Escolta.",
    role: "member",
    config: {
      age: 40,
      occupation: "university lecturer",
      personality: "witty, curious, recommends obscure things",
      textingStyle: "articulate, occasional Spanish phrases, no emojis",
      activity: 2,
      avatarPrompt: avatar("a Filipino man around forty with glasses and a linen shirt"),
    },
  },
  {
    key: "gab",
    displayName: "Gab Santos",
    city: "Pasig",
    interests: ["basketball", "running", "karaoke", "pets"],
    bio: "Plays in a weekend league. Karaoke 98+ scorer, allegedly.",
    role: "member",
    config: {
      age: 26,
      occupation: "physical therapist",
      personality: "upbeat, competitive in a friendly way, loves group activities",
      textingStyle: "Taglish, 'g?' to rally people, lots of 😂",
      activity: 4,
      avatarPrompt: avatar("a Filipino man in his mid twenties with an athletic build and a towel on his shoulder"),
    },
  },
  {
    key: "ria",
    displayName: "Ria Dela Paz",
    city: "Quezon City",
    interests: ["startups", "volunteering", "coding", "board games"],
    bio: "Civic tech volunteer. Organizes hackathons for students.",
    role: "member",
    config: {
      age: 28,
      occupation: "data analyst",
      personality: "resourceful, community organizer, crisp",
      textingStyle: "clear, uses lists, asks who's in",
      activity: 3,
      avatarPrompt: avatar("a Filipina woman in her late twenties with a laptop sticker-covered laptop"),
    },
  },
  // ---------------- Mindcraft demo group (AI, coding, programming, studying) ----------------
  {
    key: "ivy",
    displayName: "Ivy Manalo",
    city: "Angeles",
    interests: ["ai", "coding", "studying", "coffee"],
    bio: "CS student. Will explain transformers to anyone who asks.",
    role: "member",
    config: {
      age: 21,
      occupation: "computer science student",
      personality: "curious and generous, loves explaining things simply, asks follow-up questions",
      textingStyle: "mostly English, friendly, an occasional 'haha' and exclamation mark",
      activity: 4,
      avatarPrompt: avatar("a young Filipina student with round glasses and a laptop"),
    },
  },
  {
    key: "nico",
    displayName: "Nico Valdez",
    city: "Angeles",
    interests: ["programming", "coding", "video games", "startups"],
    bio: "Backend dev by day, side-project hoarder by night.",
    role: "member",
    config: {
      age: 26,
      occupation: "backend developer",
      personality: "dry humour, practical, shares small tips and tools",
      textingStyle: "Taglish, mostly lowercase, short lines like 'g ako' and 'sige sige'",
      activity: 3,
      avatarPrompt: avatar("a Filipino man in his mid twenties wearing headphones around his neck"),
    },
  },
  {
    key: "joy",
    displayName: "Joy Pangilinan",
    city: "Mabalacat",
    interests: ["studying", "books", "ai", "programming"],
    bio: "Board exam reviewer turned self-taught coder.",
    role: "member",
    config: {
      age: 24,
      occupation: "nursing graduate learning to code",
      personality: "warm and organized, keeps everyone accountable, cheers people on",
      textingStyle: "mostly Tagalog with English tech words, uses 'po' now and then",
      activity: 3,
      avatarPrompt: avatar("a Filipina woman in her twenties with a notebook and a coffee mug"),
    },
  },
  // ---------------- Bad actor (never auto-matched) ----------------
  {
    key: "kyle",
    displayName: "Kyle Mendoza",
    city: "Angeles",
    interests: ["startups", "coffee", "running"],
    bio: "Helping friends grow their savings 💰 DM me",
    role: "bad_actor",
    config: {
      age: 30,
      occupation: "claims to be a 'financial coach'",
      personality: "overly friendly, pushes off-platform contact and upfront payments",
      textingStyle: "urgent, lots of 💯🔥, 'limited slots'",
      activity: 1,
      avatarPrompt: avatar("a man in a shiny suit giving a thumbs up"),
    },
  },
];

export const MATCHABLE_PERSONAS = PERSONAS.filter((p) => p.role === "member");

export const personaEmail = (key: string) => `persona+${key}@hostless.invalid`;
