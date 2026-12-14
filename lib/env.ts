// Fail loudly on missing config instead of making half-configured calls.
// On Workers, secrets and vars reach process.env through the nodejs_compat flag.

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  agentTickSecret: () => required("AGENT_TICK_SECRET", process.env.AGENT_TICK_SECRET),
};
