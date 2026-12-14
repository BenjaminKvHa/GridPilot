import { expect, it } from "vitest";
import {
  levels,
  start,
  sense,
  act,
  validate,
  plates,
  cell,
  type Board,
  type Pose,
} from "./game";
import { compileRule, mask, readings, warning } from "./rules";
import { verify } from "./navigation";
import { program } from "./python";
const solution = `def navigate():
    if left_clear():
        turn_left()
        move()
    elif right_clear():
        turn_right()
        move()
    elif front_tile() == "box" or front_clear():
        move()
    elif left_tile() == "box":
        turn_left()
        move()`;
const table = compileRule(solution);
const board = (rows: string[]): Board => ({ version: 1, name: "Test", rows });
for (const [i, { board: b }] of levels.slice(12).entries()) {
  it("sensor-only solution for " + b.name, () => {
    validate(b);
    expect(verify([b], table)[0].error).toBeUndefined();
    expect(b.rows.join("").includes("D")).toBe(i >= 3);
    const fixed = { ...b, rows: b.rows.map((r) => r.replaceAll("C", "#")) };
    expect(() => validate(fixed)).toThrow();
  });
}
it("distinguishes all three sides without leaking coordinates", () => {
  const b = board(["#####", "#.C.#", "#P^D#", "#.F.#", "#####"]);
  const s = sense(b, start(b));
  expect(s).toMatchObject({
    left_tile: "plate",
    front_tile: "box",
    right_tile: "door",
    front_clear: false,
    left_clear: true,
    right_clear: false,
  });
  expect(readings(mask(s, table.length))).toEqual(["plate", "box", "door"]);
  const g = program("print(left_tile(), front_tile(), right_tile())", s);
  g.next();
  expect(g.next(s).value).toMatchObject({ output: "plate box door" });
  expect(
    compileRule(
      'def navigate():\n    if right_tile() != "door":\n        move()',
    ),
  ).toHaveLength(216);
  expect(() =>
    compileRule(
      'def navigate():\n    if front_tile() == "robot":\n        move()',
    ),
  ).toThrow();
});
it("moves immutable boxes and resets their positions", () => {
  const b = levels[12].board,
    p = start(b),
    next = act(b, act(b, p, "move"), "move");
  expect(next.boxes).toEqual([cell(4, 3)]);
  expect(start(b)).toEqual(p);
  expect(sense(b, act(b, next, "turn_left")).right_tile).toBe("box");
});
it("cannot push chains, walls, rocks or closed doors", () => {
  for (const v of ["C", "#", "R", "D"]) {
    const b = board(["#####", "#.F.#", "#>C" + v + "#", "#P..#", "#####"]);
    expect(() => act(b, start(b), "move")).toThrow("Box blocked");
  }
});
it("holds gates open only while every plate is covered", () => {
  const b = board(["#######", "#...DF#", "#>CP..#", "#.....#", "#######"]);
  const p = act(b, start(b), "move");
  expect(plates(b, p).open).toBe(true);
  const atDoor: Pose = { ...p, y: 1, x: 3 };
  expect(sense(b, atDoor).front_tile).toBe("clear");
  const off = act(b, p, "move");
  expect(plates(b, off).open).toBe(false);
  expect(() => act(b, { ...atDoor, boxes: off.boxes }, "move")).toThrow(
    "Door closed",
  );
  expect(
    plates(
      levels[16].board,
      act(
        levels[16].board,
        act(levels[16].board, start(levels[16].board), "move"),
        "move",
      ),
    ).open,
  ).toBe(false);
});
it("drops boxes, warns about edges and stops a falling rover", () => {
  const b = board(["#####", "#...F", "#..>C", "#...#", "#####"]);
  const p = act(b, start(b), "move");
  expect(p.boxes).toEqual([-1]);
  expect(sense(b, p)).toMatchObject({ front_clear: false, front_tile: "edge" });
  expect(act(b, p, "move").fallen).toBe(true);
  const unsafe = compileRule(
    'def navigate():\n    if front_tile() != "wall":\n        move()',
  );
  const i = mask(sense(b, p), unsafe.length);
  expect(warning(unsafe[i], i, unsafe.length)).toBe("Fall");
  expect(verify([b], unsafe)[0].error).toContain("fell");
});
it("requires matching doors and plates", () => {
  for (const c of ["P", "D"])
    expect(() =>
      validate(board(["#####", "#>F.#", "#.." + c + "#", "#...#", "#####"])),
    ).toThrow("both");
});
