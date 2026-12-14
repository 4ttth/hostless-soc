import type { CSSProperties } from "react";

export type OrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "planning"
  | "guarding"
  | "posting"
  | "welcoming"
  | "privacy";

export type OrbMote = { id: string; hue: string; you?: boolean };

/**
 * The AI host as a living light. Colour and tempo encode what it is doing; members orbit as
 * fireflies. Increment `pulse` to send one ripple; set `flareId` to make a member's mote flare
 * and drift toward the host. Purely presentational: the label carries the meaning for assistive
 * tech and for reduced motion.
 */
export function HostOrb({
  state = "idle",
  size,
  motes = [],
  pulse = 0,
  flareId = null,
  label,
  halo = true,
  still = false,
  rings = true,
  className = "",
}: {
  state?: OrbState;
  /** Diameter of the whole stage in px. With motes, the orb itself takes the inner 58%. */
  size: number;
  motes?: OrbMote[];
  pulse?: number;
  flareId?: string | null;
  label?: string;
  halo?: boolean;
  /** No ambient motion (small inline orbs). */
  still?: boolean;
  /** Faint orbit rings under the motes. */
  rings?: boolean;
  className?: string;
}) {
  const withMotes = motes.length > 0;
  const body = withMotes ? size * 0.58 : size;
  const inset = (size - body) / 2;
  const moteSize = Math.max(6, Math.round(size * 0.034));

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="orb"
        data-state={state}
        data-still={still}
        style={{ "--size": `${body}px`, left: inset, top: inset } as CSSProperties}
      >
        {halo && <span className="orb-halo" />}
        <span className="orb-core">
          <span className="orb-blob b1" />
          <span className="orb-blob b2" />
          <span className="orb-blob b3" />
        </span>
        <span className="orb-sheen" />
        {pulse > 0 && (
          <span key={pulse} className="contents">
            <span className="orb-ripple" />
            <span className="orb-ripple r2" />
          </span>
        )}
      </span>
      {withMotes && rings &&
        [0.86, 0.94].map((d) => (
          <span
            key={d}
            className="orb-orbit"
            style={{ width: size * d, height: size * d, left: (size * (1 - d)) / 2, top: (size * (1 - d)) / 2 }}
          />
        ))}
      {withMotes && (
        <span className="mote-track">
          {motes.map((m, i) => {
            const ring = i % 2 === 0 ? 0.43 : 0.47;
            return (
              <span
                key={m.id}
                className="mote"
                data-flare={flareId === m.id}
                data-you={m.you ?? false}
                style={
                  {
                    "--hue": m.hue,
                    "--angle": `${(i * 360) / motes.length + 17}deg`,
                    "--radius": `${size * ring}px`,
                    "--mote": `${moteSize}px`,
                  } as CSSProperties
                }
              />
            );
          })}
        </span>
      )}
    </span>
  );
}
