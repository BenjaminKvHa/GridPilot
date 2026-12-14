import { useEffect, useRef } from "react";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  Decoration,
} from "@codemirror/view";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import {
  HighlightStyle,
  syntaxHighlighting,
  indentUnit,
  bracketMatching,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
const mark = StateEffect.define<number>();
const current = StateField.define({
  create: () => 0,
  update: (v, tr) => {
    for (const e of tr.effects) if (e.is(mark)) return e.value;
    return tr.docChanged ? 0 : v;
  },
  provide: (f) =>
    EditorView.decorations.compute([f], (s) => {
      const i = s.field(f);
      return i && i <= s.doc.lines
        ? Decoration.set([
            Decoration.line({ class: "executing" }).range(s.doc.line(i).from),
          ])
        : Decoration.none;
    }),
});
export function Editor({
  code,
  onChange,
  line,
}: {
  code: string;
  onChange: (s: string) => void;
  line: number;
}) {
  const parent = useRef<HTMLDivElement>(null),
    view = useRef<EditorView>(null),
    callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    const v = new EditorView({
      parent: parent.current!,
      state: EditorState.create({
        doc: code,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          python(),
          indentUnit.of("    "),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          bracketMatching(),
          current,
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          EditorState.changeFilter.of((tr) => {
            if (
              !tr.docChanged ||
              (tr.newDoc.length <= 32768 &&
                new TextEncoder().encode(tr.newDoc.toString()).length <= 32768)
            )
              return true;
            window.alert("Keep your program under 32 KB.");
            return false;
          }),
          EditorView.contentAttributes.of({
            "aria-label": "Python code",
            spellcheck: "false",
          }),
          EditorView.theme({}, { dark: true }),
          syntaxHighlighting(
            HighlightStyle.define([
              { tag: tags.comment, color: "#8493aa", fontStyle: "italic" },
              { tag: tags.keyword, color: "#c89bff" },
              { tag: tags.function(tags.variableName), color: "#72c3ff" },
              { tag: tags.paren, color: "#f6cb76" },
              { tag: tags.string, color: "#9ee4ac" },
              { tag: [tags.number, tags.bool], color: "#ffad70" },
            ]),
          ),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) callback.current(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []);
  useEffect(() => {
    const v = view.current!;
    v.dispatch({
      effects:
        line && line <= v.state.doc.lines
          ? [
              mark.of(line),
              EditorView.scrollIntoView(v.state.doc.line(line).from),
            ]
          : mark.of(0),
    });
  }, [line]);
  return <div ref={parent} className="editor" />;
}
