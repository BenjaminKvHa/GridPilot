import Runner from "./runner.worker?worker&inline";
import { create } from "zustand";
import { get, set } from "idb-keyval";
import {
  actions,
  fallMessage,
  plates,
  act,
  sense,
  start,
  levels,
  validate,
  empty,
  type Board,
  type Pose,
} from "./game";
import { navigate, type Result } from "./navigation";
import type { Table } from "./rules";
type Entry = { board: Board; code: string; rule?: string; auto?: boolean };
export type Save = {
  seenLessons?: Record<number, boolean>;
  cleared?: Record<number, { solution: string; best: number }>;
  verified?: Record<number, { solution: string; results: Result[] }>;
  completed: Record<
    number,
    {
      moves: number;
      turns: number;
      steps: number;
      best: number;
      solution: string;
    }
  >;
  drafts: Record<string, string>;
  maps: Record<string, Entry>;
  beams: boolean;
  trail: boolean;
  reduced: boolean;
  speed: number;
  level: number;
};
const initial: Save = {
  completed: {},
  drafts: {},
  maps: {},
  beams: true,
  trail: false,
  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  speed: 1,
  level: 0,
};
export const useData = create<{
  save: Save;
  warning: string;
  ready: boolean;
  saving: boolean;
}>(() => ({ save: initial, warning: "", ready: false, saving: false }));
const warn = () =>
  useData.setState({
    warning: "Local storage unavailable. Changes may be lost on reload.",
    ready: true,
  });
get<Save>("gridpilot1")
  .then(async (current) => current ?? (await get<Save>("roverlab1")))
  .then((save) => useData.setState({ save: save ?? initial, ready: true }))
  .catch(warn);
export function save(changes: Partial<Save>) {
  const save = { ...useData.getState().save, ...changes };
  useData.setState({ save, saving: true });
  set("gridpilot1", save)
    .then(() => {
      if (useData.getState().save === save) useData.setState({ saving: false });
    })
    .catch(warn);
}
type Run = {
  status: "Ready" | "Running" | "Paused" | "Finished" | "Error" | "Complete";
  p: Pose;
  trail: Pose[];
  moves: number;
  turns: number;
  steps: number;
  line: number;
  vars: [string, unknown][];
  logs: string[];
  tab: string;
  decision: number | null;
  stepping: boolean;
};
const fresh = (b: Board): Run => ({
  status: "Ready",
  p: start(b),
  moves: 0,
  turns: 0,
  steps: 0,
  line: 0,
  vars: [],
  trail: [],
  logs: ["Ready to run."],
  tab: "Console",
  decision: null,
  stepping: false,
});
export const useRun = create<Run>(() => fresh(levels[0].board));
const update = useRun.setState;
let worker: Worker | undefined,
  watch = 0,
  timer = 0,
  busy = false;
export function stop() {
  clearTimeout(watch);
  clearTimeout(timer);
  worker?.terminate();
  worker = undefined;
  playback = undefined;
  busy = false;
}
export function reset(b: Board) {
  stop();
  update(fresh(b));
}
export function pause() {
  clearTimeout(timer);
  update({ status: "Paused", stepping: false });
}
function log(...more: string[]) {
  let arr = useRun.getState().logs.concat(more).slice(-500),
    sum = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    sum += new TextEncoder().encode(arr[i]).length + 1;
    if (sum > 65536) {
      arr = arr.slice(i + 1);
      break;
    }
  }
  update({ logs: arr });
}
function notePush(b: Board, from: Pose, to: Pose) {
  if (!to.boxes || from.boxes === to.boxes) return;
  const dropped = to.boxes.some((id, i) => id < 0 && from.boxes?.[i] !== -1);
  log(dropped ? "Box fell off the map." : "Pushed a box.");
  const before = plates(b, from),
    after = plates(b, to);
  if (after.open !== before.open)
    log(
      after.open
        ? "All plates covered. Doors opened."
        : "Pressure plate released. Doors closed.",
    );
}
function error(msg: string) {
  stop();
  log(msg);
  update({
    tab: "Console",
    status: "Error",
    stepping: false,
    line: Number(msg.match(/^Line (\d+)/)?.[1] ?? 0),
  });
}
export const duration = () =>
  useData.getState().save.reduced ? 0 : 355 / useData.getState().save.speed;
export function run(board: Board, code: string, level: number, step = false) {
  const first = !worker;
  if (first) {
    reset(board);
    try {
      validate(board);
      worker = new Runner();
    } catch (e) {
      error((e as Error).message);
      return;
    }
    update({ logs: ["Program started."] });
  }
  update({ status: step ? "Paused" : "Running" });
  if (busy) return;
  const w = worker!;
  let source: string | undefined = first ? code : undefined;
  function send() {
    busy = true;
    watch = window.setTimeout(() => error("Worker timed out."), 5500);
    w.postMessage({
      input: sense(board, useRun.getState().p),
      step,
      code: source,
    });
    source = undefined;
  }
  w.onerror = (e) => {
    if (w === worker) error(e.message || "Worker failed to start.");
  };
  w.onmessage = ({ data: m }) => {
    if (w !== worker) return;
    clearTimeout(watch);
    busy = false;
    if (typeof m?.error === "string") {
      error(m.error);
      return;
    }
    if (
      !Array.isArray(m?.output) ||
      m.output.length > 500 ||
      !m.output.every(
        (v: unknown) => typeof v === "string" && v.length <= 65536,
      ) ||
      typeof m.done !== "boolean" ||
      (m.action !== undefined && !actions.includes(m.action)) ||
      (m.line !== undefined &&
        (!Number.isInteger(m.line) ||
          m.line < 1 ||
          m.line > 32769 ||
          !Number.isInteger(m.steps) ||
          m.steps < 1 ||
          m.steps > 100000 ||
          !Array.isArray(m.vars) ||
          m.vars.length > 256 ||
          !m.vars.every(
            (pair: unknown) =>
              Array.isArray(pair) &&
              pair.length === 2 &&
              typeof pair[0] === "string" &&
              (pair[1] === null ||
                ["string", "number", "boolean"].includes(typeof pair[1])),
          )))
    ) {
      error("Invalid worker message.");
      return;
    }
    if (m.output.length) log(...m.output);
    if (m.line) update({ steps: m.steps, line: m.line, vars: m.vars });
    const state = useRun.getState();
    if (m.action) {
      try {
        const p = act(board, state.p, m.action),
          moving = m.action === "move";
        update({
          p,
          moves: state.moves + Number(moving),
          turns: state.turns + Number(!moving),
          trail:
            moving &&
            !state.trail.some((t) => t.x === state.p.x && t.y === state.p.y)
              ? [...state.trail, state.p]
              : state.trail,
        });
        log("Line " + m.line + "  ›  " + m.action + "()");
        notePush(board, state.p, p);
        if (p.fallen) {
          error("Line " + m.line + ": " + fallMessage);
          return;
        }
        if (sense(board, p).at_goal) {
          stop();
          log("Finish reached!");
          update({ status: "Complete" });
          if (level >= 0) {
            const { completed, drafts } = useData.getState().save,
              { moves, turns, steps } = useRun.getState();
            save({
              completed: {
                ...completed,
                [level]: {
                  moves,
                  turns,
                  steps,
                  best: Math.min(moves, completed[level]?.best ?? Infinity),
                  solution: drafts[level] ?? levels[level].code,
                },
              },
            });
          }
          return;
        }
      } catch (e) {
        error("Line " + m.line + ": " + (e as Error).message);
        return;
      }
    }
    if (m.done) {
      stop();
      log("Program ended. The rover has not reached the finish.");
      update({ status: "Finished", line: 0 });
      return;
    }
    if (state.status === "Running")
      timer = window.setTimeout(
        send,
        m.action ? 460 / useData.getState().save.speed : 0,
      );
  };
  send();
}
export function addMap(
  board = empty(),
  code = "# Write your navigation algorithm\n",
  options?: Entry,
) {
  const id = crypto.randomUUID();
  save({
    maps: {
      ...useData.getState().save.maps,
      [id]: { ...options, board, code },
    },
  });
  return id;
}

export function drive(board: Board, action: (typeof actions)[number]) {
  const { status, p, moves, turns } = useRun.getState();
  if (status !== "Ready") return;
  try {
    const next = act(board, p, action);
    update({
      p: next,
      moves: moves + Number(action === "move"),
      turns: turns + Number(action !== "move"),
      status: sense(board, next).at_goal ? "Complete" : "Ready",
    });
    log("Manual › " + action + "()");
    notePush(board, p, next);
    if (next.fallen) error(fallMessage);
  } catch (e) {
    error((e as Error).message);
  }
}

type Playback = ReturnType<typeof navigate>;
let playback: Playback | undefined;
function recordClear(level: number, solution: string, moves: number) {
  const { cleared } = useData.getState().save;
  save({
    cleared: {
      ...cleared,
      [level]: {
        solution,
        best: Math.min(moves, cleared?.[level]?.best ?? Infinity),
      },
    },
  });
}
export function runRule(board: Board, table: Table, step = false) {
  if (useRun.getState().stepping) return;
  if (!playback) {
    const tab = useRun.getState().tab;
    reset(board);
    try {
      validate(board);
    } catch (e) {
      error((e as Error).message);
      return;
    }
    playback = navigate(board, table);
    update({ tab, logs: ["Rule started."] });
  }
  const current = playback;
  update({ status: "Running", stepping: step });
  function advance() {
    if (current !== playback) return;
    const next = current.next();
    if (next.done) {
      const result = next.value;
      if (result.error) {
        error(result.error);
        return;
      }
      stop();
      log("Finish reached!");
      const { level, drafts } = useData.getState().save;
      // Optional variants and sandbox boards cannot grant campaign progress.
      if (board === levels[level].board)
        recordClear(
          level,
          drafts["rule-" + level] ?? levels[level].code,
          result.moves,
        );
      update({ status: "Complete", stepping: false, decision: null, line: 0 });
      return;
    }
    const { action, line, index, p, stats, last, terminal } = next.value,
      state = useRun.getState();
    const trail =
      action === "move" &&
      !state.trail.some((t) => t.x === state.p.x && t.y === state.p.y)
        ? [...state.trail, state.p]
        : state.trail;
    update({ ...stats, p, trail, line, decision: index });
    log("Decision " + stats.steps + " · Line " + line + " › " + action + "()");
    notePush(board, state.p, p);
    timer = window.setTimeout(() => {
      if (current !== playback) return;
      if (step && last && !terminal) {
        update({ status: "Paused", stepping: false, decision: null });
        return;
      }
      advance();
    }, 460 / useData.getState().save.speed);
  }
  advance();
}
