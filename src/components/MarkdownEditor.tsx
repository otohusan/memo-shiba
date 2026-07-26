import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import {
  EditorState,
  type Extension,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  placeholder,
} from "@codemirror/view";
import { useEffect, useRef } from "react";
import {
  type AnchorRange,
  mapAnchorsThroughChanges,
  normalizeAnchor,
} from "../domain/anchor";
import type { AnchorUpdate } from "../domain/types";

export interface TextSelection {
  from: number;
  to: number;
  text: string;
}

interface MarkdownEditorProps {
  value: string;
  anchors: AnchorRange[];
  activeThreadId: string | null;
  onChange: (value: string, anchors: AnchorUpdate[]) => void;
  onSelectionChange: (selection: TextSelection | null) => void;
  onOpenThread: (threadId: string) => void;
}

const setAnchors = StateEffect.define<{
  anchors: AnchorRange[];
  activeThreadId: string | null;
}>();

function buildDecorations(
  anchors: AnchorRange[],
  activeThreadId: string | null,
  documentLength: number,
): DecorationSet {
  const ranges = anchors.flatMap((anchor) => {
    const normalized = normalizeAnchor(anchor.from, anchor.to, documentLength);
    if (!normalized) {
      return [];
    }
    return [
      Decoration.mark({
        class:
          anchor.threadId === activeThreadId
            ? "cm-chat-anchor cm-chat-anchor-active"
            : "cm-chat-anchor",
        attributes: {
          "data-thread-id": anchor.threadId,
          title: "この箇所の会話を開く",
        },
      }).range(normalized.from, normalized.to),
    ];
  });
  return Decoration.set(ranges, true);
}

const anchorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setAnchors)) {
        next = buildDecorations(
          effect.value.anchors,
          effect.value.activeThreadId,
          transaction.state.doc.length,
        );
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "transparent",
  },
  ".cm-scroller": {
    fontFamily:
      '"IBM Plex Sans JP", "Hiragino Kaku Gothic ProN", system-ui, sans-serif',
    lineHeight: "1.85",
    overflow: "auto",
  },
  ".cm-content": {
    maxWidth: "760px",
    width: "100%",
    margin: "0 auto",
    padding: "56px 58px 140px",
    caretColor: "var(--ink)",
  },
  ".cm-line": {
    padding: "0",
  },
  ".cm-gutters": {
    display: "none",
  },
  ".cm-focused": {
    outline: "none",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "rgba(197, 114, 64, 0.18) !important",
  },
  ".cm-cursor": {
    borderLeftColor: "var(--rust)",
  },
  ".cm-placeholder": {
    color: "var(--ink-faint)",
    fontStyle: "normal",
  },
  ".cm-chat-anchor": {
    backgroundColor: "rgba(220, 177, 98, 0.2)",
    borderBottom: "1px solid rgba(169, 105, 52, 0.55)",
    borderRadius: "2px",
    cursor: "pointer",
  },
  ".cm-chat-anchor-active": {
    backgroundColor: "rgba(197, 114, 64, 0.25)",
    boxShadow: "0 2px 0 rgba(152, 76, 42, 0.45)",
  },
});

export function MarkdownEditor({
  value,
  anchors,
  activeThreadId,
  onChange,
  onSelectionChange,
  onOpenThread,
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValueRef = useRef(value);
  const anchorsRef = useRef(anchors);
  const activeThreadIdRef = useRef(activeThreadId);
  const onChangeRef = useRef(onChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onOpenThreadRef = useRef(onOpenThread);

  onChangeRef.current = onChange;
  onSelectionChangeRef.current = onSelectionChange;
  onOpenThreadRef.current = onOpenThread;

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const listeners: Extension = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const mapped = mapAnchorsThroughChanges(
          anchorsRef.current,
          update.changes,
        );
        anchorsRef.current = mapped.flatMap((anchor) =>
          anchor.anchorStart === null || anchor.anchorEnd === null
            ? []
            : [
                {
                  threadId: anchor.threadId,
                  from: anchor.anchorStart,
                  to: anchor.anchorEnd,
                },
              ],
        );
        onChangeRef.current(update.state.doc.toString(), mapped);
      }

      if (update.selectionSet || update.docChanged) {
        const selection = update.state.selection.main;
        if (selection.empty) {
          onSelectionChangeRef.current(null);
        } else {
          onSelectionChangeRef.current({
            from: selection.from,
            to: selection.to,
            text: update.state.sliceDoc(selection.from, selection.to),
          });
        }
      }
    });

    const clickAnchors = EditorView.domEventHandlers({
      mousedown(event) {
        const target = event.target;
        if (!(target instanceof Element)) {
          return false;
        }
        const anchor = target.closest<HTMLElement>("[data-thread-id]");
        const threadId = anchor?.dataset.threadId;
        if (!threadId) {
          return false;
        }
        event.preventDefault();
        onOpenThreadRef.current(threadId);
        return true;
      },
    });

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        markdown(),
        EditorView.lineWrapping,
        placeholder("引用、気づき、疑問をここに書き留める…"),
        anchorField,
        editorTheme,
        listeners,
        clickAnchors,
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    view.dispatch({
      effects: setAnchors.of({
        anchors: anchorsRef.current,
        activeThreadId: activeThreadIdRef.current,
      }),
    });

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    anchorsRef.current = anchors;
    activeThreadIdRef.current = activeThreadId;
    viewRef.current?.dispatch({
      effects: setAnchors.of({ anchors, activeThreadId }),
    });
  }, [anchors, activeThreadId]);

  return <div className="markdown-editor" ref={hostRef} />;
}
