import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GROUP_VOICE, recordedTakes, SIGNUP_VOICE, voiceClip, type VoiceScript } from "./host-voice";

const scripts: [string, VoiceScript][] = [
  ["sign-up", SIGNUP_VOICE],
  ["start a group", GROUP_VOICE],
];

describe.each(scripts)("%s voice", (_, script) => {
  it("has a clip for every recorded take", () => {
    for (const step of Object.keys(script.lines)) {
      for (const take of recordedTakes(script, step)) {
        expect(existsSync(join("public", voiceClip(script, step, take))), `${step}-${take}`).toBe(true);
      }
    }
  });

  it("only lists real steps and takes as missing", () => {
    for (const id of script.missing ?? []) {
      const [, step, take] = id.match(/^(.+)-([123])$/) ?? [];
      expect(Object.hasOwn(script.lines, step ?? ""), id).toBe(true);
      expect(take, id).toBeDefined();
    }
  });
});

describe("recordedTakes", () => {
  it("skips missing takes and unknown steps", () => {
    expect(recordedTakes(GROUP_VOICE, "setup")).toEqual([2, 3]);
    expect(recordedTakes(GROUP_VOICE, "review")).toEqual([]);
    expect(recordedTakes(SIGNUP_VOICE, "intro")).toEqual([1, 2, 3]);
    expect(recordedTakes(SIGNUP_VOICE, "nope")).toEqual([]);
  });
});
