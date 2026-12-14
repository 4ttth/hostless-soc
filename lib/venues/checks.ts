// Pure venue safety checks (unit-tested). A meetup venue must be a real public business or
// place, never a home, and any link we render must really be Google Maps.

/**
 * OpenStreetMap categories that are real public venues. Anything else (buildings, houses,
 * streets, places, residential land) is rejected: a meetup is never at someone's address.
 */
const OSM_VENUE_CATEGORIES = new Set(["amenity", "shop", "leisure", "tourism", "natural", "historic", "sport", "craft"]);
const OSM_NEVER = new Set(["house", "residential", "apartments", "detached", "dormitory", "terrace", "bungalow", "hut", "yes"]);

export function isPublicOsmPlace(category: string, type: string): boolean {
  if (OSM_NEVER.has(type)) return false;
  if (category === "boundary") return type === "national_park" || type === "protected_area";
  return OSM_VENUE_CATEGORIES.has(category);
}

/** Free map link (no API): a Google Maps search for the venue. */
export function mapsSearchUrl(name: string, address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}`)}`;
}

const GENERIC = new Set(["the", "and", "cafe", "café", "coffee", "shop", "restaurant", "resto", "bar", "city", "park"]);

function tokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !GENERIC.has(t));
}

/** Does the place Google found plausibly match the venue the web search named? */
export function namesMatch(searched: string, found: string): boolean {
  const a = tokens(searched);
  const b = new Set(tokens(found));
  if (a.length === 0) return searched.trim().toLowerCase() === found.trim().toLowerCase();
  return a.some((t) => b.has(t));
}

const MAPS_HOSTS = new Set(["maps.google.com", "www.google.com", "google.com", "maps.app.goo.gl"]);

/** Only render links that are genuinely Google Maps over HTTPS. */
export function safeMapsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !MAPS_HOSTS.has(u.hostname)) return null;
    if (u.hostname.endsWith("google.com") && u.hostname !== "maps.google.com" && !u.pathname.startsWith("/maps")) return null;
    return u.toString();
  } catch {
    return null;
  }
}
