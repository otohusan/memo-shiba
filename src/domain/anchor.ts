import { type ChangeDesc, MapMode } from "@codemirror/state";
import type { AnchorUpdate, ChatThread } from "./types";

export interface AnchorRange {
  threadId: string;
  from: number;
  to: number;
}

export function attachedAnchors(threads: readonly ChatThread[]): AnchorRange[] {
  return threads.flatMap((thread) => {
    if (thread.anchorStart === null || thread.anchorEnd === null) {
      return [];
    }

    return [
      {
        threadId: thread.id,
        from: thread.anchorStart,
        to: thread.anchorEnd,
      },
    ];
  });
}

export function mapAnchorsThroughChanges(
  anchors: readonly AnchorRange[],
  changes: ChangeDesc,
): AnchorUpdate[] {
  return anchors.map((anchor) => {
    const mappedStart = changes.mapPos(anchor.from, 1, MapMode.TrackAfter);
    const mappedEnd = changes.mapPos(anchor.to, -1, MapMode.TrackBefore);

    if (
      mappedStart === null ||
      mappedEnd === null ||
      mappedEnd <= mappedStart ||
      changes.touchesRange(anchor.from, anchor.to) === "cover"
    ) {
      return {
        threadId: anchor.threadId,
        anchorStart: null,
        anchorEnd: null,
      };
    }

    return {
      threadId: anchor.threadId,
      anchorStart: mappedStart,
      anchorEnd: mappedEnd,
    };
  });
}

export function normalizeAnchor(
  from: number,
  to: number,
  documentLength: number,
): { from: number; to: number } | null {
  const normalizedFrom = Math.max(0, Math.min(from, documentLength));
  const normalizedTo = Math.max(0, Math.min(to, documentLength));
  if (normalizedTo <= normalizedFrom) {
    return null;
  }
  return { from: normalizedFrom, to: normalizedTo };
}
