// Layer 1 for the Mentor. mentor_v1 tells the model to append
// [SAFETY:REAL_DISTRESS] when the user shows genuine personal distress.
// This module detects and strips the tag, and confirms it with Layer 2.
//
// Pure (classifier injected, no Firebase imports) so vitest can cover it —
// see debt-0021.
import type { SafetyClassification } from "@salvador/shared";

// Tolerates spacing/case drift and a tag cut off by maxOutputTokens: no
// fragment of it may reach the user, and a cut-off tag still counts.
const SAFETY_TAG = /\[\s*SAFETY\s*:[^\]]*(?:\]|$)/gi;

export interface MentorTagResult {
  content: string;
  distressSuspected: boolean;
}

export function stripMentorSafetyTag(raw: string): MentorTagResult {
  const content = raw.replace(SAFETY_TAG, "");
  return { content: content.trim(), distressSuspected: content !== raw };
}

export type MentorReplyDecision =
  | { kind: "reply"; content: string }
  | { kind: "distress" };

/**
 * Decides what to do with the model's raw reply. When it carries the tag,
 * Layer 2 confirms. S and D both resolve to distress: the Mentor has no
 * roleplay frame, so the FRAME_BREAK template would make no sense. Fails
 * closed when the classifier throws (CLAUDE.md §6 asymmetry).
 */
export async function resolveMentorReply(
  raw: string,
  classify: () => Promise<SafetyClassification>,
): Promise<MentorReplyDecision> {
  const { content, distressSuspected } = stripMentorSafetyTag(raw);
  if (!distressSuspected) return { kind: "reply", content };

  let classification: SafetyClassification;
  try {
    classification = await classify();
  } catch (err) {
    console.error("[SAFETY L1 mentor] Layer 2 failed — fail-closed to S", {
      error: err instanceof Error ? err.name : "unknown",
    });
    classification = "S";
  }
  if (classification !== "N" || content.length === 0) return { kind: "distress" };
  return { kind: "reply", content };
}
