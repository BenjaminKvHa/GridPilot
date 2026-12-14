import { parser } from "@lezer/python";
import type { SyntaxNode } from "@lezer/common";
import { actions, sensors, type Action, type Sense } from "./game";
export const limits = {
  bytes: 32768,
  instructions: 100000,
  actions: 10000,
  depth: 32,
  ms: 5000,
  lines: 500,
  output: 65536,
  string: 4096,
  variables: 256,
};
export type Node = { kind: string; text: string; line: number; c: Node[] };
type Value = number | string | boolean | null;
type Scope = Map<string, Value>;
type Event = {
  line: number;
  vars: () => [string, Value][];
  action?: Action;
  output?: string;
  steps: number;
};
type Gen<T> = Generator<Event, T, Sense>;
const bytes = (s: string) => new TextEncoder().encode(s).length;
const repr = (v: Value) =>
  v === true ? "True" : v === false ? "False" : v === null ? "None" : String(v);
const operators = [
  "or",
  "and",
  "not",
  "== != <= >= < >",
  "+ -",
  "* / // %",
  "neg",
];
export function parse(code: string) {
  if (bytes(code) > limits.bytes) throw Error("Program exceeds 32 KB.");
  const lines = code.split("\n"),
    offsets = [0];
  for (const l of lines) offsets.push(offsets.at(-1)! + l.length + 1);
  function read(n: SyntaxNode, depth = 0): Node {
    let lo = 0,
      hi = lines.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] <= n.from) lo = mid;
      else hi = mid;
    }
    const line = lo + 1;
    if (n.type.isError || depth > 64)
      throw Error(
        "Line " +
          line +
          ": " +
          (depth > 64
            ? "Too deeply nested."
            : "Check syntax, indentation and colons."),
      );
    const c: Node[] = [];
    for (let i = n.firstChild; i; i = i.nextSibling)
      if (i.name !== "Comment") c.push(read(i, depth + 1));
    return { kind: n.name, text: code.slice(n.from, n.to), line, c };
  }
  const root = read(parser.parse(code).topNode);
  const defs = new Map<string, Node>();
  const reserved = [...actions, ...sensors, "print", "range"];
  function check(
    n: Node,
    ok: unknown,
    msg = "Unsupported Python syntax.",
  ): asserts ok {
    if (!ok) throw Error("Line " + n.line + ": " + msg);
  }
  function name(n: Node) {
    check(
      n,
      n.kind === "VariableName" &&
        /^[A-Za-z_]\w{0,63}$/.test(n.text) &&
        !n.text.startsWith("__"),
      "Use a simple variable or function name.",
    );
  }
  for (const n of root.c)
    if (n.kind === "FunctionDefinition") {
      check(n, n.c.length === 4 && n.c[2].kind === "ParamList");
      const id = n.c[1];
      name(id);
      check(
        n,
        !reserved.includes(id.text) && !defs.has(id.text),
        "Choose a different function name.",
      );
      defs.set(id.text, n);
    }
  function args(n: Node) {
    check(n, n.c[0]?.text === "(" && n.c.at(-1)?.text === ")");
    const a = n.c.slice(1, -1);
    check(
      n,
      a.length <= 64 && a.every((t, i) => i % 2 === 0 || t.text === ","),
    );
    return a.filter((_, i) => i % 2 === 0);
  }
  // Lezer groups some boolean operators differently from Python. Rebuild precedence.
  function expr(n: Node, range = false): Node {
    const [a, b] = n.c;
    switch (n.kind) {
      case "VariableName":
        name(n);
        break;
      case "Boolean":
        break;
      case "Number":
        check(
          n,
          /^\d+$/.test(n.text) && Number.isSafeInteger(+n.text),
          "Use a safe decimal integer.",
        );
        break;
      case "String":
        check(
          n,
          /^(?:"(?:[^"\\\n]|\\[nrt"'\\])*"|'(?:[^'\\\n]|\\[nrt"'\\])*')$/.test(
            n.text,
          ) && n.text.length <= limits.string,
          "Use short, plain quoted strings.",
        );
        break;
      case "ParenthesizedExpression":
        check(n, n.c.length === 3);
        return expr(b);
      case "CallExpression": {
        check(
          n,
          n.c.length === 2 && a.kind === "VariableName" && b.kind === "ArgList",
          "Only direct calls to supported functions are allowed.",
        );
        const id = a.text,
          params = args(b),
          fn = defs.get(id);
        check(
          n,
          range
            ? id === "range" && params.length >= 1 && params.length <= 3
            : fn
              ? params.length === args(fn.c[2]).length
              : id === "print" ||
                (reserved.includes(id) && id !== "range" && !params.length),
          "Unknown command or incorrect arguments for " + id + ".",
        );
        n.c = [a, ...params.map((t) => expr(t))];
        break;
      }
      case "UnaryExpression":
      case "BinaryExpression": {
        const tokens: Node[] = [];
        function flatten(t: Node) {
          if (t.kind === "BinaryExpression") {
            check(t, t.c.length === 3);
            flatten(t.c[0]);
            tokens.push(t.c[1]);
            flatten(t.c[2]);
          } else if (t.kind === "UnaryExpression") {
            check(t, t.c.length === 2);
            tokens.push(t.c[0]);
            flatten(t.c[1]);
          } else tokens.push(t);
        }
        flatten(n);
        let i = 0;
        function tree(min: number, depth = 0): Node {
          check(n, depth <= 64);
          const t = tokens[i++];
          let v: Node;
          if (["not", "-", "+"].includes(t.text))
            v = {
              ...t,
              kind: "unary",
              c: [tree(t.text === "not" ? 2 : 6, depth + 1)],
            };
          else v = expr(t);
          while (i < tokens.length) {
            const op = tokens[i],
              p = operators.findIndex((s) => s.split(" ").includes(op.text));
            check(op, p >= 0 && p !== 2 && p !== 6);
            if (p < min) break;
            i++;
            v = { ...op, kind: "binary", c: [v, tree(p + 1, depth + 1)] };
          }
          return v;
        }
        return tree(0);
      }
      default:
        check(n, false);
    }
    return n;
  }
  function block(body: Node, loop = false, fn = false) {
    check(body, body.kind === "Script" || body.kind === "Body");
    if (body.kind === "Body") {
      check(
        body,
        body.c[0]?.text === ":" && body.c.length > 1,
        "Expected an indented block.",
      );
      body.c.shift();
    }
    for (const n of body.c) {
      const [a, b, c, d, e] = n.c;
      switch (n.kind) {
        case "FunctionDefinition": {
          check(n, body === root);
          const params = args(c);
          params.forEach(name);
          check(n, new Set(params.map((p) => p.text)).size === params.length);
          block(d, false, true);
          break;
        }
        case "ReturnStatement":
          check(n, fn && n.c.length <= 2);
          if (b) n.c[1] = expr(b);
          break;
        case "ContinueStatement":
        case "BreakStatement":
          check(n, loop, "Use this inside a loop.");
          break;
        case "AssignStatement":
        case "UpdateStatement":
          check(
            n,
            n.c.length === 3 &&
              ["=", "+=", "-=", "*=", "/=", "//=", "%="].includes(b.text),
          );
          name(a);
          n.c[2] = expr(c);
          break;
        case "ExpressionStatement":
          check(n, n.c.length === 1);
          n.c[0] = expr(a);
          break;
        case "WhileStatement":
          check(n, n.c.length === 3);
          n.c[1] = expr(b);
          block(c, true, fn);
          break;
        case "ForStatement":
          check(
            n,
            n.c.length === 5 && d.kind === "CallExpression",
            "Use for i in range(...).",
          );
          name(b);
          n.c[3] = expr(d, true);
          block(e, true, fn);
          break;
        case "IfStatement":
          for (let i = 0; i < n.c.length;) {
            const k = n.c[i++];
            check(n, ["if", "elif", "else"].includes(k.text));
            if (k.text !== "else") {
              n.c[i] = expr(n.c[i]);
              i++;
            }
            block(n.c[i++], loop, fn);
          }
          break;
        default:
          check(n, false);
      }
    }
  }
  block(root);
  return { root, defs, args };
}
function number(v: Value) {
  if (typeof v !== "number") throw Error("Expected a number.");
  return v;
}
function bounded(v: number) {
  if (!Number.isFinite(v) || Math.abs(v) > Number.MAX_SAFE_INTEGER)
    throw Error("Number too large or division by zero.");
  return v;
}
function binary(a: Value, op: string, b: Value): Value {
  if (op === "==" || op === "!=") return (a === b) === (op === "==");
  if (op === "and" || op === "or") return b;
  if (op === "+" && typeof a === "string" && typeof b === "string") {
    if (a.length + b.length > limits.string) throw Error("String too long.");
    return a + b;
  }
  const x = number(a),
    y = number(b);
  switch (op) {
    case "<":
      return x < y;
    case ">":
      return x > y;
    case "<=":
      return x <= y;
    case ">=":
      return x >= y;
    case "+":
      return bounded(x + y);
    case "-":
      return bounded(x - y);
    case "*":
      return bounded(x * y);
    case "/":
      return bounded(x / y);
    case "//":
      return bounded(Math.floor(x / y));
    case "%":
      return bounded(x - Math.floor(x / y) * y);
    default:
      throw Error("Unsupported operator.");
  }
}
export function* program(code: string, initial: Sense): Gen<void> {
  const { root, defs, args } = parse(code);
  let input = initial,
    line = 1,
    count = 0,
    steps = 0,
    depth = 0,
    moves = 0,
    lines = 0,
    size = 0,
    slots = 0;
  const global: Scope = new Map(),
    active = new Set<string>();
  function tick() {
    if (++count > limits.instructions)
      throw Error("Instruction limit reached. Check your loops.");
  }
  function put(env: Scope, key: string, val: Value) {
    if (!env.has(key) && ++slots > limits.variables)
      throw Error("Too many variables.");
    env.set(key, val);
  }
  function event(env: Scope): Event {
    return {
      line,
      steps,
      vars: () =>
        Array.from(env, ([k, v]) => [
          k,
          typeof v === "string" ? v.slice(0, 128) : v,
        ]),
    };
  }
  function* value(n: Node, env: Scope): Gen<Value> {
    tick();
    const [a, b] = n.c;
    switch (n.kind) {
      case "VariableName":
        if (env.has(n.text)) return env.get(n.text)!;
        if (global.has(n.text)) return global.get(n.text)!;
        throw Error("Define " + n.text + " first.");
      case "Number":
        return +n.text;
      case "Boolean":
        return n.text === "True";
      case "String":
        return n.text
          .slice(1, -1)
          .replace(/\\(.)/g, (_, c) =>
            c === "n" ? "\n" : c === "r" ? "\r" : c === "t" ? "\t" : c,
          );
      case "unary": {
        const x = yield* value(a, env);
        return n.text === "not" ? !x : n.text === "-" ? -number(x) : number(x);
      }
      case "binary": {
        const x = yield* value(a, env);
        if ((n.text === "and" && !x) || (n.text === "or" && x)) return x;
        return binary(x, n.text, yield* value(b, env));
      }
      case "CallExpression": {
        const id = a.text,
          values: Value[] = [];
        for (const t of n.c.slice(1)) values.push(yield* value(t, env));
        if (sensors.some((s) => s === id)) return input[id as keyof Sense];
        if (actions.some((s) => s === id)) {
          if (++moves > limits.actions) throw Error("Action limit reached.");
          input = yield { ...event(env), action: id as Action };
          return null;
        }
        if (id === "print") {
          const output = values.map(repr).join(" ");
          size += bytes(output) + 1;
          lines += output.split(/\r\n?|\n/).length;
          if (size > limits.output || lines > limits.lines)
            throw Error("Console limit reached.");
          input = yield { ...event(env), output };
          return null;
        }
        const f = defs.get(id);
        if (!f || !active.has(id))
          throw Error("Define " + id + " before calling it.");
        if (++depth > limits.depth)
          throw Error("Function call depth exceeded.");
        const local: Scope = new Map(),
          caller = line;
        args(f.c[2]).forEach((p, i) => put(local, p.text, values[i]));
        const result = yield* run(f.c[3], local);
        depth--;
        slots -= local.size;
        line = caller;
        return result?.v ?? null;
      }
      default:
        throw Error("Unsupported expression.");
    }
  }
  type Flow = { type: string; v?: Value } | undefined;
  function* mark(n: Node, env: Scope): Gen<void> {
    tick();
    line = n.line;
    steps++;
    input = yield event(env);
  }
  function* run(body: Node, env: Scope): Gen<Flow> {
    for (const n of body.c) {
      const [a, b, c, d, e] = n.c;
      yield* mark(n, env);
      switch (n.kind) {
        case "FunctionDefinition":
          active.add(b.text);
          break;
        case "ContinueStatement":
        case "BreakStatement":
          return { type: n.kind };
        case "ReturnStatement":
          return { type: "return", v: b ? yield* value(b, env) : null };
        case "AssignStatement":
        case "UpdateStatement":
          put(
            env,
            a.text,
            b.text === "="
              ? yield* value(c, env)
              : binary(
                  yield* value(a, env),
                  b.text.slice(0, -1),
                  yield* value(c, env),
                ),
          );
          break;
        case "ExpressionStatement":
          yield* value(a, env);
          break;
        case "IfStatement":
          for (let i = 0; i < n.c.length;) {
            const k = n.c[i++];
            if (k.text === "elif") yield* mark(k, env);
            const yes = k.text === "else" || (yield* value(n.c[i++], env)),
              sub = n.c[i++];
            if (yes) {
              const flow = yield* run(sub, env);
              if (flow) return flow;
              break;
            }
          }
          break;
        case "ForStatement":
        case "WhileStatement": {
          const isFor = n.kind === "ForStatement",
            nums: number[] = [];
          if (isFor)
            for (const arg of d.c.slice(1)) {
              const x = number(yield* value(arg, env));
              if (!Number.isSafeInteger(x))
                throw Error("range needs integers.");
              nums.push(x);
            }
          let i = nums.length === 1 ? 0 : nums[0];
          const end = nums.length === 1 ? nums[0] : nums[1],
            delta = nums[2] ?? 1;
          if (!delta) throw Error("range step cannot be zero.");
          while (
            isFor ? (delta > 0 ? i < end : i > end) : yield* value(b, env)
          ) {
            if (isFor) put(env, b.text, i);
            const flow = yield* run(isFor ? e : c, env);
            if (flow?.type === "return") return flow;
            if (flow?.type === "BreakStatement") break;
            i += delta;
            yield* mark(n, env);
          }
        }
      }
    }
  }
  try {
    yield* run(root, global);
  } catch (err) {
    throw Error("Line " + line + ": " + (err as Error).message);
  }
}
