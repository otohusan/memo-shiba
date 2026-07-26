import {
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  LoaderCircle,
  MessageCircleMore,
  MoreHorizontal,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import { ConfirmDialog, CreateBookDialog } from "./components/AppDialogs";
import { ChatPanel } from "./components/ChatPanel";
import { LibrarySidebar } from "./components/LibrarySidebar";
import {
  MarkdownEditor,
  type TextSelection,
} from "./components/MarkdownEditor";
import { MarkdownPreview } from "./components/MarkdownPreview";
import { SettingsDialog } from "./components/SettingsDialog";
import { attachedAnchors } from "./domain/anchor";
import type {
  AIConnection,
  AnchorUpdate,
  Book,
  Notebook,
  ThreadWithMessages,
} from "./domain/types";
import { createId } from "./domain/types";
import {
  cancelAIResponse,
  loadAIConnection,
  removeApiKey,
  saveAIConnection,
  streamAIResponse,
  testAIConnection,
} from "./services/ai";
import { getRepository } from "./services/repository";

type SaveState = "saved" | "dirty" | "saving" | "error";
type EditorMode = "edit" | "preview";
type DeleteTarget =
  | { kind: "book"; id: string }
  | { kind: "thread"; id: string }
  | null;

const repository = getRepository();

function sortThreads(threads: ThreadWithMessages[]): ThreadWithMessages[] {
  return [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export default function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [threads, setThreads] = useState<ThreadWithMessages[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>("edit");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [ready, setReady] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createBookOpen, setCreateBookOpen] = useState(false);
  const [creatingBook, setCreatingBook] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);
  const [connection, setConnection] = useState<AIConnection>({
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.6-sol",
    apiStyle: "responses",
    credentialKey: null,
    hasApiKey: false,
  });
  const [streamedText, setStreamedText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notebookRef = useRef<Notebook | null>(null);
  const pendingAnchorsRef = useRef(new Map<string, AnchorUpdate>());
  const saveRevisionRef = useRef(0);
  const activeRequestRef = useRef<string | null>(null);
  const stopRequestedRef = useRef(false);

  const selectedBook = books.find((book) => book.id === selectedBookId) ?? null;
  const activeThread =
    threads.find((thread) => thread.id === activeThreadId) ?? null;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const persistNotebook = useCallback(async () => {
    const current = notebookRef.current;
    if (!current) {
      return true;
    }
    const revision = saveRevisionRef.current;
    const anchors = [...pendingAnchorsRef.current.values()];
    setSaveState("saving");
    try {
      const saved = await repository.saveNotebook(
        current.id,
        current.content,
        anchors,
      );
      for (const anchor of anchors) {
        pendingAnchorsRef.current.delete(anchor.threadId);
      }
      if (
        notebookRef.current?.id === saved.id &&
        saveRevisionRef.current === revision
      ) {
        notebookRef.current = {
          ...saved,
          content: current.content,
        };
        setNotebook(notebookRef.current);
        setSaveState("saved");
      } else {
        setSaveState("dirty");
      }
      return true;
    } catch (error) {
      console.error(error);
      setSaveState("error");
      showToast("ノートを保存できませんでした。");
      return false;
    }
  }, [showToast]);

  const openBook = useCallback(
    async (bookId: string) => {
      if (notebookRef.current && saveState !== "saved") {
        if (!(await persistNotebook())) {
          return;
        }
      }
      setSelectedBookId(bookId);
      setSelection(null);
      setActiveThreadId(null);
      setEditorMode("edit");
      const [nextNotebook, nextThreads] = await Promise.all([
        repository.getNotebook(bookId),
        repository
          .getNotebook(bookId)
          .then((item) => repository.listThreads(item.id)),
      ]);
      notebookRef.current = nextNotebook;
      pendingAnchorsRef.current.clear();
      setNotebook(nextNotebook);
      setThreads(nextThreads);
      setSaveState("saved");
    },
    [persistNotebook, saveState],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await repository.initialize();
        const [loadedBooks, loadedConnection] = await Promise.all([
          repository.listBooks(),
          loadAIConnection(repository),
        ]);
        if (cancelled) {
          return;
        }
        setBooks(loadedBooks);
        setConnection(loadedConnection);
        if (loadedBooks[0]) {
          const initialNotebook = await repository.getNotebook(
            loadedBooks[0].id,
          );
          const initialThreads = await repository.listThreads(
            initialNotebook.id,
          );
          if (!cancelled) {
            setSelectedBookId(loadedBooks[0].id);
            notebookRef.current = initialNotebook;
            setNotebook(initialNotebook);
            setThreads(initialThreads);
          }
        }
      } catch (error) {
        console.error(error);
        setFatalError(String(error));
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (saveState !== "dirty") {
      return;
    }
    const timer = window.setTimeout(() => void persistNotebook(), 700);
    return () => window.clearTimeout(timer);
  }, [persistNotebook, saveState]);

  const handleEditorChange = (
    content: string,
    anchorUpdates: AnchorUpdate[],
  ) => {
    setNotebook((current) => {
      if (!current) {
        return current;
      }
      const next = { ...current, content };
      notebookRef.current = next;
      return next;
    });
    if (anchorUpdates.length > 0) {
      for (const update of anchorUpdates) {
        pendingAnchorsRef.current.set(update.threadId, update);
      }
      setThreads((current) =>
        current.map((thread) => {
          const update = anchorUpdates.find(
            (candidate) => candidate.threadId === thread.id,
          );
          return update
            ? {
                ...thread,
                anchorStart: update.anchorStart,
                anchorEnd: update.anchorEnd,
              }
            : thread;
        }),
      );
    }
    saveRevisionRef.current += 1;
    setSaveState("dirty");
  };

  const createThread = async (
    selected: TextSelection | null,
  ): Promise<ThreadWithMessages | null> => {
    if (!notebook) {
      return null;
    }
    const thread = await repository.createThread(
      notebook.id,
      selected
        ? {
            quotedText: selected.text,
            anchorStart: selected.from,
            anchorEnd: selected.to,
          }
        : null,
    );
    setThreads((current) => [thread, ...current]);
    setActiveThreadId(thread.id);
    setSelection(null);
    return thread;
  };

  const createBook = async (title: string): Promise<boolean> => {
    setCreatingBook(true);
    try {
      if (
        notebookRef.current &&
        saveState !== "saved" &&
        !(await persistNotebook())
      ) {
        return false;
      }
      const { book, notebook: createdNotebook } =
        await repository.createBook(title);
      setBooks((current) => [book, ...current]);
      setSelectedBookId(book.id);
      notebookRef.current = createdNotebook;
      pendingAnchorsRef.current.clear();
      setNotebook(createdNotebook);
      setThreads([]);
      setActiveThreadId(null);
      setSaveState("saved");
      setCreateBookOpen(false);
      return true;
    } catch (error) {
      console.error(error);
      showToast(`本を登録できませんでした: ${String(error)}`);
      return false;
    } finally {
      setCreatingBook(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      if (deleteTarget.kind === "thread") {
        await repository.deleteThread(deleteTarget.id);
        setThreads((current) =>
          current.filter((thread) => thread.id !== deleteTarget.id),
        );
        setActiveThreadId(null);
      } else {
        if (
          notebookRef.current &&
          saveState !== "saved" &&
          !(await persistNotebook())
        ) {
          return;
        }
        await repository.deleteBook(deleteTarget.id);
        const remaining = books.filter((book) => book.id !== deleteTarget.id);
        setBooks(remaining);
        setSelectedBookId(null);
        notebookRef.current = null;
        setNotebook(null);
        setThreads([]);
        setActiveThreadId(null);
        if (remaining[0]) {
          await openBook(remaining[0].id);
        }
      }
      setDeleteTarget(null);
    } catch (error) {
      console.error(error);
      showToast(`削除できませんでした: ${String(error)}`);
    } finally {
      setDeleting(false);
    }
  };

  const handleSend = async (content: string) => {
    if (!activeThread || !notebook || isStreaming) {
      return;
    }
    const threadId = activeThread.id;
    const userMessage = await repository.addMessage(threadId, "user", content);
    const messages = [...activeThread.messages, userMessage];
    const updatedAt = userMessage.createdAt;
    setThreads((current) =>
      sortThreads(
        current.map((thread) =>
          thread.id === threadId ? { ...thread, messages, updatedAt } : thread,
        ),
      ),
    );

    const requestId = createId();
    activeRequestRef.current = requestId;
    stopRequestedRef.current = false;
    setStreamedText("");
    setIsStreaming(true);
    let buffer = "";
    let streamError: string | null = null;

    try {
      await streamAIResponse(
        {
          requestId,
          baseUrl: connection.baseUrl,
          model: connection.model,
          apiStyle: connection.apiStyle,
          credentialKey: connection.credentialKey,
          notebook: notebook.content,
          quotedText: activeThread.quotedText,
          messages: messages.map(({ role, content: messageContent }) => ({
            role,
            content: messageContent,
          })),
        },
        (event) => {
          if (event.event === "delta") {
            buffer += event.data;
            setStreamedText(buffer);
          } else if (event.event === "error") {
            streamError = event.data;
          }
        },
      );
      if (buffer) {
        const status = stopRequestedRef.current
          ? "cancelled"
          : streamError
            ? "error"
            : "complete";
        const assistantMessage = await repository.addMessage(
          threadId,
          "assistant",
          buffer,
          status,
        );
        setThreads((current) =>
          sortThreads(
            current.map((thread) =>
              thread.id === threadId
                ? {
                    ...thread,
                    messages: [...thread.messages, assistantMessage],
                    updatedAt: assistantMessage.createdAt,
                  }
                : thread,
            ),
          ),
        );
      }
      if (streamError) {
        showToast(streamError);
      }
    } catch (error) {
      console.error(error);
      showToast(`AIとの通信に失敗しました: ${String(error)}`);
      if (buffer) {
        const assistantMessage = await repository.addMessage(
          threadId,
          "assistant",
          buffer,
          "error",
        );
        setThreads((current) =>
          current.map((thread) =>
            thread.id === threadId
              ? {
                  ...thread,
                  messages: [...thread.messages, assistantMessage],
                }
              : thread,
          ),
        );
      }
    } finally {
      activeRequestRef.current = null;
      setStreamedText("");
      setIsStreaming(false);
    }
  };

  if (!ready) {
    return (
      <main className="boot-screen">
        <div className="boot-mark">犬</div>
        <LoaderCircle className="spin" size={18} />
        <span>ノートをひらいています</span>
      </main>
    );
  }

  if (fatalError) {
    return (
      <main className="fatal-screen">
        <h1>memo-shibaを起動できませんでした</h1>
        <p>{fatalError}</p>
        <button type="button" onClick={() => window.location.reload()}>
          もう一度試す
        </button>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <LibrarySidebar
        books={books}
        selectedBookId={selectedBookId}
        onSelectBook={(id) => void openBook(id)}
        onCreateBook={() => setCreateBookOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <section className="notebook-pane">
        {!selectedBook || !notebook ? (
          <div className="welcome-state">
            <div className="welcome-emblem">
              <BookOpen size={28} strokeWidth={1.4} />
            </div>
            <span className="eyebrow">YOUR READING ATELIER</span>
            <h1>本を読み、考えを育てる。</h1>
            <p>
              最初の本を登録して、気づきや問いを一冊のノートに綴りましょう。
            </p>
            <button
              className="primary-button"
              type="button"
              onClick={() => setCreateBookOpen(true)}
            >
              <Plus size={16} />
              最初の本を登録
            </button>
          </div>
        ) : (
          <>
            <header className="notebook-header">
              <div className="book-title-wrap">
                <span className="eyebrow">CURRENT BOOK</span>
                <input
                  className="book-title-input"
                  aria-label="本のタイトル"
                  value={selectedBook.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    setBooks((current) =>
                      current.map((book) =>
                        book.id === selectedBook.id ? { ...book, title } : book,
                      ),
                    );
                  }}
                  onBlur={(event) => {
                    const title = event.target.value.trim();
                    if (title) {
                      void repository
                        .updateBook(selectedBook.id, title)
                        .then((book) =>
                          setBooks((current) =>
                            current.map((item) =>
                              item.id === book.id ? book : item,
                            ),
                          ),
                        );
                    }
                  }}
                />
              </div>

              <div className="notebook-actions">
                <div className={`save-status is-${saveState}`}>
                  {saveState === "saving" ? (
                    <LoaderCircle className="spin" size={13} />
                  ) : (
                    <Check size={13} />
                  )}
                  {saveState === "saved"
                    ? "保存済み"
                    : saveState === "saving"
                      ? "保存中"
                      : saveState === "error"
                        ? "保存失敗"
                        : "未保存"}
                </div>
                <div className="mode-switch">
                  <button
                    className={editorMode === "edit" ? "is-active" : ""}
                    type="button"
                    onClick={() => setEditorMode("edit")}
                  >
                    <PenLine size={14} />
                    編集
                  </button>
                  <button
                    className={editorMode === "preview" ? "is-active" : ""}
                    type="button"
                    onClick={() => setEditorMode("preview")}
                  >
                    <Eye size={14} />
                    プレビュー
                  </button>
                </div>
                <div className="book-menu">
                  <button
                    className="icon-button"
                    type="button"
                    title="本を削除"
                    onClick={() =>
                      setDeleteTarget({ kind: "book", id: selectedBook.id })
                    }
                  >
                    <MoreHorizontal size={18} />
                  </button>
                  <div className="book-menu-hint">
                    <Trash2 size={13} />
                    削除
                  </div>
                </div>
              </div>
            </header>

            {selection && editorMode === "edit" && (
              <div className="selection-toolbar">
                <span>
                  “{selection.text.replace(/\s+/g, " ").slice(0, 46)}
                  {selection.text.length > 46 ? "…" : ""}”
                </span>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void createThread(selection)}
                >
                  <MessageCircleMore size={15} />
                  この箇所で壁打ち
                </button>
              </div>
            )}

            <div className="notebook-workspace">
              {editorMode === "edit" ? (
                <MarkdownEditor
                  key={notebook.id}
                  value={notebook.content}
                  anchors={attachedAnchors(threads)}
                  activeThreadId={activeThreadId}
                  onChange={handleEditorChange}
                  onSelectionChange={setSelection}
                  onOpenThread={setActiveThreadId}
                />
              ) : (
                <MarkdownPreview content={notebook.content} />
              )}
            </div>

            <footer className="notebook-footer">
              <span>{notebook.content.length.toLocaleString()} characters</span>
              <span>
                Markdown
                <ChevronDown size={12} />
              </span>
            </footer>
          </>
        )}
      </section>

      <ChatPanel
        threads={threads}
        activeThread={activeThread}
        streamedText={streamedText}
        isStreaming={isStreaming}
        onSelectThread={setActiveThreadId}
        onCreateWholeNoteThread={() => void createThread(null)}
        onDeleteThread={(id) => setDeleteTarget({ kind: "thread", id })}
        onSend={(content) => void handleSend(content)}
        onStop={() => {
          if (activeRequestRef.current) {
            stopRequestedRef.current = true;
            void cancelAIResponse(activeRequestRef.current);
          }
        }}
      />

      <SettingsDialog
        open={settingsOpen}
        connection={connection}
        onClose={() => setSettingsOpen(false)}
        onSave={async (draft, apiKey) => {
          const saved = await saveAIConnection(
            repository,
            draft,
            apiKey.trim(),
          );
          setConnection(saved);
        }}
        onRemoveApiKey={async () => {
          const saved = await removeApiKey(repository, connection);
          setConnection(saved);
        }}
        onTest={testAIConnection}
      />

      <CreateBookDialog
        open={createBookOpen}
        busy={creatingBook}
        onClose={() => setCreateBookOpen(false)}
        onCreate={createBook}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        busy={deleting}
        title={deleteTarget?.kind === "book" ? "本を削除" : "会話を削除"}
        description={
          deleteTarget?.kind === "book"
            ? "この本とノート、すべての会話を削除します。この操作は取り消せません。"
            : "この会話とメッセージ履歴を削除します。この操作は取り消せません。"
        }
        confirmLabel="削除する"
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
