// Fixed vocabularies keep matching deterministic and keep free text away from the matcher.
// Members can also add custom interests; those are normalized into tags first (lib/interests).

export const CITIES = [
  "Angeles",
  "San Fernando",
  "Mabalacat",
  "Olongapo",
  "Malolos",
  "Tarlac City",
  "Quezon City",
  "Makati",
  "Manila",
  "Pasig",
] as const;

export type City = (typeof CITIES)[number];

/** Personas are matched within a region so a "local" group stays plausibly local. */
export const REGION_OF: Record<City, "central-luzon" | "metro-manila"> = {
  Angeles: "central-luzon",
  "San Fernando": "central-luzon",
  Mabalacat: "central-luzon",
  Olongapo: "central-luzon",
  Malolos: "central-luzon",
  "Tarlac City": "central-luzon",
  "Quezon City": "metro-manila",
  Makati: "metro-manila",
  Manila: "metro-manila",
  Pasig: "metro-manila",
};

export const INTEREST_GROUPS = {
  "Sports & fitness": [
    "running", "cycling", "basketball", "volleyball", "badminton", "pickleball", "tennis",
    "swimming", "gym", "yoga", "martial arts", "skateboarding",
  ],
  Outdoors: ["hiking", "camping", "beach trips", "surfing", "diving", "gardening", "birdwatching"],
  "Food & drink": ["coffee", "food trips", "cooking", "baking", "milk tea", "craft beer", "street food"],
  "Games & play": ["board games", "video games", "mobile games", "chess", "card games", "puzzles", "esports"],
  "Arts & making": [
    "photography", "art", "drawing", "painting", "crafts", "writing", "film", "theater",
    "dance", "fashion", "thrifting",
  ],
  Music: ["music", "karaoke", "concerts", "guitar", "singing", "k-pop", "opm"],
  "Learning & tech": [
    "books", "coding", "programming", "studying", "startups", "ai", "investing", "science", "history", "language exchange",
  ],
  "Pop culture": ["anime", "manga", "cosplay", "k-dramas", "comics", "podcasts"],
  "Community & life": ["volunteering", "pets", "parenting", "faith", "sustainability", "travel"],
} as const satisfies Record<string, readonly string[]>;

export const INTERESTS = Object.values(INTEREST_GROUPS).flat();
export type Interest = (typeof INTEREST_GROUPS)[keyof typeof INTEREST_GROUPS][number];

export const isCanonicalInterest = (tag: string): tag is Interest =>
  (INTERESTS as readonly string[]).includes(tag);

/** Shape of every interest tag, canonical or custom. Mirrors the DB check on interest_tags. */
export const TAG_PATTERN = /^[a-z0-9][a-z0-9 &'-]{0,29}$/;

export const MAX_INTERESTS = 20;
export const MAX_CUSTOM_INTERESTS = 5;

export const AVAILABILITY = {
  weekday_mornings: "Weekday mornings",
  weekday_afternoons: "Weekday afternoons",
  weekday_evenings: "Weekday evenings",
  weekend_mornings: "Weekend mornings",
  weekend_afternoons: "Weekend afternoons",
  weekend_evenings: "Weekend evenings",
} as const;
export type AvailabilitySlot = keyof typeof AVAILABILITY;
export const AVAILABILITY_SLOTS = Object.keys(AVAILABILITY) as AvailabilitySlot[];
