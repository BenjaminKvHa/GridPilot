import { useState, useEffect, useRef } from "react";
import Runner from "./runner.worker?worker&inline";
import { walkable } from "./game";
import { readings, validTable, warning, type Table } from "./rules";
type Preview = { code: string; table?: Table; error?: string };
export function usePreview(code: string, enabled: boolean) {
  const [result, set] = useState<Preview>();
  useEffect(() => {
    if (!enabled) {
      set(undefined);
      return;
    }
    let worker: Worker | undefined,
      watch: number,
      closed = false;
    function finish(value: Preview) {
      if (closed) return;
      closed = true;
      clearTimeout(watch);
      worker?.terminate();
      set(value);
    }
    const timer = window.setTimeout(() => {
      try {
        worker = new Runner();
        watch = window.setTimeout(
          () => finish({ code, error: "Rule compilation timed out." }),
          5500,
        );
        worker.onmessage = ({ data }) =>
          finish(
            validTable(data?.table)
              ? { code, table: data.table }
              : {
                  code,
                  error:
                    typeof data?.error === "string"
                      ? data.error
                      : "Invalid rule response.",
                },
          );
        worker.onerror = () =>
          finish({ code, error: "Unable to load rule checker." });
        worker.postMessage({ autonomous: true, code });
      } catch {
        finish({ code, error: "Unable to start rule checker." });
      }
    }, 180);
    return () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(watch);
      worker?.terminate();
    };
  }, [enabled, code]);
  return enabled && result?.code === code ? result : undefined;
}
export function Decisions({
  preview,
  index,
}: {
  preview?: Preview;
  index: number;
}) {
  const active = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const row = active.current,
      box = row?.closest(".output");
    if (row && box) {
      const delta =
        row.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (delta < 26 || delta + row.offsetHeight > box.clientHeight)
        box.scrollTop += delta - box.clientHeight / 2;
    }
  }, [index, preview]);
  if (!preview?.table)
    return (
      <p className={preview?.error ? "bad" : ""}>
        {preview?.error ?? "Checking rule…"}
      </p>
    );
  const size = preview.table.length;
  return (
    <table className="rules">
      <thead>
        <tr>
          <th>Left</th>
          <th>Front</th>
          <th>Right</th>
          <th>Decision</th>
        </tr>
      </thead>
      <tbody>
        {preview.table.map((row, i) => {
          const note = warning(row, i, size);
          return (
            <tr
              key={i}
              ref={
                i === index
                  ? (el) => {
                      active.current = el;
                    }
                  : undefined
              }
              aria-current={i === index}
            >
              {size !== 8
                ? readings(i).map((t, k) => (
                    <td key={k}>
                      <span
                        className={
                          t === "box" ? "boxText" : walkable(t) ? "yes" : "no"
                        }
                      >
                        {t[0].toUpperCase() + t.slice(1)}
                      </span>
                    </td>
                  ))
                : [4, 2, 1].map((bit) => (
                    <td key={bit}>
                      <span className={bit & i ? "yes" : "no"}>
                        {bit & i ? "Clear" : "Blocked"}
                      </span>
                    </td>
                  ))}
              <td
                title={row.commands
                  .map((c) => "Line " + c.line + " · " + c.action + "()")
                  .join(", ")}
              >
                {row.commands
                  .map(
                    (c) =>
                      ({
                        move: "Move",
                        turn_left: "Left",
                        turn_right: "Right",
                      })[c.action],
                  )
                  .join(" → ")}
                {note === "Push" ? (
                  <strong className="boxText"> · Push</strong>
                ) : (
                  note && <strong className="bad"> ⚠ {note}</strong>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
