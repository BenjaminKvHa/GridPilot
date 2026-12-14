import { actions, sensors, type Action, type Sense } from "./game";
import { parse, limits, type Node } from "./python";
export type Command = { action: Action; line: number };
export type Decision = { commands: Command[]; cost: number };
export type Table = Decision[];
export function mask(s: Sense) {
  return +s.left_clear * 4 + +s.front_clear * 2 + +s.right_clear;
}
export function warning(row: Decision, index: number) {
  if (!row.commands.length) return "No action";
  let heading = 0;
  for (const { action } of row.commands) {
    if (action === "move" && heading !== 2 && !(index & [2, 1, 0, 4][heading]))
      return "Blocked move";
    heading = (heading + (action === "turn_left" ? 3 : 1)) % 4;
  }
  return "";
}
export function validTable(t: unknown): t is Table {
  return (
    Array.isArray(t) &&
    t.length === 8 &&
    t.every(
      (row) =>
        Number.isInteger(row?.cost) &&
        row.cost > 0 &&
        row.cost <= limits.instructions &&
        Array.isArray(row.commands) &&
        row.commands.length <= 3 &&
        row.commands.every(
          (c: Command, i: number) =>
            actions.includes(c?.action) &&
            Number.isInteger(c.line) &&
            c.line > 0 &&
            c.line <= 32769 &&
            (c.action === "move" ? i === row.commands.length - 1 : i < 2),
        ),
    )
  );
}
// Only the worker parses player text. Each row is a frozen sensor snapshot.
export function compileRule(code: string): Table {
  const begin = performance.now();
  const { root, args } = parse(code);
  const fn = root.c[0];
  function fail(n: Node, msg: string): never {
    throw Error("Line " + n.line + ": " + msg);
  }
  if (
    root.c.length !== 1 ||
    fn.kind !== "FunctionDefinition" ||
    fn.c[1].text !== "navigate" ||
    args(fn.c[2]).length
  )
    fail(root, "Define only def navigate(): with no parameters.");
  let budget = limits.instructions;
  function tick() {
    if (--budget < 0) throw Error("Rule instruction limit exceeded.");
  }
  type Test = (index: number) => boolean;
  function condition(n: Node): Test {
    const [a, b] = n.c;
    if (n.kind === "CallExpression" && n.c.length === 1) {
      const bit = sensors.findIndex((s) => s === a.text);
      if (bit >= 0 && bit < 3)
        return (i) => {
          tick();
          return !!(i & (4 >> bit));
        };
    }
    if (n.kind === "unary" && n.text === "not") {
      const test = condition(a);
      return (i) => {
        tick();
        return !test(i);
      };
    }
    if (n.kind === "binary" && ["and", "or"].includes(n.text)) {
      const left = condition(a),
        right = condition(b);
      return (i) => {
        tick();
        return n.text === "and" ? left(i) && right(i) : left(i) || right(i);
      };
    }
    fail(
      n,
      "Use only left_clear(), front_clear(), right_clear() and boolean operators.",
    );
  }
  type State = { index: number; commands: Command[]; tested: boolean };
  type Statement = (s: State) => boolean;
  // Validate every branch, including paths no sensor combination reaches.
  function block(body: Node, guarded: boolean): Statement {
    let acted = false,
      ended = false;
    const list = body.c.map((n): Statement => {
      if (ended) fail(n, "Remove unreachable instructions after return.");
      if (n.kind === "ReturnStatement" && n.c.length === 1) {
        ended = true;
        return () => true;
      }
      if (n.kind === "IfStatement") {
        if (acted)
          fail(n, "Finish the decision before checking sensors again.");
        guarded = true;
        const choices: { test?: Test; run: Statement }[] = [];
        for (let i = 0; i < n.c.length;) {
          const k = n.c[i++];
          const test = k.text === "else" ? undefined : condition(n.c[i++]);
          choices.push({ test, run: block(n.c[i++], true) });
        }
        return (s) => {
          if (s.commands.length) fail(n, "Check sensors before taking action.");
          s.tested = true;
          for (const c of choices)
            if (!c.test || c.test(s.index)) return c.run(s);
          return false;
        };
      }
      const call = n.c[0];
      if (
        n.kind !== "ExpressionStatement" ||
        call.kind !== "CallExpression" ||
        call.c.length !== 1 ||
        !actions.some((a) => a === call.c[0].text)
      )
        fail(
          n,
          "Use sensor conditions, turns, move() or a bare return. No memory or loops.",
        );
      if (!guarded)
        fail(n, "Place actions inside a sensor condition or its else branch.");
      acted = true;
      const action = call.c[0].text as Action;
      return (s) => {
        if (
          !s.tested ||
          s.commands.some((c) => c.action === "move") ||
          (action !== "move" && s.commands.length >= 2)
        )
          fail(
            n,
            "Use at most two turns followed by one optional move per decision.",
          );
        s.commands.push({ action, line: n.line });
        return false;
      };
    });
    return (s) =>
      list.some((f) => {
        tick();
        return f(s);
      });
  }
  const decide = block(fn.c[3], false);
  const table = Array.from({ length: 8 }, (_, index) => {
    const before = budget,
      s: State = { index, commands: [], tested: false };
    decide(s);
    return { commands: s.commands, cost: before - budget };
  });
  if (performance.now() - begin > limits.ms)
    throw Error("Rule compilation timed out.");
  return table;
}
