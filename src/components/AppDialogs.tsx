import { LoaderCircle, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

interface CreateBookDialogProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onCreate: (title: string) => Promise<boolean>;
}

export function CreateBookDialog({
  open,
  busy,
  onClose,
  onCreate,
}: CreateBookDialogProps) {
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedTitle = title.trim();
    if (!normalizedTitle || busy) {
      return;
    }
    if (await onCreate(normalizedTitle)) {
      setTitle("");
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <form
        className="settings-dialog compact-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-book-title"
        onSubmit={submit}
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">NEW BOOK</span>
            <h2 id="create-book-title">本を登録</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="本の登録を閉じる"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="settings-form">
          <label>
            <span>タイトル</span>
            <input
              ref={inputRef}
              aria-label="新しい本のタイトル"
              value={title}
              placeholder="本のタイトルを入力"
              disabled={busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        </div>

        <div className="dialog-actions">
          <div className="dialog-action-group">
            <button
              className="secondary-button"
              type="button"
              disabled={busy}
              onClick={onClose}
            >
              キャンセル
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={busy || !title.trim()}
            >
              {busy && <LoaderCircle className="spin" size={14} />}
              登録
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  busy: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmDialog({
  open,
  busy,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        className="settings-dialog compact-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">CONFIRM</span>
            <h2 id="confirm-title">{title}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="確認を閉じる"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <p className="dialog-description" id="confirm-description">
          {description}
        </p>

        <div className="dialog-actions">
          <div className="dialog-action-group">
            <button
              className="secondary-button"
              type="button"
              disabled={busy}
              onClick={onClose}
            >
              キャンセル
            </button>
            <button
              className="danger-button"
              type="button"
              disabled={busy}
              onClick={() => void onConfirm()}
            >
              {busy && <LoaderCircle className="spin" size={14} />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
