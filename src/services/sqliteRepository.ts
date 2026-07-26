import type Database from "@tauri-apps/plugin-sql";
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
import { createId, nowIso } from "../domain/types";
import type { Repository } from "./repository";

interface BookRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface NotebookRow {
  id: string;
  book_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface ThreadRow {
  id: string;
  notebook_id: string;
  quoted_text: string | null;
  anchor_start: number | null;
  anchor_end: number | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  created_at: string;
}

interface ConnectionRow {
  base_url: string;
  model: string;
  api_style: AIConnection["apiStyle"];
  credential_key: string | null;
}

function mapBook(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapNotebook(row: NotebookRow): Notebook {
  return {
    id: row.id,
    bookId: row.book_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    threadId: row.thread_id,
    role: row.role,
    content: row.content,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class SqliteRepository implements Repository {
  private database: Database | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private async write<T>(operation: () => Promise<T>): Promise<T> {
    const pending = this.writeQueue.then(operation, operation);
    this.writeQueue = pending.then(
      () => undefined,
      () => undefined,
    );
    return pending;
  }

  private async db(): Promise<Database> {
    if (!this.database) {
      const { default: DatabasePlugin } = await import(
        "@tauri-apps/plugin-sql"
      );
      this.database = await DatabasePlugin.load("sqlite:memo-shiba.db");
      await this.database.execute("PRAGMA foreign_keys = ON");
    }
    return this.database;
  }

  async initialize(): Promise<void> {
    await this.db();
  }

  async listBooks(): Promise<Book[]> {
    const rows = await (await this.db()).select<BookRow[]>(
      "SELECT * FROM books ORDER BY updated_at DESC",
    );
    return rows.map(mapBook);
  }

  async createBook(title: string): Promise<{ book: Book; notebook: Notebook }> {
    const timestamp = nowIso();
    const book: Book = {
      id: createId(),
      title,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const notebook: Notebook = {
      id: createId(),
      bookId: book.id,
      content: "",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    return this.write(async () => {
      const db = await this.db();
      await db.execute(
        "INSERT INTO books (id, title, created_at, updated_at) VALUES ($1, $2, $3, $4)",
        [book.id, book.title, book.createdAt, book.updatedAt],
      );
      try {
        await db.execute(
          "INSERT INTO notebooks (id, book_id, content, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)",
          [
            notebook.id,
            notebook.bookId,
            notebook.content,
            notebook.createdAt,
            notebook.updatedAt,
          ],
        );
      } catch (error) {
        await db
          .execute("DELETE FROM books WHERE id = $1", [book.id])
          .catch(() => undefined);
        throw error;
      }
      return { book, notebook };
    });
  }

  async updateBook(id: string, title: string): Promise<Book> {
    return this.write(async () => {
      const db = await this.db();
      const timestamp = nowIso();
      await db.execute(
        "UPDATE books SET title = $1, updated_at = $2 WHERE id = $3",
        [title, timestamp, id],
      );
      const rows = await db.select<BookRow[]>(
        "SELECT * FROM books WHERE id = $1",
        [id],
      );
      if (!rows[0]) {
        throw new Error("本が見つかりません。");
      }
      return mapBook(rows[0]);
    });
  }

  async deleteBook(id: string): Promise<void> {
    await this.write(async () => {
      await (await this.db()).execute("DELETE FROM books WHERE id = $1", [id]);
    });
  }

  async getNotebook(bookId: string): Promise<Notebook> {
    const rows = await (await this.db()).select<NotebookRow[]>(
      "SELECT * FROM notebooks WHERE book_id = $1",
      [bookId],
    );
    if (!rows[0]) {
      throw new Error("ノートが見つかりません。");
    }
    return mapNotebook(rows[0]);
  }

  async saveNotebook(
    notebookId: string,
    content: string,
    anchors: AnchorUpdate[],
  ): Promise<Notebook> {
    return this.write(async () => {
      const db = await this.db();
      const timestamp = nowIso();
      await db.execute(
        "UPDATE notebooks SET content = $1, updated_at = $2 WHERE id = $3",
        [content, timestamp, notebookId],
      );
      for (const anchor of anchors) {
        await db.execute(
          "UPDATE chat_threads SET anchor_start = $1, anchor_end = $2, updated_at = $3 WHERE id = $4 AND notebook_id = $5",
          [
            anchor.anchorStart,
            anchor.anchorEnd,
            timestamp,
            anchor.threadId,
            notebookId,
          ],
        );
      }
      const rows = await db.select<NotebookRow[]>(
        "SELECT * FROM notebooks WHERE id = $1",
        [notebookId],
      );
      if (!rows[0]) {
        throw new Error("ノートが見つかりません。");
      }
      return mapNotebook(rows[0]);
    });
  }

  async listThreads(notebookId: string): Promise<ThreadWithMessages[]> {
    const db = await this.db();
    const threadRows = await db.select<ThreadRow[]>(
      "SELECT * FROM chat_threads WHERE notebook_id = $1 ORDER BY updated_at DESC",
      [notebookId],
    );
    const messageRows = await db.select<MessageRow[]>(
      `SELECT chat_messages.*
       FROM chat_messages
       INNER JOIN chat_threads ON chat_threads.id = chat_messages.thread_id
       WHERE chat_threads.notebook_id = $1
       ORDER BY chat_messages.created_at ASC`,
      [notebookId],
    );

    return threadRows.map((row) => ({
      id: row.id,
      notebookId: row.notebook_id,
      quotedText: row.quoted_text,
      anchorStart: row.anchor_start,
      anchorEnd: row.anchor_end,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages: messageRows
        .filter((message) => message.thread_id === row.id)
        .map(mapMessage),
    }));
  }

  async createThread(
    notebookId: string,
    selection: {
      quotedText: string;
      anchorStart: number;
      anchorEnd: number;
    } | null,
  ): Promise<ThreadWithMessages> {
    const timestamp = nowIso();
    const thread: ThreadWithMessages = {
      id: createId(),
      notebookId,
      quotedText: selection?.quotedText ?? null,
      anchorStart: selection?.anchorStart ?? null,
      anchorEnd: selection?.anchorEnd ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
      messages: [],
    };
    return this.write(async () => {
      await (await this.db()).execute(
        `INSERT INTO chat_threads
         (id, notebook_id, quoted_text, anchor_start, anchor_end, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          thread.id,
          thread.notebookId,
          thread.quotedText,
          thread.anchorStart,
          thread.anchorEnd,
          thread.createdAt,
          thread.updatedAt,
        ],
      );
      return thread;
    });
  }

  async deleteThread(id: string): Promise<void> {
    await this.write(async () => {
      await (await this.db()).execute(
        "DELETE FROM chat_threads WHERE id = $1",
        [id],
      );
    });
  }

  async addMessage(
    threadId: string,
    role: MessageRole,
    content: string,
    status: MessageStatus = "complete",
  ): Promise<ChatMessage> {
    const message: ChatMessage = {
      id: createId(),
      threadId,
      role,
      content,
      status,
      createdAt: nowIso(),
    };
    return this.write(async () => {
      const db = await this.db();
      await db.execute(
        "INSERT INTO chat_messages (id, thread_id, role, content, status, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        [
          message.id,
          message.threadId,
          message.role,
          message.content,
          message.status,
          message.createdAt,
        ],
      );
      await db.execute(
        "UPDATE chat_threads SET updated_at = $1 WHERE id = $2",
        [message.createdAt, threadId],
      );
      return message;
    });
  }

  async getAIConnection(): Promise<AIConnection> {
    const rows = await (await this.db()).select<ConnectionRow[]>(
      "SELECT base_url, model, api_style, credential_key FROM ai_connections WHERE id = 1",
    );
    const row = rows[0];
    if (!row) {
      return {
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-5.6-sol",
        apiStyle: "responses",
        credentialKey: null,
        hasApiKey: false,
      };
    }
    return {
      baseUrl: row.base_url,
      model: row.model,
      apiStyle: row.api_style,
      credentialKey: row.credential_key,
      hasApiKey: false,
    };
  }

  async saveAIConnection(connection: AIConnection): Promise<AIConnection> {
    return this.write(async () => {
      const timestamp = nowIso();
      await (await this.db()).execute(
        `INSERT INTO ai_connections
         (id, base_url, model, api_style, credential_key, created_at, updated_at)
         VALUES (1, $1, $2, $3, $4, $5, $5)
         ON CONFLICT(id) DO UPDATE SET
           base_url = excluded.base_url,
           model = excluded.model,
           api_style = excluded.api_style,
           credential_key = excluded.credential_key,
           updated_at = excluded.updated_at`,
        [
          connection.baseUrl,
          connection.model,
          connection.apiStyle,
          connection.credentialKey,
          timestamp,
        ],
      );
      return connection;
    });
  }
}
