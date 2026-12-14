import { useState, useRef } from "react";
import {
  Download,
  Upload,
  Plus,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Play,
  Check,
} from "lucide-react";
import { empty, validate, type Board } from "./game";
import { save, addMap, useData } from "./session";
const tiles = [
  ["#", "Wall"],
  [".", "Floor"],
  ["C", "Box"],
  ["R", "Rock"],
  [">", "Rover"],
  ["F", "Finish"],
  ["P", "Plate"],
  ["D", "Door"],
  [".", "Eraser"],
];
export function Sandbox({
  id,
  select,
  test,
}: {
  id: string;
  select: (id: string) => void;
  test: () => void;
}) {
  const saving = useData((s) => s.saving);
  const { maps } = useData((s) => s.save),
    { board: b, code } = maps[id];
  const [tool, pick] = useState(0),
    [face, orient] = useState(">"),
    [w, width] = useState(15),
    [h, height] = useState(15),
    [error, msg] = useState("");
  const past = useRef<Board[]>([]),
    future = useRef<Board[]>([]),
    file = useRef<HTMLInputElement>(null);
  function update(board: Board, record = true) {
    if (record) {
      past.current = [...past.current.slice(-99), b];
      future.current = [];
    }
    save({ maps: { ...maps, [id]: { ...maps[id], board, code } } });
    msg("");
  }
  function paint(x: number, y: number) {
    const v = tool === 4 ? face : tiles[tool][0];
    update({
      ...b,
      rows: b.rows.map((r, j) =>
        [...r]
          .map((s, i) =>
            i === x && y === j
              ? v
              : (tool === 4 && "<>^v".includes(s)) || (v === "F" && s === "F")
                ? "."
                : s,
          )
          .join(""),
      ),
    });
  }
  function valid(fn: () => void) {
    try {
      validate(b);
      fn();
    } catch (e) {
      msg((e as Error).message);
    }
  }
  return (
    <main className="builder">
      <aside className="panel">
        <h3>My maps</h3>
        <select
          aria-label="My maps"
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(maps).map(([key, m]) => (
            <option key={key} value={key}>
              {m.board.name || "Untitled"}
            </option>
          ))}
        </select>
        <label>
          Map name
          <input
            value={b.name}
            maxLength={60}
            onChange={(e) => update({ ...b, name: e.target.value })}
          />
        </label>
        <div className="row">
          <button
            title="Duplicate map"
            onClick={() =>
              select(
                addMap(
                  { ...b, name: b.name.slice(0, 54) + " copy" },
                  code,
                  maps[id],
                ),
              )
            }
          >
            <Copy />
            Duplicate
          </button>
          <button
            title="Delete map"
            onClick={() => {
              if (!confirm("Delete this map and its code?")) return;
              const next = { ...maps };
              delete next[id];
              save({ maps: next });
              select(Object.keys(next)[0] ?? addMap());
            }}
          >
            <Trash2 />
          </button>
        </div>
        <hr />
        <h3>New map</h3>
        <div className="row">
          {[w, h].map((v, i) => (
            <input
              key={i}
              aria-label={i ? "Height" : "Width"}
              type="number"
              min="5"
              max="50"
              value={v || ""}
              onChange={(e) => (i ? height : width)(+e.target.value)}
            />
          ))}
        </div>
        <button
          disabled={
            ![w, h].every((n) => Number.isInteger(n) && n >= 5 && n <= 50)
          }
          onClick={() => select(addMap(empty(w, h)))}
        >
          <Plus />
          Create map
        </button>
        <hr />
        <input
          hidden
          type="file"
          accept=".json"
          ref={file}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            try {
              if (f.size > 262144) throw Error("File exceeds 256 KB.");
              const data = JSON.parse(await f.text());
              validate(data);
              select(addMap(data));
            } catch (e) {
              msg((e as Error).message);
            }
          }}
        />
        <button onClick={() => file.current?.click()}>
          <Upload />
          Import map
        </button>
        <button
          onClick={() =>
            valid(() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(b)], { type: "application/json" }),
              );
              a.download = b.name + ".json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            })
          }
        >
          <Download />
          Export map
        </button>
      </aside>
      <section className="panel map">
        <div className="bar">
          <b>
            {b.rows[0].length} × {b.rows.length} tiles
          </b>
          <span className="grow" />
          <button
            title="Undo"
            disabled={!past.current.length}
            onClick={() => {
              future.current.push(b);
              update(past.current.pop()!, false);
            }}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!future.current.length}
            onClick={() => {
              past.current.push(b);
              update(future.current.pop()!, false);
            }}
          >
            <Redo2 />
          </button>
          <button className="primary" onClick={() => valid(test)}>
            <Play />
            Test map
          </button>
        </div>
        <div className="gridwrap">
          <div
            className="grid"
            style={{
              gridTemplateColumns: "repeat(" + b.rows[0].length + ",1fr)",
              width:
                "min(100%, " + (b.rows[0].length / b.rows.length) * 60 + "vh)",
              minWidth: b.rows[0].length * 16,
            }}
          >
            {b.rows.map((r, y) =>
              [...r].map((v, x) => (
                <button
                  key={x + ":" + y}
                  aria-label={x + 1 + ", " + (y + 1) + " " + v}
                  className={
                    "cell tile" +
                    ("<>^v".includes(v) ? "bot" : v === "#" ? "wall" : v)
                  }
                  onPointerDown={() => paint(x, y)}
                  onPointerEnter={(e) => {
                    if (e.buttons === 1) paint(x, y);
                  }}
                  onClick={(e) => {
                    if (!e.detail) paint(x, y);
                  }}
                >
                  {"<>^v".includes(v)
                    ? "◀▶▲▼"["<>^v".indexOf(v)]
                    : v === "F"
                      ? "⚑"
                      : v === "C"
                        ? "×"
                        : v === "D"
                          ? "▥"
                          : v === "P"
                            ? "◎"
                            : ""}
                </button>
              )),
            )}
          </div>
        </div>
        <div className="bar">
          {error ? (
            <span className="bad" role="alert">
              {error}
            </span>
          ) : (
            <>
              <Check /> {saving ? "Saving…" : "Saved locally"} · Paint floor on
              the border to create an open edge.
            </>
          )}
        </div>
      </section>
      <aside className="panel">
        <h3>Map tools</h3>
        {tiles.map(([v, label], i) => (
          <button
            key={i}
            className={i === tool ? "selected" : ""}
            onClick={() => pick(i)}
          >
            <i
              className={
                "swatch tile" + (v === ">" ? "bot" : v === "#" ? "wall" : v)
              }
            />
            {label}
          </button>
        ))}
        <label>
          Rover direction
          <select
            value={face}
            onChange={(e) => {
              orient(e.target.value);
              pick(4);
            }}
          >
            {["North", "East", "South", "West"].map((n, i) => (
              <option key={i} value={"^>v<"[i]}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </aside>
    </main>
  );
}
