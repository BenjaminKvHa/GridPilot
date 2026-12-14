import { it, expect } from "vitest";
import {
  courses,
  sense,
  start,
  validate,
  starter,
  type Action,
  type Board,
} from "./game";
import { compileRule, mask, warning, validTable, type Table } from "./rules";
import { navigate, verify } from "./navigation";
const follow = `def navigate():
    if right_clear():
        turn_right()
        move()
    elif front_clear():
        move()
    elif left_clear():
        turn_left()
        move()
    else:
        turn_left()
        turn_left()`;
// Search deterministic sensor tables, pruning moves into known walls.
function solve(boards: Board[]) {
  const choices: Action[][] = [
    ["move"],
    ["turn_left", "move"],
    ["turn_right", "move"],
    ["turn_left", "turn_left"],
    ["turn_left"],
    ["turn_right"],
    ["turn_right", "turn_right", "move"],
  ];
  const table: Table = [];
  function search(index: number): boolean {
    if (index === 8) return verify(boards, table).every((r) => !r.error);
    for (const seq of choices) {
      const row = {
        commands: seq.map((action) => ({ action, line: 1 })),
        cost: 1,
      };
      if (warning(row, index)) continue;
      table[index] = row;
      if (search(index + 1)) return true;
    }
    return false;
  }
  return search(0) ? table : null;
}
for (const [i, boards] of courses.entries())
  it("shared solution for level " + (i + 4), () => {
    boards.forEach(validate);
    expect(boards.map((b) => mask(sense(b, start(b))))).toEqual(
      expect.arrayContaining([1, 4]),
    );
    expect(validTable(solve(boards))).toBe(true);
    expect(verify(boards, compileRule(follow)).map((r) => r.error)).toEqual(
      Array(5).fill(undefined),
    );
  });
it("45 unique maps", () =>
  expect(new Set(courses.flat().map((b) => b.rows.join())).size).toBe(45));
it("validates even unused branches", () => {
  for (const code of [
    "move()",
    "def navigate(x):\n    move()",
    "def f():\n    move()\n" + starter,
    ...[
      "x = 1",
      "navigate()",
      "return 1",
      "print(1)",
      "while True:\n            move()",
      "move()\n        move()",
      "move()\n        turn_left()",
      "turn_left()\n        turn_left()\n        turn_left()",
      "if at_goal():\n            move()",
    ].map((body) => "def navigate():\n    if left_clear():\n        " + body),
  ])
    expect(() => compileRule(code), code).toThrow();
});
it("rechecks after a standalone turn and handles two explicit commands", () => {
  const b = courses[0][1];
  const g = navigate(b, compileRule(starter));
  const a = g.next().value,
    b2 = g.next().value;
  expect(a).toMatchObject({
    action: "turn_left",
    index: 4,
    last: true,
    p: { x: start(b).x, y: start(b).y },
  });
  expect(b2).toMatchObject({ action: "move", index: 2 });
  const h = navigate(b, compileRule(follow));
  expect(h.next().value).toMatchObject({
    action: "turn_left",
    index: 4,
    last: false,
  });
  expect(h.next().value).toMatchObject({
    action: "move",
    index: 4,
    last: true,
  });
});
it("warns and halts on blocked, empty and looping rules", () => {
  const b = courses[0][1];
  for (const [body, expected] of [
    ["move()", "Path blocked"],
    ["return", "No action"],
    ["turn_left()", "loop detected"],
  ]) {
    const t = compileRule(
      "def navigate():\n    if front_clear() or not front_clear():\n        " +
        body,
    );
    expect(verify([b], t)[0].error).toContain(expected);
    expect(!!warning(t[4], 4)).toBe(body !== "turn_left()");
  }
});
it("supports an early return and a sensor-dependent fallback", () => {
  const t = compileRule(`def navigate():
    if front_clear() and not left_clear():
        move()
        return
    turn_left()`);
  expect(t[2].commands).toEqual([{ action: "move", line: 3 }]);
  expect(t[6].commands).toEqual([{ action: "turn_left", line: 5 }]);
});
it("a front check with left turns solves every introductory route", () => {
  expect(verify(courses[0], compileRule(starter)).every((r) => !r.error)).toBe(
    true,
  );
});
