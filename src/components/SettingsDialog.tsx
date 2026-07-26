import { Check, KeyRound, LoaderCircle, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { AIConnection, ApiStyle } from "../domain/types";

interface SettingsDialogProps {
  open: boolean;
  connection: AIConnection;
  onClose: () => void;
  onSave: (connection: AIConnection, apiKey: string) => Promise<void>;
  onRemoveApiKey: () => Promise<void>;
  onTest: (connection: AIConnection) => Promise<string>;
}

export function SettingsDialog({
  open,
  connection,
  onClose,
  onSave,
  onRemoveApiKey,
  onTest,
}: SettingsDialogProps) {
  const [draft, setDraft] = useState(connection);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(connection);
      setApiKey("");
      setNotice(null);
    }
  }, [open, connection]);

  if (!open) {
    return null;
  }

  const update = <K extends keyof AIConnection>(
    key: K,
    value: AIConnection[K],
  ) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">CONNECTION</span>
            <h2 id="settings-title">AI接続設定</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="設定を閉じる"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="settings-form">
          <label>
            <span>API形式</span>
            <select
              value={draft.apiStyle}
              onChange={(event) =>
                update("apiStyle", event.target.value as ApiStyle)
              }
            >
              <option value="responses">OpenAI Responses API</option>
              <option value="chat_completions">
                OpenAI互換 Chat Completions
              </option>
            </select>
          </label>

          <label>
            <span>ベースURL</span>
            <input
              value={draft.baseUrl}
              placeholder="https://api.openai.com/v1"
              onChange={(event) => update("baseUrl", event.target.value)}
            />
          </label>

          <label>
            <span>モデル</span>
            <input
              value={draft.model}
              placeholder="gpt-5.6-sol"
              onChange={(event) => update("model", event.target.value)}
            />
          </label>

          <label>
            <span>
              APIキー
              {connection.hasApiKey && (
                <small>
                  <Check size={12} />
                  保存済み
                </small>
              )}
            </span>
            <div className="secret-input">
              <KeyRound size={16} />
              <input
                type="password"
                value={apiKey}
                autoComplete="new-password"
                placeholder={
                  connection.hasApiKey
                    ? "変更する場合のみ入力"
                    : "不要な接続先では空欄"
                }
                onChange={(event) => setApiKey(event.target.value)}
              />
            </div>
          </label>

          <p className="settings-hint">
            APIキーはSQLiteへ保存せず、OSの資格情報ストアで管理します。Ollamaでは通常、APIキーは不要です。
          </p>

          {notice && (
            <div className={`settings-notice is-${notice.kind}`}>
              {notice.text}
            </div>
          )}
        </div>

        <div className="dialog-actions">
          {connection.hasApiKey && (
            <button
              className="danger-text-button"
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("remove");
                setNotice(null);
                try {
                  await onRemoveApiKey();
                  setNotice({
                    kind: "success",
                    text: "APIキーを削除しました。",
                  });
                } catch (error) {
                  setNotice({ kind: "error", text: String(error) });
                } finally {
                  setBusy(null);
                }
              }}
            >
              <Trash2 size={14} />
              キーを削除
            </button>
          )}
          <div className="dialog-action-group">
            <button
              className="secondary-button"
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("test");
                setNotice(null);
                try {
                  const text = await onTest(draft);
                  setNotice({ kind: "success", text });
                } catch (error) {
                  setNotice({ kind: "error", text: String(error) });
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy === "test" && <LoaderCircle className="spin" size={14} />}
              接続テスト
            </button>
            <button
              className="primary-button"
              type="button"
              disabled={
                busy !== null || !draft.baseUrl.trim() || !draft.model.trim()
              }
              onClick={async () => {
                setBusy("save");
                setNotice(null);
                try {
                  await onSave(draft, apiKey);
                  setApiKey("");
                  setNotice({
                    kind: "success",
                    text: "接続設定を保存しました。",
                  });
                } catch (error) {
                  setNotice({ kind: "error", text: String(error) });
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy === "save" && <LoaderCircle className="spin" size={14} />}
              保存
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
