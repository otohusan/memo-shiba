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

const sampleContent = `# オブジェクト指向設計実践ガイド

## 1

未来を予測したコードを書くのではなく、何かが起こることだけを認識し、未来を受け入れるための選択肢を保護する。

オブジェクト指向と手続き型を比べてるな？
関数型と手続き型が比較される現在とはちょっと話が違うのがおもしろい。

## 2

データではなく振る舞いに依存する。

インスタンス変数の隠蔽がよく分からない。全部振る舞いに依存する方がよいのか？
`;

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class MemoryRepository implements Repository {
  private books: Book[] = [];
  private notebooks: Notebook[] = [];
  private threads: ThreadWithMessages[] = [];
  private connection: AIConnection = {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.6-sol",
    apiStyle: "responses",
    credentialKey: null,
    hasApiKey: false,
  };

  async initialize(): Promise<void> {
    if (this.books.length > 0) {
      return;
    }
    const created = await this.createBook("オブジェクト指向設計実践ガイド");
    created.notebook.content = sampleContent;
    this.notebooks = [created.notebook];
  }

  async listBooks(): Promise<Book[]> {
    return clone(
      [...this.books].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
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
    this.books.push(book);
    this.notebooks.push(notebook);
    return clone({ book, notebook });
  }

  async updateBook(id: string, title: string): Promise<Book> {
    const book = this.books.find((item) => item.id === id);
    if (!book) {
      throw new Error("本が見つかりません。");
    }
    book.title = title;
    book.updatedAt = nowIso();
    return clone(book);
  }

  async deleteBook(id: string): Promise<void> {
    const notebookIds = this.notebooks
      .filter((item) => item.bookId === id)
      .map((item) => item.id);
    this.books = this.books.filter((item) => item.id !== id);
    this.notebooks = this.notebooks.filter((item) => item.bookId !== id);
    this.threads = this.threads.filter(
      (item) => !notebookIds.includes(item.notebookId),
    );
  }

  async getNotebook(bookId: string): Promise<Notebook> {
    const notebook = this.notebooks.find((item) => item.bookId === bookId);
    if (!notebook) {
      throw new Error("ノートが見つかりません。");
    }
    return clone(notebook);
  }

  async saveNotebook(
    notebookId: string,
    content: string,
    anchors: AnchorUpdate[],
  ): Promise<Notebook> {
    const notebook = this.notebooks.find((item) => item.id === notebookId);
    if (!notebook) {
      throw new Error("ノートが見つかりません。");
    }
    notebook.content = content;
    notebook.updatedAt = nowIso();
    for (const update of anchors) {
      const thread = this.threads.find((item) => item.id === update.threadId);
      if (thread) {
        thread.anchorStart = update.anchorStart;
        thread.anchorEnd = update.anchorEnd;
        thread.updatedAt = notebook.updatedAt;
      }
    }
    return clone(notebook);
  }

  async listThreads(notebookId: string): Promise<ThreadWithMessages[]> {
    return clone(
      this.threads
        .filter((item) => item.notebookId === notebookId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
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
    this.threads.unshift(thread);
    return clone(thread);
  }

  async deleteThread(id: string): Promise<void> {
    this.threads = this.threads.filter((item) => item.id !== id);
  }

  async addMessage(
    threadId: string,
    role: MessageRole,
    content: string,
    status: MessageStatus = "complete",
  ): Promise<ChatMessage> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread) {
      throw new Error("会話が見つかりません。");
    }
    const message: ChatMessage = {
      id: createId(),
      threadId,
      role,
      content,
      status,
      createdAt: nowIso(),
    };
    thread.messages.push(message);
    thread.updatedAt = message.createdAt;
    return clone(message);
  }

  async getAIConnection(): Promise<AIConnection> {
    return clone(this.connection);
  }

  async saveAIConnection(connection: AIConnection): Promise<AIConnection> {
    this.connection = clone(connection);
    return clone(this.connection);
  }
}
