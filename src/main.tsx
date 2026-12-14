import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ListChecks,
  Settings,
  BookOpen,
  ChevronDown,
  Lightbulb,
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Plus,
  Minus,
  Maximize,
  Minimize,
  Scan,
  Box,
  Layers,
  Blocks,
  Check,
  Lock,
  Flag,
  X,
  Terminal,
  Variable,
  Trash2,
  CircleHelp,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  CloudCheck,
  ChevronRight,
  PencilRuler,
  Gauge,
  Radio,
} from "lucide-react";
import { Decisions, usePreview } from "./Decisions";
import { mask } from "./rules";
import { Tutorial } from "./Tutorial";
import { levels, chapters, sense, starter, plates, walkable } from "./game";
import {
  runRule,
  useRun,
  useData,
  run,
  save,
  reset,
  pause,
  duration,
  addMap,
  drive,
} from "./session";
import Scene from "./Scene";
import { Editor } from "./Editor";
import { Sandbox } from "./Sandbox";
import "@fontsource-variable/inter";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./style.css";
const two = (n: number) => String(n).padStart(2, "0");
function Icon({
  name,
  children,
  click,
}: {
  name: string;
  children: ReactNode;
  click: () => void;
}) {
  return (
    <button className="icon" title={name} aria-label={name} onClick={click}>
      {children}
    </button>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="bar">
          <h2>{title}</h2>
          <span className="grow" />
          <Icon name="Close" click={close}>
            <X />
          </Icon>
        </div>
        <article>{children}</article>
      </div>
    </dialog>
  );
}
const commands = [
  ["move()", "Advance one tile, pushing one box if possible."],
  ["turn_left()", "Turn left 90°."],
  ["turn_right()", "Turn right 90°."],
  ["front_clear()", "Is the tile ahead clear?"],
  ["left_clear()", "Is the left tile clear?"],
  ["right_clear()", "Is the right tile clear?"],
  ["at_goal()", "Is the rover on the flag?"],
  ["print(value)", "Write to the console."],
];
function App() {
  const { save: data, warning, saving } = useData(),
    r = useRun(),
    n = data.level,
    l = levels[n];
  const [map, choose] = useState(""),
    [edit, editing] = useState(false),
    [modal, show] = useState(data.seenLessons?.[n] ? "" : "Tutorial"),
    [camera, view] = useState("Isometric"),
    [full, expand] = useState(false),
    [control, command] = useState({ op: "", id: 0 }),
    [version, reload] = useState(0);
  const auto = map ? !!data.maps[map].auto : n >= 3;
  const autonomousLevel = auto && !map;
  const b = map ? data.maps[map].board : l.board;
  const key = auto ? "rule-" + n : String(n);
  const code = map
    ? auto
      ? (data.maps[map].rule ?? starter)
      : data.maps[map].code
    : (data.drafts[key] ?? l.code);
  const preview = usePreview(code, auto && !edit);
  const past = data.verified?.[n];
  function closeModal() {
    if (modal === "Tutorial" && !data.seenLessons?.[n])
      save({ seenLessons: { ...data.seenLessons, [n]: true } });
    show("");
  }
  function mode() {
    reset(b);
    save({ maps: { ...data.maps, [map]: { ...data.maps[map], auto: !auto } } });
    if (!auto) useRun.setState({ tab: "Decisions" });
  }
  const pressure = plates(b, r.p),
    scan = sense(b, r.p),
    running = r.status === "Running",
    logs = useRef<HTMLDivElement>(null);
  function change(s: string) {
    if (auto || r.status !== "Ready" || r.line || r.moves || r.turns) {
      const tab = r.tab;
      reset(b);
      if (auto) useRun.setState({ tab });
    }
    if (map)
      save({
        maps: {
          ...data.maps,
          [map]: { ...data.maps[map], [auto ? "rule" : "code"]: s },
        },
      });
    else save({ drafts: { ...data.drafts, [key]: s } });
  }
  function level(i: number) {
    reset(levels[i].board);
    if (i >= 3) useRun.setState({ tab: "Decisions" });
    save({ level: i });
    show(data.seenLessons?.[i] ? "" : "Tutorial");
    choose("");
    editing(false);
    expand(false);
    view("Isometric");
  }
  function sandbox(id: string) {
    reset(useData.getState().save.maps[id].board);
    choose(id);
    editing(true);
    expand(false);
    view("Isometric");
  }
  function execute(step = false) {
    if (running && !step) pause();
    else if (auto) {
      if (!running && preview?.table) runRule(b, preview.table, step);
    } else run(b, code, map ? -1 : n, step);
  }
  function open(s: string) {
    if (running) pause();
    show(s);
  }
  useEffect(() => {
    reset(b);
    if (auto) useRun.setState({ tab: "Decisions" });
  }, []);
  useEffect(() => {
    if (logs.current && r.tab === "Console")
      logs.current.scrollTop = logs.current.scrollHeight;
  }, [r.logs, r.tab]);
  useEffect(() => {
    if (r.status === "Complete") {
      const t = setTimeout(() => show("Level complete"), duration() + 90);
      return () => clearTimeout(t);
    }
  }, [r.status]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal) return;
      if (e.key === "Escape") expand(false);
      if (edit) return;
      if (
        map &&
        !auto &&
        !(e.target as HTMLElement).closest(
          "input,select,button,[contenteditable]",
        ) &&
        ["ArrowLeft", "ArrowRight", "ArrowUp"].includes(e.key)
      ) {
        e.preventDefault();
        drive(
          b,
          e.key === "ArrowLeft"
            ? "turn_left"
            : e.key === "ArrowRight"
              ? "turn_right"
              : "move",
        );
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        execute();
      }
      if (e.key === "F10" && !running) {
        e.preventDefault();
        execute(true);
      }
      if (e.key === "Escape" && running) pause();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const speeds = [0.25, 0.5, 1, 1.5, 2, 3, 5, 10];
  return (
    <>
      <header>
        <div className="brand">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
            <path d="M18 3 32 11v15l-14 8L4 26V11Z" fill="#488aff" />
            <path d="m4 11 14 8 14-8-14-8Z" fill="#86b5ff" />
            <path d="m18 19 14-8v15l-14 8Z" fill="#2162e8" />
            <path d="m10 15 8-5 8 5v8l-8 5-8-5Z" fill="#0e1c34" />
            <path d="m10 15 8 5 8-5M18 20v8" stroke="#679fff" strokeWidth="2" />
          </svg>
          Grid<span>Pilot</span>
        </div>
        <nav>
          <button
            className={!map ? "active" : ""}
            onClick={() => (map ? level(n) : open("Campaign"))}
          >
            <Layers />
            Campaign
          </button>
          <button
            className={map ? "active" : ""}
            onClick={() =>
              sandbox(map || Object.keys(data.maps)[0] || addMap())
            }
          >
            <Blocks />
            Sandbox
          </button>
        </nav>
        <span className="grow" />
        <Icon name="Help" click={() => open("Help")}>
          <CircleHelp />
        </Icon>
        <Icon name="Settings" click={() => open("Settings")}>
          <Settings />
        </Icon>
      </header>
      {warning && <div className="bad">{warning}</div>}
      {edit ? (
        <Sandbox
          key={map}
          id={map}
          select={sandbox}
          test={() => {
            reset(b);
            if (auto) useRun.setState({ tab: "Decisions" });
            editing(false);
          }}
        />
      ) : (
        <main className="workspace">
          <div className="mission">
            <div>
              <div className="row">
                {!map ? (
                  <button className="level" onClick={() => open("Campaign")}>
                    Level {two(n + 1)}
                    <ChevronDown />
                  </button>
                ) : (
                  <button className="level" onClick={() => sandbox(map)}>
                    <PencilRuler />
                    Edit map
                  </button>
                )}
                <h1>{map ? b.name : l.board.name}</h1>
                {map && (
                  <select
                    aria-label="Programming mode"
                    value={auto ? "rule" : "script"}
                    onChange={mode}
                  >
                    <option value="script">Python script</option>
                    <option value="rule">Autonomous</option>
                  </select>
                )}
              </div>
              <p>
                {map
                  ? auto
                    ? "Write navigate() using only the three sensors. Step runs one decision."
                    : "Use ← ↑ → to drive manually. Run starts from the blue tile."
                  : l.objective}
              </p>
            </div>
            <span className="grow" />
            {!map && (
              <button onClick={() => open("Tutorial")}>
                <Lightbulb className="gold" />
                Tutorial
              </button>
            )}
            <button onClick={() => open("Commands")}>
              <BookOpen />
              Commands
            </button>
          </div>
          <div className="panels">
            <section className={"panel simulation" + (full ? " full" : "")}>
              <div className="viewport">
                <Scene
                  key={map || n}
                  p={r.p}
                  board={b}
                  duration={
                    r.status === "Ready" && !r.moves && !r.turns
                      ? 0
                      : duration()
                  }
                  trail={data.trail ? r.trail : []}
                  beams={data.beams}
                  camera={camera}
                  control={control}
                />
                <div className="hud">
                  <span className={"status " + r.status}>
                    <i />
                    {r.status}
                  </span>
                  <span className="grow" />
                  {pressure.total > 0 && (
                    <span
                      className={
                        "pressure " + (pressure.open ? "unlocked" : "")
                      }
                    >
                      Plates {pressure.occupied}/{pressure.total} ·{" "}
                      {pressure.open ? "Open" : "Locked"}
                    </span>
                  )}
                  <div className="camera">
                    <Box />
                    {camera}
                    <ChevronDown />
                    <select
                      aria-label="Camera"
                      value={camera}
                      onChange={(e) => view(e.target.value)}
                    >
                      {["Isometric", "Top down", "Follow"].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <Icon
                    name={full ? "Exit expanded view" : "Expand view"}
                    click={() => expand(!full)}
                  >
                    {full ? <Minimize /> : <Maximize />}
                  </Icon>
                </div>
                <div className="zoom">
                  {["+", "-", "home"].map((op, i) => (
                    <Icon
                      key={op}
                      name={["Zoom in", "Zoom out", "Reset camera"][i]}
                      click={() => command({ op, id: control.id + 1 })}
                    >
                      {[<Plus />, <Minus />, <Scan />][i]}
                    </Icon>
                  ))}
                </div>
              </div>
              <div className="sensors">
                <span>
                  <Radio />
                  Sensors
                </span>
                {[scan.left_tile, scan.front_tile, scan.right_tile].map(
                  (tile, i) => (
                    <div key={i}>
                      {[<ArrowLeft />, <ArrowUp />, <ArrowRight />][i]}
                      {["Left", "Front", "Right"][i]}
                      <strong
                        className={
                          tile === "box"
                            ? "crate"
                            : walkable(tile)
                              ? "clear"
                              : "blocked"
                        }
                      >
                        {r.p.fallen
                          ? "—"
                          : tile[0].toUpperCase() + tile.slice(1)}
                      </strong>
                    </div>
                  ),
                )}
              </div>
              <div className="controls">
                <button
                  disabled={auto && !preview?.table}
                  className="primary"
                  onClick={() => execute()}
                >
                  {running ? (
                    <Pause fill="currentColor" />
                  ) : (
                    <Play fill="currentColor" />
                  )}
                  {running ? "Pause" : r.status === "Paused" ? "Resume" : "Run"}
                </button>
                <button
                  disabled={running || (auto && !preview?.table)}
                  onClick={() => execute(true)}
                >
                  <StepForward />
                  Step
                </button>
                <button
                  onClick={() => {
                    reset(b);
                    if (auto) useRun.setState({ tab: r.tab });
                  }}
                >
                  <RotateCcw />
                  Reset
                </button>
                <span className="grow" />
                <label className="speed">
                  <Gauge />
                  Speed
                  <input
                    type="range"
                    min="0"
                    max={speeds.length - 1}
                    value={speeds.indexOf(data.speed)}
                    aria-label="Playback speed"
                    onChange={(e) => save({ speed: speeds[+e.target.value] })}
                  />
                  <b>{data.speed}×</b>
                </label>
              </div>
            </section>
            <section className={auto ? "right autonomous" : "right"}>
              <div className="panel code">
                <div className="bar">
                  <svg width="21" height="21" viewBox="0 0 22 22">
                    {["#579fe0", "#ffd24e"].map((fill, i) => (
                      <path
                        key={fill}
                        transform={i ? "rotate(180 11 11)" : ""}
                        fill={fill}
                        fillRule="evenodd"
                        d="M5 5V3Q5 0 10 0h2q4 0 4 3v5q0 2-2 2H8q-4 0-4 4v2H3Q0 16 0 11t3-5h8V5ZM8 2a1 1 0 1 0 .01 0Z"
                      />
                    ))}
                  </svg>
                  <b>main.py</b>
                  {autonomousLevel &&
                    (data.drafts[n] !== undefined ||
                      data.completed[n] ||
                      data.cleared?.[n] ||
                      past) && (
                      <button
                        className="archive"
                        onClick={() => open("Saved code")}
                      >
                        Saved code
                      </button>
                    )}
                  <span className="grow" />
                  <small>
                    <CloudCheck />
                    {warning ? "Unsaved" : saving ? "Saving…" : "Saved"}
                  </small>
                  <Icon
                    name="Restore starter code"
                    click={() => open("Restore starter code")}
                  >
                    <RotateCcw />
                  </Icon>
                </div>
                <Editor
                  key={(map || n) + ":" + key + ":" + version}
                  code={code}
                  onChange={change}
                  line={r.line}
                />
                {preview?.error && (
                  <p role="alert" className="ruleError">
                    {preview.error}
                  </p>
                )}
              </div>
              <div className="panel console">
                <div className="bar">
                  <nav>
                    {(auto
                      ? ["Console", "Variables", "Decisions"]
                      : ["Console", "Variables"]
                    ).map((s, i) => (
                      <button
                        className={r.tab === s ? "active" : ""}
                        key={s}
                        onClick={() => useRun.setState({ tab: s })}
                      >
                        {i === 2 ? (
                          <ListChecks />
                        ) : i ? (
                          <Variable />
                        ) : (
                          <Terminal />
                        )}
                        {s}
                      </button>
                    ))}
                  </nav>
                  <span className="grow" />
                  <Icon
                    name="Clear console"
                    click={() => useRun.setState({ logs: [] })}
                  >
                    <Trash2 />
                  </Icon>
                </div>
                <div className="output" ref={logs} aria-live="polite">
                  {auto && r.tab === "Decisions" ? (
                    <Decisions
                      preview={preview}
                      index={r.decision ?? mask(scan, preview?.table?.length)}
                    />
                  ) : r.tab === "Console" ? (
                    r.logs.map((s, i) => (
                      <div
                        key={i}
                        className={
                          i === r.logs.length - 1 && r.status === "Error"
                            ? "bad"
                            : ""
                        }
                      >
                        <ChevronRight />
                        {s}
                      </div>
                    ))
                  ) : r.vars.length ? (
                    r.vars.map(([k, v]) => (
                      <div key={k}>
                        {k} ={" "}
                        {typeof v === "boolean"
                          ? v
                            ? "True"
                            : "False"
                          : v === null
                            ? "None"
                            : JSON.stringify(v)}
                      </div>
                    ))
                  ) : (
                    "No variables defined."
                  )}
                </div>
                <footer>
                  Moves <b>{r.moves}</b>Turns <b>{r.turns}</b>
                  {auto ? "Decisions" : "Statements"} <b>{r.steps}</b>
                </footer>
              </div>
            </section>
          </div>
        </main>
      )}
      {modal && (
        <Modal
          key={modal}
          close={closeModal}
          title={
            modal === "Tutorial"
              ? "Level " + two(n + 1) + " · " + l.board.name
              : modal === "Level complete" && map
                ? "Map complete"
                : modal
          }
        >
          {modal === "Tutorial" && (
            <Tutorial key={n} index={n} close={closeModal} />
          )}
          {modal === "Saved code" && (
            <>
              {[
                ["Earlier draft", data.drafts[n]],
                ["Earlier solution", data.completed[n]?.solution],
                ["Level solution", data.cleared?.[n]?.solution],
                ["Previous rule", past?.solution],
              ].map(
                ([title, text]) =>
                  text !== undefined && (
                    <section key={title}>
                      <h3>{title}</h3>
                      <pre className="savedCode">{text}</pre>
                    </section>
                  ),
              )}
            </>
          )}
          {modal === "Campaign" &&
            chapters.map((ch, i) => (
              <section key={ch}>
                <h3>
                  {i + 1}. {ch}
                </h3>
                {levels.slice(i * 3, i * 3 + 3).map(({ board }, j) => {
                  const k = i * 3 + j,
                    done = data.completed[k],
                    locked =
                      k > 0 &&
                      !data.completed[k - 1] &&
                      !data.cleared?.[k - 1] &&
                      !data.verified?.[k - 1];
                  return (
                    <button
                      key={k}
                      className={"choice " + (k === n ? "selected" : "")}
                      disabled={locked}
                      onClick={() => level(k)}
                    >
                      {two(k + 1)}　{board.name}
                      <span className="grow" />
                      {data.verified?.[k] ? (
                        <>
                          Complete <Check />
                        </>
                      ) : data.cleared?.[k] ? (
                        <>
                          {data.cleared[k].best} moves <Check />
                        </>
                      ) : k >= 3 && done ? (
                        "Legacy pass"
                      ) : done ? (
                        <>
                          {done.best} moves <Check />
                        </>
                      ) : locked ? (
                        <Lock />
                      ) : (
                        <ChevronRight />
                      )}
                    </button>
                  );
                })}
              </section>
            ))}
          {modal === "Settings" &&
            (
              [
                ["beams", "Show sensor beams"],
                ["trail", "Show rover trail"],
                ["reduced", "Reduce rover motion"],
              ] as const
            ).map(([k, s]) => (
              <label className="choice" key={k}>
                {s}
                <input
                  type="checkbox"
                  checked={data[k]}
                  onChange={() => save({ [k]: !data[k] })}
                />
              </label>
            ))}
          {modal === "Restore starter code" && (
            <>
              <p>Replace your current code with the starter program?</p>
              <button
                onClick={() => {
                  change(
                    map
                      ? auto
                        ? starter
                        : "# Write your navigation algorithm\n"
                      : l.code,
                  );
                  reload(version + 1);
                  show("");
                }}
              >
                Restore code
              </button>
            </>
          )}
          {modal === "Commands" && (
            <>
              {(auto ? commands.slice(0, 6) : commands).map(([a, b]) => (
                <div className="choice" key={a}>
                  <code>{a}</code>
                  {b}
                </div>
              ))}
              <h3>Boxes and edges</h3>
              <p>
                Use <code>left_tile()</code>, <code>front_tile()</code> or{" "}
                <code>right_tile()</code> to read "clear", "box", "wall",
                "plate", "door" or "edge". Rocks count as walls. An open door
                reads "clear".
              </p>
              <pre>{'if front_tile() == "box":\n    move()'}</pre>
              <p>
                Clear checks include plates and open doors. A box reads as
                occupied even when you can push it. Two boxes cannot move
                together. A box can fall off an open edge. If the rover follows,
                the run ends.
              </p>
              <p>
                Keep a box on every gold plate to hold the doors open. Reset
                restores the boxes.
              </p>
              {auto ? (
                <>
                  <h3>One decision at a time</h3>
                  <pre>
                    {
                      "def navigate():\n    if right_clear():\n        turn_right()"
                    }
                  </pre>
                  <p>
                    Use if, elif, else, and, or, not and a bare return. Check
                    sensors first. Each branch can turn up to twice and
                    optionally move once. The game calls navigate() again with
                    fresh readings. Variables and loops are unavailable.
                  </p>
                  <p>
                    Use Decisions to review sensor combinations. A turn never
                    moves the rover by itself.
                  </p>
                </>
              ) : (
                <>
                  <h3>Example program</h3>
                  <pre>
                    {'while front_clear():\n    move()\nprint("Stopped")'}
                  </pre>
                  <p>
                    GridPilot supports a Python subset with numbers, strings,
                    booleans, arithmetic, comparisons, if / elif / else, while,
                    for with range(), break, continue, def and return. Imports,
                    attributes and external libraries are unavailable.
                  </p>
                </>
              )}
            </>
          )}
          {modal === "Help" && (
            <>
              <h3>Drive with Python</h3>
              <p>
                For levels 1–3, reach the flag with a script. From level 4,
                write navigate() and reach the flag on the level map to advance.
                Open Tutorial for a short example on each level. Step runs one
                statement in script mode or one full decision in autonomous
                mode. Editing code resets the rover.
              </p>
              <p>
                Left-drag to orbit, right-drag to pan and scroll to zoom. The
                blue tile marks your start. The three sensors look one tile from
                the rover.
              </p>
              <p>
                Ctrl / ⌘ + Enter runs or pauses. F10 steps. Escape pauses or
                exits expanded view.
              </p>
              <p>
                Code, maps and progress are kept in this browser. Export custom
                maps to share their layout.
              </p>
            </>
          )}
          {modal === "Level complete" && (
            <>
              <Flag className="green" />
              <h2>{b.name}</h2>
              <p>
                {r.moves} moves · {r.turns} turns · {r.steps}{" "}
                {auto ? "decisions" : "statements"}
              </p>
              {!map && !auto && (
                <p>Personal best · {data.completed[n]?.best} moves</p>
              )}
              <div className="row">
                <button
                  onClick={() => {
                    reset(b);
                    show("");
                  }}
                >
                  Retry
                </button>
                {map ? (
                  <button
                    onClick={() => {
                      sandbox(map);
                      show("");
                    }}
                  >
                    Edit map
                  </button>
                ) : n < levels.length - 1 ? (
                  <button className="primary" onClick={() => level(n + 1)}>
                    Next level <ChevronRight />
                  </button>
                ) : (
                  <button onClick={() => show("Campaign")}>
                    Campaign complete
                  </button>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
function Root() {
  return useData((s) => s.ready) ? <App /> : null;
}
createRoot(document.getElementById("root")!).render(<Root />);
