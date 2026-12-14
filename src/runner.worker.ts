import { compileRule } from "./rules";
import { program, limits } from "./python";
let gen: ReturnType<typeof program>,
  elapsed = 0,
  pending: ReturnType<ReturnType<typeof program>["next"]> | undefined;
self.onmessage = ({ data: { code, input, step, autonomous } }) => {
  const begin = performance.now();
  try {
    if (autonomous) {
      self.postMessage({ table: compileRule(code) });
      return;
    }
    if (code !== undefined) {
      gen = program(code, input);
      pending = gen.next();
    }
    if (!pending) pending = gen.next(input);
    let n = 0,
      last,
      output: string[] = [];
    while (!pending.done) {
      const ev = pending.value;
      if (!ev.action && ev.output === undefined && n >= (step ? 1 : 3500))
        break;
      last = ev;
      if (ev.action) {
        pending = undefined;
        break;
      }
      if (ev.output !== undefined) output.push(ev.output);
      else n++;
      pending = gen.next(input);
    }
    elapsed += performance.now() - begin;
    if (elapsed > limits.ms) throw Error("Computation time exceeded.");
    self.postMessage({
      ...last,
      vars: last?.vars(),
      output,
      done: !!pending?.done,
    });
  } catch (err) {
    self.postMessage({ error: (err as Error).message });
  }
};
