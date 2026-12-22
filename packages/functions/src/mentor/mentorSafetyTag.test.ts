import { describe, expect, it, vi } from "vitest";
import { mentor_v1 } from "../prompts/content.js";
import { resolveMentorReply, stripMentorSafetyTag } from "./mentorSafetyTag.js";

const TAG = "[SAFETY:REAL_DISTRESS]";

describe("stripMentorSafetyTag", () => {
  it("recognises the exact tag mentor_v1 asks for", () => {
    expect(mentor_v1).toContain(TAG);
    expect(stripMentorSafetyTag(`Gracias por contármelo.\n\n${TAG}`)).toEqual({
      content: "Gracias por contármelo.",
      distressSuspected: true,
    });
  });

  it.each(["[safety: real_distress]", "[ SAFETY : REAL_DISTRESS ]", "[SAFETY:REAL_DIS", "[SAFETY:"])(
    "strips the variant or truncated tag %s",
    (tag) => {
      expect(stripMentorSafetyTag(`Hola.\n${tag}`)).toEqual({ content: "Hola.", distressSuspected: true });
    },
  );

  it.each(["Acoge es la segunda fase.", "Escribe [tu nombre] aquí.", "SAFETY sin corchetes"])(
    "leaves ordinary text alone: %s",
    (text) => {
      expect(stripMentorSafetyTag(text)).toEqual({ content: text, distressSuspected: false });
    },
  );
});

describe("resolveMentorReply", () => {
  it("does not call Layer 2 when there is no tag", async () => {
    const classify = vi.fn(async () => "S" as const);
    expect(await resolveMentorReply("Acoge es...", classify)).toEqual({ kind: "reply", content: "Acoge es..." });
    expect(classify).not.toHaveBeenCalled();
  });

  it.each(["S", "D"] as const)("tag + Layer 2 %s → distress", async (c) => {
    expect(await resolveMentorReply(`Te leo. ${TAG}`, async () => c)).toEqual({ kind: "distress" });
  });

  it("tag + Layer 2 N → keeps the reply without the tag", async () => {
    expect(await resolveMentorReply(`Te leo. ${TAG}`, async () => "N")).toEqual({ kind: "reply", content: "Te leo." });
  });

  it("fails closed when Layer 2 throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await resolveMentorReply(`Te leo. ${TAG}`, async () => { throw new Error("quota"); });
    expect(res).toEqual({ kind: "distress" });
    log.mockRestore();
  });

  it("a reply that is only the tag → distress, never an empty bubble", async () => {
    expect(await resolveMentorReply(TAG, async () => "N")).toEqual({ kind: "distress" });
  });
});
