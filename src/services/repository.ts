import type {
  AIConnection,
  AnchorUpdate,
  Book,
  ChatMessage,
  MessageRole,
  MessageStatus,
  Notebook,
  ThreadWithMessages,
} from "../domain/types";
import { MemoryRepository } from "./memoryRepository";
import { SqliteRepository } from "./sqliteRepository";

export interface Repository {
  initialize(): Promise<void>;
  listBooks(): Promise<Book[]>;
  createBook(title: string): Promise<{ book: Book; notebook: Notebook }>;
  updateBook(id: string, title: string): Promise<Book>;
  deleteBook(id: string): Promise<void>;
  getNotebook(bookId: string): Promise<Notebook>;
  saveNotebook(
    notebookId: string,
    content: string,
    anchors: AnchorUpdate[],
  ): Promise<Notebook>;
  listThreads(notebookId: string): Promise<ThreadWithMessages[]>;
  createThread(
    notebookId: string,
    selection: {
      quotedText: string;
      anchorStart: number;
      anchorEnd: number;
    } | null,
  ): Promise<ThreadWithMessages>;
  deleteThread(id: string): Promise<void>;
  addMessage(
    threadId: string,
    role: MessageRole,
    content: string,
    status?: MessageStatus,
  ): Promise<ChatMessage>;
  getAIConnection(): Promise<AIConnection>;
  saveAIConnection(connection: AIConnection): Promise<AIConnection>;
}

let repository: Repository | null = null;

export function isTauriRuntime(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

export function getRepository(): Repository {
  if (repository) {
    return repository;
  }
  repository = isTauriRuntime()
    ? new SqliteRepository()
    : new MemoryRepository();
  return repository;
}
