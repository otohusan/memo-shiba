import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ThreadWithMessages } from "../domain/types";
import { ChatPanel } from "./ChatPanel";

const thread: ThreadWithMessages = {
  id: "thread",
  notebookId: "notebook",
  quotedText: null,
  anchorStart: null,
  anchorEnd: null,
  createdAt: "2026-07-26T00:00:00.000Z",
  updatedAt: "2026-07-26T00:00:00.000Z",
  messages: [],
};

describe("ChatPanel keyboard shortcuts", () => {
  it("sends only with Command+Enter", () => {
    const onSend = vi.fn();
    render(
      <ChatPanel
        threads={[thread]}
        activeThread={thread}
        streamedText=""
        isStreaming={false}
        onSelectThread={vi.fn()}
        onCreateWholeNoteThread={vi.fn()}
        onDeleteThread={vi.fn()}
        onSend={onSend}
        onStop={vi.fn()}
      />,
    );

    const input = screen.getByRole("textbox", { name: "AIへのメッセージ" });
    fireEvent.change(input, { target: { value: "考えを深掘りして" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter", metaKey: true });
    expect(onSend).toHaveBeenCalledOnce();
    expect(onSend).toHaveBeenCalledWith("考えを深掘りして");
  });
});
