import { it, expect } from "vitest";
import {
  act,
  levels,
  sense,
  start,
  validate,
  dirs,
  empty,
  type Board,
  type Pose,
} from "./game";
import { program } from "./python";
function play(code: string, b = levels[0].board) {
  let p = start(b);
  const out: string[] = [];
  const g = program(code, sense(b, p));
  for (;;) {
    const r = g.next(sense(b, p));
    if (r.done) break;
    if (r.value.output !== undefined) out.push(r.value.output);
    if (r.value.action) p = act(b, p, r.value.action);
    if (sense(b, p).at_goal) break;
  }
  return { p, out, win: sense(b, p).at_goal };
}
for (const { board, code } of levels)
  it(board.name, () => {
    validate(board);
    program(code, sense(board, start(board))).next();
    const queue: [Pose, string][] = [[start(board), ""]],
      seen = new Set();
    for (const [p, s] of queue) {
      if (sense(board, p).at_goal) {
        expect(play(s, board).win).toBe(true);
        return;
      }
      const key = JSON.stringify(p);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const a of ["move", "turn_left", "turn_right"] as const)
        if (a !== "move" || sense(board, p).front_clear)
          queue.push([act(board, p, a), s + a + "()\n"]);
    }
    throw Error("No solution");
  });
it("functions, loops and sensors", () => {
  expect(
    play(`def go(n):
    for i in range(n):
        if not front_clear():
            break
        move()
    return n + 2
a = go(3)
turn_left()
while front_clear():
    move()
turn_right()
print(a)
go(3)`),
  ).toMatchObject({ win: true, out: ["5"] });
  expect(
    play(`a = 0
for i in range(1, 8, 2):
    if i == 3:
        continue
    elif i == 7:
        break
    a += i
print(a, (1 + 2) * 4, not False and False, "hi")`).out,
  ).toEqual(["6 12 False hi"]);
});
it("relative sensing", () => {
  const b = empty(5, 5);
  for (let d = 0; d < 4; d++) {
    const p = { x: 1, y: 1, d };
    const test = (i: number) => [1, 2].includes((d + i) % 4);
    expect(sense(b, p)).toMatchObject({
      front_clear: test(0),
      left_clear: test(3),
      right_clear: test(1),
    });
    if (!test(0)) expect(() => act(b, p, "move")).toThrow();
  }
});
it("rejects before running", () => {
  for (const bad of [
    "import os",
    'open("file")',
    'eval("1")',
    "x.y",
    '__import__("js")',
    "print([2])",
    "while True",
    "x = lambda: 1",
  ])
    expect(() =>
      program("move()\n" + bad, sense(empty(), start(empty()))).next(),
    ).toThrow();
});
it("bounds runs", () => {
  for (const bad of [
    "while True:\n    x = 1",
    "def f():\n    f()\nf()",
    "while True:\n    print(1)",
    'x = "hello"\nwhile True:\n    x += x',
  ])
    expect(() => play(bad)).toThrow();
});
it("rejects broken maps", () => {
  for (const b of [
    { ...empty(), code: "x" },
    { ...empty(), rows: ["#####", "#>#F#", "#####", "#####", "#####"] },
    { ...empty(), rows: ["#"] },
  ])
    expect(() => validate(b)).toThrow();
});
it("solves wall follower with the documented strategy", () => {
  expect(
    play(
      `while not at_goal():
    if right_clear():
        turn_right()
        move()
    elif front_clear():
        move()
    else:
        turn_left()`,
      levels[9].board,
    ).win,
  ).toBe(true);
});
it("supports a repeated staircase", () => {
  expect(
    play(
      `for i in range(3):
    move()
    move()
    turn_left()
    move()
    move()
    turn_right()`,
      levels[7].board,
    ).win,
  ).toBe(true);
});
