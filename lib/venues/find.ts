import "server-only";
import { registerMockFixture, text } from "@/lib/models";
import { isPublicOsmPlace, mapsSearchUrl, namesMatch } from "./checks";

// Venue discovery, all free: Muse Spark web search proposes real places, then each one is
// verified against OpenStreetMap (Nominatim) or, failing that, against the web sources the search
// actually cited. A candidate OSM identifies as a home/building/street is dropped outright.

export type Venue = {
  name: string;
  address: string;
  mapsUrl: string | null;
  /** "osm:node/123" when verified on OpenStreetMap. */
  placeId: string | null;
  rating: number | null;
  ratingCount: number | null;
  verified: boolean;
  verifiedBy: "openstreetmap" | "web" | null;
  why: string;
};

type Candidate = { name: string; area: string; why: string; source_url: string };

registerMockFixture("venue_candidates", {
  venues: [{ name: "Sample Coffee Co.", area: "Downtown", why: "Roomy and group friendly.", source_url: "https://example.com" }],
});

type OsmResult = {
  osm_type: string;
  osm_id: number;
  category: string;
  type: string;
  name: string;
  display_name: string;
};

// Nominatim usage policy: identify the app, max 1 request/second, no bulk use.
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "Hostless/0.1 (community meetup venue check; low volume)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function osmLookup(name: string, city: string): Promise<OsmResult[]> {
  const params = new URLSearchParams({ q: `${name}, ${city}`, format: "jsonv2", countrycodes: "ph", limit: "3" });
  try {
    const res = await fetch(`${NOMINATIM}?${params}`, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok ? ((await res.json()) as OsmResult[]) : [];
  } catch {
    return [];
  }
}

const hostOf = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" ? url.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

type Checked = { venue: Venue } | { reject: string } | { unverified: Venue };

async function verify(c: Candidate, city: string, citedHosts: Set<string>): Promise<Checked> {
  const base = { rating: null, ratingCount: null, why: c.why };
  const hits = await osmLookup(c.name, city);
  const match = hits.find((h) => namesMatch(c.name, h.name || h.display_name));
  if (match) {
    // OSM knows this name: it must be a public venue, never a house or residential building.
    if (!isPublicOsmPlace(match.category, match.type)) return { reject: `${match.category}/${match.type} is not a public venue` };
    const address = match.display_name.split(", ").slice(1, 4).join(", ");
    return {
      venue: {
        ...base,
        name: match.name || c.name,
        address,
        mapsUrl: mapsSearchUrl(match.name || c.name, address),
        placeId: `osm:${match.osm_type}/${match.osm_id}`,
        verified: true,
        verifiedBy: "openstreetmap",
      },
    };
  }
  const sourceHost = hostOf(c.source_url);
  const cited = !!sourceHost && [...citedHosts].some((h) => h === sourceHost || h.endsWith(`.${sourceHost}`) || sourceHost.endsWith(`.${h}`));
  const venue: Venue = {
    ...base,
    name: c.name,
    address: c.area,
    mapsUrl: mapsSearchUrl(c.name, `${c.area}, ${city}`),
    placeId: null,
    verified: cited,
    verifiedBy: cited ? "web" : null,
  };
  return cited ? { venue } : { unverified: venue };
}

export async function findVenues(opts: {
  kind: string;
  city: string;
  groupSize: number;
  max?: number;
}): Promise<{ venues: Venue[]; tokens: number }> {
  const max = opts.max ?? 3;
  const { data, sources, usage } = await text.webJson<{ venues: Candidate[] }>({
    schemaName: "venue_candidates",
    location: { country: "PH", city: opts.city },
    reasoningEffort: "low",
    prompt:
      `Find ${max + 1} real, currently operating public venues in ${opts.city}, Philippines for this ` +
      `meetup: "${opts.kind.slice(0, 120)}". Group of about ${opts.groupSize}. Only businesses, parks, ` +
      `courts, or public trailheads; never private homes or residential addresses. Prefer well-reviewed ` +
      `places that can fit the group. Give the exact business name, its area or street, and the URL of ` +
      `the web page where you found it.`,
    schema: {
      type: "object",
      properties: {
        venues: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              area: { type: "string" },
              why: { type: "string", description: "One short sentence on why it suits this group" },
              source_url: { type: "string", description: "Page where this venue was found" },
            },
            required: ["name", "area", "why", "source_url"],
            additionalProperties: false,
          },
        },
      },
      required: ["venues"],
      additionalProperties: false,
    },
  });
  const tokens = usage.inputTokens + usage.outputTokens;
  const citedHosts = new Set(sources.map(hostOf).filter((h): h is string => !!h));
  const candidates = data.venues.slice(0, max + 1).map((c) => ({
    name: c.name.slice(0, 100),
    area: c.area.slice(0, 160),
    why: c.why.slice(0, 200),
    source_url: c.source_url.slice(0, 500),
  }));

  const verified: Venue[] = [];
  const unverified: Venue[] = [];
  for (const [i, c] of candidates.entries()) {
    if (i > 0) await sleep(1_100); // Nominatim: at most 1 request per second
    const r = await verify(c, opts.city, citedHosts);
    if ("venue" in r) verified.push(r.venue);
    else if ("unverified" in r) unverified.push(r.unverified);
    else console.warn(`venue rejected: ${c.name} (${r.reject})`);
  }

  // Map-verified first, then web-verified. Unverified candidates only fill in if needed, labeled as such.
  verified.sort((a, b) => Number(b.verifiedBy === "openstreetmap") - Number(a.verifiedBy === "openstreetmap"));
  const venues = [...verified, ...(verified.length >= 2 ? [] : unverified)].slice(0, max);
  return { venues, tokens };
}
