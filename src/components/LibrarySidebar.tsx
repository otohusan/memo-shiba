import { BookOpen, Feather, Plus, Search, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Book } from "../domain/types";

interface LibrarySidebarProps {
  books: Book[];
  selectedBookId: string | null;
  onSelectBook: (id: string) => void;
  onCreateBook: () => void;
  onOpenSettings: () => void;
}

export function LibrarySidebar({
  books,
  selectedBookId,
  onSelectBook,
  onCreateBook,
  onOpenSettings,
}: LibrarySidebarProps) {
  const [query, setQuery] = useState("");
  const filteredBooks = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) {
      return books;
    }
    return books.filter((book) =>
      book.title.toLocaleLowerCase().includes(normalized),
    );
  }, [books, query]);

  return (
    <aside className="library-sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Feather size={18} strokeWidth={1.8} />
        </div>
        <div>
          <strong>memo-shiba</strong>
          <span>reading atelier</span>
        </div>
      </div>

      <button className="new-book-button" type="button" onClick={onCreateBook}>
        <Plus size={17} />
        新しい本
      </button>

      <label className="library-search">
        <Search size={15} />
        <input
          aria-label="本を絞り込む"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="本を探す"
        />
      </label>

      <div className="library-label">
        <span>LIBRARY</span>
        <span>{books.length}</span>
      </div>

      <nav className="book-list" aria-label="本の一覧">
        {filteredBooks.map((book) => (
          <button
            className={`book-list-item${book.id === selectedBookId ? " is-active" : ""}`}
            key={book.id}
            type="button"
            onClick={() => onSelectBook(book.id)}
          >
            <BookOpen size={17} strokeWidth={1.7} />
            <span>{book.title}</span>
          </button>
        ))}
        {filteredBooks.length === 0 && (
          <div className="library-empty">該当する本はありません</div>
        )}
      </nav>

      <button
        className="sidebar-settings"
        type="button"
        onClick={onOpenSettings}
      >
        <Settings2 size={17} />
        AI接続設定
      </button>
    </aside>
  );
}
