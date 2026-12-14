// People and groups in the end-to-end test world. Names follow the roadmap mockups.

export const E2E_PASSWORD = "e2e-password-123";

export type PersonKey = "kyle" | "ana" | "paolo" | "mika" | "rafa" | "fourth" | "admin";
export type GroupKey = "film" | "pickleball" | "startups" | "runners";

export const PEOPLE: { key: PersonKey; name: string; email: string; interests: string[]; bio: string }[] = [
  { key: "kyle", name: "Kyle", email: "e2e-kyle@hostless.test", interests: ["photography", "film", "pickleball", "hiking"], bio: "Shoots on a Pentax K1000" },
  { key: "ana", name: "Ana", email: "e2e-ana@hostless.test", interests: ["photography", "film", "coffee"], bio: "Film nerd, coffee first" },
  { key: "paolo", name: "Paolo", email: "e2e-paolo@hostless.test", interests: ["photography", "film", "pickleball"], bio: "Weekend street shooter" },
  { key: "mika", name: "Mika", email: "e2e-mika@hostless.test", interests: ["photography", "hiking", "startups"], bio: "Trails and startups" },
  { key: "rafa", name: "Rafa", email: "e2e-rafa@hostless.test", interests: ["hiking", "startups", "pickleball"], bio: "Always up for Pinatubo" },
  { key: "fourth", name: "Fourth", email: "e2e-fourth@hostless.test", interests: ["pickleball", "coffee"], bio: "Doubles, any day" },
  { key: "admin", name: "Admin", email: "e2e-admin@hostless.test", interests: ["coffee", "books"], bio: "Hostless team" },
];

export const GROUPS: { key: GroupKey; name: string; interests: string[]; description: string; members: PersonKey[] }[] = [
  { key: "film", name: "Film Club", interests: ["photography", "film"], description: "Film photography walks around Angeles.", members: ["ana", "kyle", "paolo", "mika"] },
  { key: "pickleball", name: "Pickleball Group", interests: ["pickleball"], description: "Doubles every weekend.", members: ["fourth", "kyle", "rafa", "ana", "paolo"] },
  { key: "startups", name: "Startups Angeles", interests: ["startups", "hiking"], description: "Builders who like the outdoors.", members: ["mika", "rafa", "kyle"] },
  { key: "runners", name: "Night Runners", interests: ["running"], description: "Easy runs after work.", members: ["kyle", "paolo"] },
];

export type World = {
  people: Record<string, { id: string; email: string; name: string }>;
  groups: Record<string, { id: string; name: string }>;
};
