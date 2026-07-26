import { ChangeSet } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { mapAnchorsThroughChanges } from "./anchor";

const anchor = [{ threadId: "thread", from: 5, to: 10 }];

describe("mapAnchorsThroughChanges", () => {
  it("moves an anchor when text is inserted before it", () => {
    const changes = ChangeSet.of({ from: 0, insert: "abc" }, 20);
    expect(mapAnchorsThroughChanges(anchor, changes)).toEqual([
      { threadId: "thread", anchorStart: 8, anchorEnd: 13 },
    ]);
  });

  it("shrinks an anchor when part of it is deleted", () => {
    const changes = ChangeSet.of({ from: 7, to: 9 }, 20);
    expect(mapAnchorsThroughChanges(anchor, changes)).toEqual([
      { threadId: "thread", anchorStart: 5, anchorEnd: 8 },
    ]);
  });

  it("moves an anchor when text before it is deleted", () => {
    const changes = ChangeSet.of({ from: 1, to: 4 }, 20);
    expect(mapAnchorsThroughChanges(anchor, changes)).toEqual([
      { threadId: "thread", anchorStart: 2, anchorEnd: 7 },
    ]);
  });

  it("expands an anchor when text is inserted inside it", () => {
    const changes = ChangeSet.of({ from: 7, insert: "abc" }, 20);
    expect(mapAnchorsThroughChanges(anchor, changes)).toEqual([
      { threadId: "thread", anchorStart: 5, anchorEnd: 13 },
    ]);
  });

  it("keeps boundary insertions outside the anchor", () => {
    const changesAtStart = ChangeSet.of({ from: 5, insert: "abc" }, 20);
    expect(mapAnchorsThroughChanges(anchor, changesAtStart)).toEqual([
      { threadId: "thread", anchorStart: 8, anchorEnd: 13 },
    ]);

    const changesAtEnd = ChangeSet.of({ from: 10, insert: "abc" }, 20);
    expect(mapAnchorsThroughChanges(anchor, changesAtEnd)).toEqual([
      { threadId: "thread", anchorStart: 5, anchorEnd: 10 },
    ]);
  });

  it("detaches an anchor when its whole range is deleted", () => {
    const changes = ChangeSet.of({ from: 5, to: 10 }, 20);
    expect(mapAnchorsThroughChanges(anchor, changes)).toEqual([
      { threadId: "thread", anchorStart: null, anchorEnd: null },
    ]);
  });

  it("handles Japanese text and emoji as CodeMirror positions", () => {
    const text = "序章🐕読書メモ";
    const changes = ChangeSet.of({ from: 0, insert: "新" }, text.length);
    expect(
      mapAnchorsThroughChanges(
        [{ threadId: "thread", from: 2, to: text.length }],
        changes,
      ),
    ).toEqual([
      {
        threadId: "thread",
        anchorStart: 3,
        anchorEnd: text.length + 1,
      },
    ]);
  });

  it("maps overlapping anchors independently", () => {
    const changes = ChangeSet.of({ from: 8, insert: "追記" }, 20);
    expect(
      mapAnchorsThroughChanges(
        [
          { threadId: "first", from: 5, to: 10 },
          { threadId: "second", from: 7, to: 12 },
        ],
        changes,
      ),
    ).toEqual([
      { threadId: "first", anchorStart: 5, anchorEnd: 12 },
      { threadId: "second", anchorStart: 7, anchorEnd: 14 },
    ]);
  });
});
