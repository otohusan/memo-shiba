import {
  ArrowUp,
  Link2Off,
  MessageCircleMore,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import {
  isDetachedThread,
  type ThreadWithMessages,
  threadDisplayName,
} from "../domain/types";

interface ChatPanelProps {
  threads: ThreadWithMessages[];
  activeThread: ThreadWithMessages | null;
  streamedText: string;
  isStreaming: boolean;
  onSelectThread: (id: string) => void;
  onCreateWholeNoteThread: () => void;
  onDeleteThread: (id: string) => void;
  onSend: (content: string) => void;
  onStop: () => void;
}

export function ChatPanel({
  threads,
  activeThread,
  streamedText,
  isStreaming,
  onSelectThread,
  onCreateWholeNoteThread,
  onDeleteThread,
  onSend,
  onStop,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const messageListRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const messageList = messageListRef.current;
    if (messageList) {
      messageList.scrollTop = messageList.scrollHeight;
    }
  });

  const submit = () => {
    const content = draft.trim();
    if (!content || !activeThread || isStreaming) {
      return;
    }
    setDraft("");
    onSend(content);
  };

  return (
    <aside className="chat-panel">
      <div className="chat-panel-heading">
        <div>
          <span className="eyebrow">DIALOGUES</span>
          <h2>壁打ち</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          title="ノート全体との会話を始める"
          onClick={onCreateWholeNoteThread}
        >
          <Plus size={18} />
        </button>
      </div>

      <div className="thread-strip">
        {threads.map((thread) => (
          <button
            className={`thread-chip${thread.id === activeThread?.id ? " is-active" : ""}`}
            key={thread.id}
            type="button"
            onClick={() => onSelectThread(thread.id)}
          >
            {isDetachedThread(thread) && <Link2Off size={12} />}
            <span>{threadDisplayName(thread)}</span>
          </button>
        ))}
      </div>

      {!activeThread ? (
        <div className="chat-empty">
          <div className="chat-empty-icon">
            <MessageCircleMore size={24} strokeWidth={1.5} />
          </div>
          <h3>考えをもう一歩、先へ。</h3>
          <p>
            ノートの文章を選択するか、右上の＋からノート全体との会話を始められます。
          </p>
        </div>
      ) : (
        <>
          <div className="active-thread-bar">
            <div>
              {activeThread.quotedText ? (
                <>
                  <span>選択した文章</span>
                  <p>{activeThread.quotedText}</p>
                </>
              ) : (
                <>
                  <span>CONTEXT</span>
                  <p>ノート全体</p>
                </>
              )}
            </div>
            <button
              className="ghost-icon-button"
              type="button"
              title="この会話を削除"
              onClick={() => onDeleteThread(activeThread.id)}
            >
              <Trash2 size={15} />
            </button>
          </div>

          <div className="message-list" ref={messageListRef} aria-live="polite">
            {activeThread.messages.length === 0 && !streamedText && (
              <div className="conversation-starter">
                この箇所について、気になったことをそのまま書いてください。
              </div>
            )}
            {activeThread.messages.map((message) => (
              <div
                className={`message message-${message.role}`}
                key={message.id}
              >
                <span>{message.role === "user" ? "YOU" : "AI"}</span>
                <p>{message.content}</p>
                {message.status !== "complete" && (
                  <small>
                    {message.status === "cancelled"
                      ? "生成を中断しました"
                      : "生成中にエラーが発生しました"}
                  </small>
                )}
              </div>
            ))}
            {streamedText && (
              <div className="message message-assistant is-streaming">
                <span>AI</span>
                <p>{streamedText}</p>
              </div>
            )}
          </div>

          <div className="chat-composer">
            <textarea
              aria-label="AIへのメッセージ"
              value={draft}
              rows={3}
              placeholder="考えていることを入力…"
              disabled={isStreaming}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && event.metaKey) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <span className="composer-shortcut">⌘ Enterで送信</span>
            {isStreaming ? (
              <button
                className="send-button stop-button"
                type="button"
                title="生成を停止"
                onClick={onStop}
              >
                <Square size={13} fill="currentColor" />
              </button>
            ) : (
              <button
                className="send-button"
                type="button"
                title="送信"
                disabled={!draft.trim()}
                onClick={submit}
              >
                <ArrowUp size={17} />
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
