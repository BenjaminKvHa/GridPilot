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
  "Automation",
  "Autonomous Navigation",
];
export const levels = [
  [
    "First Steps",
    "Navigate the rover to the green finish tile.",
    "Move forward three times, turn left and move four tiles. Turn right and move three more times.",
    "#########/#C.....F#/#..#.##.#/#R.#..#.#/#..#.##C#/#>...#R.#/#########",
    `# Move forward three tiles
move()
move()
move()

# Turn toward the finish
turn_left()

# Continue your route here
`,
  ],
  [
    "Around the Bend",
    "Turn twice to reach the flag.",
    "Head north, east and then south.",
    "#C#######/#.......#/#.#####.#/#.#R..#.#/#.#.C.#F#/#^#...###/#########",
    "move()\n# Keep going until the bend\n",
  ],
  [
    "Switchback",
    "Plan your turns through the switchback.",
    "Travel east, north, west, north, then east.",
    "#########/#......F#/#.#######/#......C#/######.##/#>.....##/#########",
    "move()\nmove()\n",
  ],
  [
    "Look Ahead",
    "Check the path before moving.",
    "At a wall, turn left. Repeat your decision until the flag.",
    "########/#....F##/#.###.##/#.###.##/#>....##/########",
    "if front_clear():\n    move()\nelse:\n    turn_left()\n",
  ],
  [
    "Right of Way",
    "Find the right turn before the crates.",
    "Check right_clear() before each move.",
    "#########/#>.....C#/####.####/#R##.####/####...F#/#########",
    "if right_clear():\n    turn_right()\nmove()\n",
  ],
  [
    "Fork in the Road",
    "Choose a route past a dead end.",
    "Look left at the first fork and turn right at the wall.",
    "#########/#C#....F#/###.###.#/#>....#R#/#####C###/#########",
    "if left_clear():\n    turn_left()\nelif front_clear():\n    move()\n",
  ],
  [
    "Cruise Control",
    "Use a loop to cross the long corridor.",
    "Walk while the front is clear, turn left, then repeat.",
    "############/#R....#...F#/#####.####.#/#C###.####.#/#>.........#/############",
    "while front_clear():\n    move()\n",
  ],
  [
    "Staircase",
    "Use range to climb three steps.",
    "Repeat two moves east and two north three times.",
    "#########/#C#####F#/#######.#/#####...#/#####.###/###...###/###.#####/#>..#####/#########",
    "for i in range(3):\n    move()\n    move()\n    turn_left()\n",
  ],
  [
    "Reusable Routes",
    "Create a function for straight stretches.",
    "Alternate walk() and right turns to follow the spiral.",
    "#########/#>......#/#######.#/##....#.#/##.##F#.#/##.####.#/##......#/#########",
    "def walk():\n    while front_clear():\n        move()\n\nwalk()\n",
  ],
  [
    "Wall Follower",
    "Follow the wall through the maze.",
    "Try turning right when possible, otherwise go forward or turn left.",
    "###########/#.....#..F#/#.###.#.###/#.#C#...#R#/#.#.#####.#/#...#.....#/#^###.###.#/###########",
    "while not at_goal():\n    if front_clear():\n        move()\n    else:\n        turn_right()\n",
  ],
  [
    "Detour",
    "Navigate around islands of walls.",
    "Track turns with a counter or divide the path into segments.",
    "###########/#...#....F#/#.#.#.###.#/#.#...#C#.#/#.#####.#.#/#.....#...#/#.###.###.#/#>..#.....#/###########",
    "steps = 0\nwhile front_clear():\n    move()\n    steps += 1\n",
  ],
  [
    "Final Circuit",
    "Combine sensors, functions and loops to reach the last flag.",
    "Trace the route through the center before writing your algorithm.",
    "#############/#...#.....#F#/#.#.#.###.#.#/#.#...#C#...#/#.#####.###.#/#...#...#...#/###.#.###.###/#...#.....#R#/#^###########/#############",
    "def advance():\n    if front_clear():\n        move()\n\nadvance()\n",
  ],
].map(([name, objective, hint, map, code]) => ({
  board: { name, version: 1 as const, rows: map.split("/") },
  objective,
  hint,
  code,
}));
