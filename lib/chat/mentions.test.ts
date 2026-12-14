import { describe, expect, it } from "vitest";
import { findMentions, mentionQuery, splitMentions } from "./mentions";

const members = [
  { id: "a", name: "Ana" },
  { id: "ac", name: "Ana Cruz" },
  { id: "j", name: "Jun Lacson" },
  { id: "h", name: "Host" },
];

describe("findMentions", () => {
  it("finds @Host and members by full name, longest name first", () => {
    expect(findMentions("@Host can you plan something with @Ana Cruz?", members)).toEqual({ host: true, userIds: ["ac"] });
    expect(findMentions("thanks @ana and @Jun Lacson!", members)).toEqual({ host: false, userIds: ["j", "a"] });
  });

  it("ignores emails, partial words and a member named Host", () => {
    expect(findMentions("mail me at x@host.com or ana@Ana.com", members)).toEqual({ host: false, userIds: [] });
    expect(findMentions("@Anabel hi", members).userIds).toEqual([]);
    expect(findMentions("the host is great", members).host).toBe(false);
  });
});

describe("splitMentions", () => {
  it("marks mentions for highlighting", () => {
    expect(splitMentions("hi @host and @Ana Cruz.", members)).toEqual([
      { text: "hi " },
      { text: "@host", mention: "host" },
      { text: " and " },
      { text: "@Ana Cruz", mention: "ac" },
      { text: "." },
    ]);
    expect(splitMentions("no mentions", members)).toEqual([{ text: "no mentions" }]);
  });
});

describe("mentionQuery", () => {
  it("returns the @word at the caret", () => {
    expect(mentionQuery("hey @Ju", 7)).toEqual({ start: 4, query: "Ju" });
    expect(mentionQuery("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionQuery("mail x@y", 8)).toBeNull();
    expect(mentionQuery("hey @Jun ", 9)).toBeNull();
  });
});
