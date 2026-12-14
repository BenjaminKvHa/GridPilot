export type Board = { version: 1; name: string; rows: string[] };
export type Pose = {
  x: number;
  y: number;
  d: number;
  boxes?: readonly number[];
  fallen?: boolean;
};
export const dirs = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const faces = "^>v<";
export const tileSensors = ["left_tile", "front_tile", "right_tile"] as const;
export const sensors = [
  "left_clear",
  "front_clear",
  "right_clear",
  "at_goal",
  ...tileSensors,
] as const;
export const tiles = ["wall", "clear", "box", "edge", "plate", "door"] as const;
export type Tile = (typeof tiles)[number];
export type Sense = {
  left_clear: boolean;
  front_clear: boolean;
  right_clear: boolean;
  at_goal: boolean;
} & Record<(typeof tileSensors)[number], Tile>;
export const actions = ["move", "turn_left", "turn_right"] as const;
export type Action = (typeof actions)[number];
export const fallMessage =
  'The rover fell off the map. Check for "edge" before moving.';
// Fixed stride for 50×50 maps. Crates retain their array slot when dropped.
export const cell = (x: number, y: number) => 50 * y + x;
export function positions(b: Board, token: string) {
  const found: number[] = [];
  b.rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++)
      if (r[x] === token) found.push(cell(x, y));
  });
  return found;
}
export function start(b: Board): Pose {
  const y = b.rows.findIndex((r) => /[<>^v]/.test(r));
  if (y < 0) return { x: -1, y, d: 0 };
  const x = b.rows[y].search(/[<>^v]/);
  return { x, y, d: faces.indexOf(b.rows[y][x]), boxes: positions(b, "C") };
}
export function plates(b: Board, p: Pose) {
  const pads = positions(b, "P"),
    boxes = new Set(p.boxes),
    occupied = pads.filter((id) => boxes.has(id)).length;
  return {
    occupied,
    total: pads.length,
    open: !!pads.length && occupied === pads.length,
  };
}
export const walkable = (t: Tile) => t === "clear" || t === "plate";
function tile(b: Board, p: Pose, x: number, y: number): Tile {
  const v = b.rows[y]?.[x];
  if (!v) return "edge";
  if (p.boxes?.includes(cell(x, y)) || (!p.boxes && v === "C")) return "box";
  if (v === "#" || v === "R") return "wall";
  if (v === "D" && !plates(b, p).open) return "door";
  return v === "P" ? "plate" : "clear";
}
export function sense(b: Board, p: Pose): Sense {
  const [left_tile, front_tile, right_tile] = [3, 0, 1].map((i) => {
    const [dx, dy] = dirs[(p.d + i) % 4];
    return tile(b, p, p.x + dx, p.y + dy);
  });
  return {
    left_tile,
    front_tile,
    right_tile,
    left_clear: walkable(left_tile),
    front_clear: walkable(front_tile),
    right_clear: walkable(right_tile),
    at_goal: b.rows[p.y]?.[p.x] === "F",
  };
}
export function act(b: Board, p: Pose, a: Action): Pose {
  if (p.fallen) throw Error(fallMessage);
  if (a === "turn_left" || a === "turn_right")
    return { ...p, d: (p.d + (a === "turn_left" ? 3 : 1)) % 4 };
  if (a !== "move") throw Error("Unknown action");
  const [dx, dy] = dirs[p.d],
    x = p.x + dx,
    y = p.y + dy,
    target = tile(b, p, x, y);
  if (target === "edge") return { ...p, x, y, fallen: true };
  if (target === "box") {
    const beyond = tile(b, p, x + dx, y + dy);
    if (!walkable(beyond) && beyond !== "edge")
      throw Error(
        "Box blocked. A push needs space beyond the box or an open edge.",
      );
    const boxes = [...(p.boxes ?? positions(b, "C"))];
    boxes[boxes.indexOf(cell(x, y))] =
      beyond === "edge" ? -1 : cell(x + dx, y + dy);
    return { x, y, d: p.d, boxes };
  }
  if (target === "door")
    throw Error("Door closed. Keep a box on every pressure plate.");
  if (!walkable(target))
    throw Error("Path blocked. Check front_clear() before moving.");
  return { ...p, x, y };
}
export const layoutKey = (p: Pose) =>
  (p.boxes ?? [])
    .filter((id) => id >= 0)
    .sort((a, b) => a - b)
    .join(",");
// Even if the push search runs out of budget, disconnected regions
// separated by permanent obstacles are never considered reachable.
function connected(b: Board, origin: Pose) {
  const q = [origin],
    seen = new Set<number>();
  for (const p of q) {
    const id = cell(p.x, p.y);
    if (seen.has(id)) continue;
    seen.add(id);
    if (b.rows[p.y][p.x] === "F") return true;
    for (const [dx, dy] of dirs) {
      const x = p.x + dx,
        y = p.y + dy,
        v = b.rows[y]?.[x];
      if (v && v !== "#" && v !== "R") q.push({ x, y, d: 0 });
    }
  }
  return false;
}
// Flood-fill reachable floor, then search only distinct pushes. Limit work on
// large imported puzzles, where a complete search can grow exponentially.
function reachable(b: Board) {
  const initial = start(b),
    queue = [initial],
    known = new Set<string>();
  if (!connected(b, initial)) return false;
  let budget = 200000;
  for (const state of queue) {
    const stamp = layoutKey(state);
    const free = [state],
      visited = new Set<number>();
    for (const p of free) {
      const id = cell(p.x, p.y);
      if (visited.has(id)) continue;
      visited.add(id);
      if (b.rows[p.y][p.x] === "F") return true;
      for (const [d, [dx, dy]] of dirs.entries()) {
        const x = p.x + dx,
          y = p.y + dy;
        if ((budget -= 1 + (state.boxes?.length ?? 0)) < 0) return true;
        const t = tile(b, state, x, y);
        if (walkable(t)) free.push({ x, y, d });
        if (t === "box") {
          const next = tile(b, state, x + dx, y + dy);
          if (next !== "edge" && !walkable(next)) continue;
          const key = stamp + ":" + cell(x, y) + ":" + d;
          if (known.has(key)) continue;
          known.add(key);
          queue.push(act(b, { ...p, d, boxes: state.boxes }, "move"));
        }
      }
    }
  }
  return false;
}
export function validate(b: any): asserts b is Board {
  if (
    !b ||
    b.version !== 1 ||
    Object.keys(b).sort().join() !== "name,rows,version" ||
    typeof b.name !== "string" ||
    !b.name.trim() ||
    b.name.length > 60 ||
    !Array.isArray(b.rows) ||
    b.rows.length < 5 ||
    b.rows.length > 50 ||
    !b.rows.every(
      (r: unknown) =>
        typeof r === "string" &&
        r.length === b.rows[0].length &&
        /^[.<>^vF#CRPD]{5,50}$/.test(r),
    )
  )
    throw Error("Invalid map. Use a version 1 map sized 5–50 tiles per side.");
  const s = b.rows.join("");
  if (s.match(/[<>^v]/g)?.length !== 1 || s.match(/F/g)?.length !== 1)
    throw Error("Place one rover and one finish.");
  if (s.includes("D") !== s.includes("P"))
    throw Error("Place both a door and a pressure plate, or remove both.");
  if (positions(b, "C").length < positions(b, "P").length)
    throw Error("Add at least one box per pressure plate.");
  if (!reachable(b))
    throw Error("No route to the finish. Open a path or make room to push.");
}
export function empty(w = 15, h = 15): Board {
  return {
    version: 1,
    name: "New maze",
    rows: Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) =>
        x === 1 && y === h - 2
          ? ">"
          : x === w - 2 && y === 1
            ? "F"
            : !x || !y || x === w - 1 || y === h - 1
              ? "#"
              : ".",
      ).join(""),
    ),
  };
}
export const chapters = [
  "First Steps",
  "Making Decisions",
  "Navigation Rules",
  "Autonomous Navigation",
  "Moving Boxes",
  "Pressure Plates",
];
const tutorials = [
  [
    "First Steps",
    "Navigate the rover to the green finish tile.",
    "#########/#C.....F#/#..#.##.#/#R.#..#.#/#..#.##C#/#>...#R.#/#########",
    "move()\nmove()\n\n# Add your next command here\n",
  ],
  [
    "Around the Bend",
    "Turn twice to reach the flag.",
    "#C#######/#.......#/#.#####.#/#.#R..#.#/#.#.C.#F#/#^#...###/#########",
    "move()\n# Keep going until the bend\n",
  ],
  [
    "Switchback",
    "Plan your turns through the switchback.",
    "#########/#......F#/#.#######/#......C#/######.##/#>.....##/#########",
    "move()\nmove()\n",
  ],
].map(([name, objective, map, code]) => ({
  board: { name, version: 1 as const, rows: map.split("/") },
  objective,
  code,
}));
export const starter =
  "def navigate():\n    if front_clear():\n        move()\n    else:\n        turn_left()\n";
const lessons = [
  ["Look Ahead", "Detect walls and turn when the path ends."],
  ["Choose a Direction", "Use the side sensors to choose a clear turn."],
  ["Fork in the Road", "Pick a direction when several paths are open."],
  ["Dead Ends", "Recover when all three sensors are blocked."],
  ["Intersections", "Use consistent priorities at four-way crossings."],
  ["Wall Follower", "Keep one side of the rover next to a wall."],
  ["The Labyrinth", "Follow your rule through longer corridors and branches."],
  ["Changing Paths", "Adapt to different starting directions and junctions."],
  [
    "Autonomous Mastery",
    "Use one sensor rule to reach the flag in the final maze.",
  ],
];
// Fixed blueprints keep a failed challenge reproducible. Each digit carves
// one tile north, east, south or west. Branches attach at a path offset.
function course(stage: number, v: number): Board {
  const paths = [
    ["111000", "11110000", "110000", "11111000", "111000033"],
    ["1100011", "11100111", "110001111", "111100011", "11100011100"],
    ["1111000", "1110000", "11111000", "11110000", "111111000"],
    ["11110000111", "111000011", "1111100011", "11110001111", "11111100011"],
    [
      "11110000111",
      "111000001111",
      "11111000011",
      "11110001111",
      "11111100001111",
    ],
  ];
  const cells = new Set<string>();
  const key = (x: number, y: number) => x + "," + y;
  let end = [0, 0];
  if (stage < 5) {
    const path = paths[stage][v],
      points = [[0, 0]];
    function carve([x, y]: number[], d: number) {
      const next = [x + dirs[d][0], y + dirs[d][1]];
      cells.add(key(next[0], next[1]));
      return next;
    }
    cells.add("0,0");
    for (const d of path) points.push(carve(points.at(-1)!, +d));
    end = points.at(-1)!;
    const corner = path.indexOf("0");
    if (stage >= 2) {
      let q = points[corner];
      for (let j = 0; j < 2 + (v % 2); j++) q = carve(q, 1);
    }
    if (stage >= 3) {
      let q = points[2];
      for (let j = 0; j < 2 + (v % 3); j++) q = carve(q, 2);
    }
    if (stage === 4) {
      const q = carve(points[2], 0);
      carve(q, 0);
      const t = carve(points[corner + 2], 3);
      carve(t, 3);
    }
  } else {
    // Grow a spanning tree from a forced one-exit start. A wall follower
    // can traverse every branch, regardless of the initial orientation.
    let seed = stage * 1031 + v * 137;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const w = stage - 1 + (v % 2),
      h = stage - 2 + (v % 3 === 2 ? 1 : 0);
    cells.add("0,0");
    cells.add("1,0");
    cells.add("2,0");
    const frontier = [[2, 0]],
      distance = new Map([["2,0", 2]]);
    let best = 0;
    while (frontier.length) {
      const i =
        random() < 0.54
          ? frontier.length - 1
          : Math.floor(random() * frontier.length);
      const [x, y] = frontier[i];
      const options = dirs
        .map(([a, b]) => [x + 2 * a, y + 2 * b])
        .filter(
          ([a, b]) =>
            a >= 0 && b >= 0 && a < 2 * w && b < 2 * h && !cells.has(key(a, b)),
        );
      if (!options.length) {
        frontier.splice(i, 1);
        continue;
      }
      const [a, b] = options[Math.floor(random() * options.length)];
      cells.add(key((x + a) / 2, (y + b) / 2));
      cells.add(key(a, b));
      const d = distance.get(key(x, y))! + 2;
      distance.set(key(a, b), d);
      if (d > best) {
        best = d;
        end = [a, b];
      }
      frontier.push([a, b]);
    }
  }
  const points = [...cells].map((s) => s.split(",").map(Number));
  const minX = Math.min(...points.map((p) => p[0])) - 1,
    maxX = Math.max(...points.map((p) => p[0])) + 1;
  const minY = Math.min(...points.map((p) => p[1])) - 1,
    maxY = Math.max(...points.map((p) => p[1])) + 1;
  const rows: string[] = [];
  for (let y = minY; y <= maxY; y++) {
    let row = "";
    for (let x = minX; x <= maxX; x++) {
      const decor = (x * 19 + y * 31 + stage * 7 + v * 13) % 11;
      row +=
        x === 0 && y === 0
          ? [">", "v", "^", ">", "<"][v]
          : x === end[0] && y === end[1]
            ? "F"
            : cells.has(key(x, y))
              ? "."
              : x > minX && y > minY && x < maxX && y < maxY && decor === 0
                ? "C"
                : x > minX && y > minY && x < maxX && y < maxY && decor === 1
                  ? "R"
                  : "#";
    }
    rows.push(row);
  }
  return { name: v ? "Challenge 0" + v : lessons[stage][0], version: 1, rows };
}
export const courses = lessons.map((_, stage) =>
  Array.from({ length: 5 }, (_, v) => course(stage, v)),
);
const puzzles = [
  [
    "First Push",
    "Push the box to make room for the rover.",
    "#########/#R###..F#/#####.###/#>.C...##/#########",
  ],
  [
    "Around the Corner",
    "Find a box beside the rover and push it out of the way.",
    "#########/###.#####/###...F##/###C#####/#>..#####/#########",
  ],
  [
    "Over the Edge",
    "Push the box off the open end. Keep the rover on the map.",
    "########/#######F/#######./#>....C./########",
  ],
  [
    "Under Pressure",
    "Park a box on the gold plate to open the door.",
    "#########/#R###..F#/#####D###/#>.C..P##/#########",
  ],
  [
    "Double Lock",
    "Keep both plates covered to release the door.",
    "###########/#######..F#/#######D###/###..C..P##/###.#######/#>.CP######/###########",
  ],
  [
    "Last Delivery",
    "Clear the exposed edge and power the last door.",
    "###########/#######F#R#/#######.###/#######D###/######P.C../##########./#>......C../###########",
  ],
].map(([name, objective, layout]) => ({
  board: { version: 1 as const, name, rows: layout.split("/") },
  objective,
  code: "def navigate():\n    if front_clear():\n        move()\n    # What else can the sensors see?\n",
}));
export const levels = [
  ...tutorials,
  ...lessons.map(([, objective], stage) => ({
    board: courses[stage][0],
    objective,
    code: "def navigate():\n    if front_clear():\n        move()\n    # What if the path is blocked?\n",
  })),
  ...puzzles,
];
