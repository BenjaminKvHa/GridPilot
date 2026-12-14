export type Board = { version: 1; name: string; rows: string[] };
export type Pose = { x: number; y: number; d: number };
export const dirs = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const faces = "^>v<";
export const sensors = [
  "left_clear",
  "front_clear",
  "right_clear",
  "at_goal",
] as const;
export type Sense = Record<(typeof sensors)[number], boolean>;
export const actions = ["move", "turn_left", "turn_right"] as const;
export type Action = (typeof actions)[number];
export function start(b: Board): Pose {
  const y = b.rows.findIndex((r) => /[<>^v]/.test(r));
  if (y < 0) return { x: -1, y, d: 0 };
  const x = b.rows[y].search(/[<>^v]/);
  return { x, y, d: faces.indexOf(b.rows[y][x]) };
}
function clear(b: Board, x: number, y: number) {
  return /^[.<>^vF]$/.test(b.rows[y]?.[x] ?? "");
}
export function sense(b: Board, p: Pose): Sense {
  const [left_clear, front_clear, right_clear] = [3, 0, 1].map((i) => {
    const [dx, dy] = dirs[(p.d + i) % 4];
    return clear(b, p.x + dx, p.y + dy);
  });
  return {
    left_clear,
    front_clear,
    right_clear,
    at_goal: b.rows[p.y]?.[p.x] === "F",
  };
}
export function act(b: Board, p: Pose, a: Action): Pose {
  if (a === "move") {
    if (!sense(b, p).front_clear)
      throw Error("Path blocked. Check front_clear() before moving.");
    const [dx, dy] = dirs[p.d];
    return { ...p, x: p.x + dx, y: p.y + dy };
  }
  if (a !== "turn_left" && a !== "turn_right") throw Error("Unknown action");
  return { ...p, d: (p.d + (a === "turn_left" ? 3 : 1)) % 4 };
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
        /^[.<>^vF#CR]{5,50}$/.test(r),
    )
  )
    throw Error("Invalid map. Use a version 1 map sized 5–50 tiles per side.");
  const s = b.rows.join("");
  if (s.match(/[<>^v]/g)?.length !== 1 || s.match(/F/g)?.length !== 1)
    throw Error("Place one rover and one finish.");
  const q = [start(b)],
    seen = new Set<number>();
  for (const p of q) {
    if (b.rows[p.y][p.x] === "F") return;
    for (const [dx, dy] of dirs) {
      const x = p.x + dx,
        y = p.y + dy,
        k = y * 50 + x;
      if (clear(b, x, y) && !seen.has(k)) {
        seen.add(k);
        q.push({ x, y, d: 0 });
      }
    }
  }
  throw Error("No route to the finish. Open a path first.");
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
export const levels = [
  ...tutorials,
  ...lessons.map(([, objective], stage) => ({
    board: courses[stage][0],
    objective,
    code: "def navigate():\n    if front_clear():\n        move()\n    # What if the path is blocked?\n",
  })),
];
