import {
  layoutKey,
  fallMessage,
  act,
  start,
  sense,
  type Board,
  type Pose,
} from "./game";
import { mask, type Command, type Table } from "./rules";
import { limits } from "./python";
export type Result = {
  moves: number;
  turns: number;
  steps: number;
  error?: string;
};
type Frame = Command & {
  p: Pose;
  index: number;
  last: boolean;
  terminal: boolean;
  stats: Result;
};
export function* navigate(b: Board, table: Table): Generator<Frame, Result> {
  let p = start(b),
    count = 0,
    moves = 0,
    turns = 0,
    steps = 0;
  const poseKey = (p: Pose) => (p.y * 50 + p.x) * 4 + p.d + ":" + layoutKey(p);
  const seen = new Set<string>();
  function failure(error: string) {
    return { moves, turns, steps, error };
  }
  while (true) {
    const key = poseKey(p);
    if (seen.has(key))
      return failure(
        "Navigation loop detected. Same tile, heading and box positions. Try a different priority at intersections.",
      );
    seen.add(key);
    const index = mask(sense(b, p), table.length),
      { commands, cost } = table[index];
    if (!commands.length)
      return failure(
        "No action for these sensors. Add a condition or an else branch.",
      );
    if ((count += cost) > limits.instructions)
      return failure("Instruction limit reached.");
    steps++;
    for (const [i, cmd] of commands.entries()) {
      if (moves + turns >= limits.actions)
        return failure("Action limit reached.");
      try {
        p = act(b, p, cmd.action);
      } catch (err) {
        return failure("Line " + cmd.line + ": " + (err as Error).message);
      }
      if (cmd.action === "move") moves++;
      else turns++;
      const stats = { moves, turns, steps };
      const last = i === commands.length - 1;
      yield {
        ...cmd,
        p,
        index,
        last,
        terminal:
          !!p.fallen || (last && (seen.has(poseKey(p)) || sense(b, p).at_goal)),
        stats,
      };
      if (p.fallen) return failure("Line " + cmd.line + ": " + fallMessage);
      if (sense(b, p).at_goal) return stats;
    }
  }
}
export function verify(boards: Board[], table: Table) {
  return boards.map((b) => {
    const gen = navigate(b, table);
    for (;;) {
      const item = gen.next();
      if (item.done) return item.value;
    }
  });
}
