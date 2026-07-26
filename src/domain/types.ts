export type Id = string;

export interface Book {
  id: Id;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface Notebook {
  id: Id;
  bookId: Id;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatThread {
  id: Id;
  notebookId: Id;
  quotedText: string | null;
  anchorStart: number | null;
  anchorEnd: number | null;
  createdAt: string;
  updatedAt: string;
}

export type MessageRole = "user" | "assistant";
export type MessageStatus = "complete" | "cancelled" | "error";

export interface ChatMessage {
  id: Id;
  threadId: Id;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  createdAt: string;
}

export type ApiStyle = "responses" | "chat_completions";

export interface AIConnection {
  baseUrl: string;
  model: string;
  apiStyle: ApiStyle;
  credentialKey: string | null;
  hasApiKey: boolean;
}

export interface ThreadWithMessages extends ChatThread {
  messages: ChatMessage[];
}

export interface AnchorUpdate {
  threadId: Id;
  anchorStart: number | null;
  anchorEnd: number | null;
}

export interface ChatContext {
  requestId: string;
  model: string;
  baseUrl: string;
  apiStyle: ApiStyle;
  credentialKey: string | null;
  notebook: string;
  quotedText: string | null;
  messages: Array<Pick<ChatMessage, "role" | "content">>;
}

export type AIStreamEvent =
  | { event: "delta"; data: string }
  | { event: "done"; data: null }
  | { event: "cancelled"; data: null }
  | { event: "error"; data: string };

export function createId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function threadDisplayName(thread: ThreadWithMessages): string {
  const source =
    thread.quotedText ??
    thread.messages.find((message) => message.role === "user")?.content ??
    "ノート全体との会話";
  const compact = source.replace(/\s+/g, " ").trim();
  return compact.length > 42 ? `${compact.slice(0, 42)}…` : compact;
}

export function isDetachedThread(thread: ChatThread): boolean {
  return (
    thread.quotedText !== null &&
    thread.anchorStart === null &&
    thread.anchorEnd === null
  );
}
