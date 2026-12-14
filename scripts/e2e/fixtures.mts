// Scenario fixtures for the end-to-end tests: each sets up server state for one flow and returns ids.
// Features add theirs here. Arguments come from the test as JSON.

export type Fixture = (args: Record<string, unknown>) => Promise<unknown>;

export const FIXTURES: Record<string, Fixture> = {};
