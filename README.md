# GridPilot

**[Play GridPilot in your browser](https://playgridpilot.pages.dev/)**

Write Python to steer a rover through 18 three-dimensional mazes. Start with a few movement commands, then teach the rover to make decisions using only three sensors. Later puzzles introduce movable boxes, exposed edges and pressure-operated doors.

GridPilot runs on the player's device. No account, Python installation or backend is required. For the best experience, use a desktop browser with WebGL 2 and IndexedDB enabled.

## Your first run

1. Open **Campaign** and read the level tutorial. Reopen it anytime with **Tutorial**.
2. In `main.py`, try the short example below. Press **Step** to watch one instruction at a time.
3. Watch the sensor panel as the rover turns. Extend your script, then press **Run** to try the route. Reach the checkered flag to unlock the next level.

```python
move()
turn_left()
```

A move advances one tile. A turn rotates the rover 90 degrees in place. Left and right are always relative to the rover, even when you rotate the camera.

## Campaign

| Levels | Chapter | What you'll practice |
| --- | --- | --- |
| 01–03 | First Steps | Write movement sequences and repeat commands with loops. |
| 04–06 | Making Decisions | Read sensors and choose a branch with `if`, `elif` and `else`. |
| 07–09 | Navigation Rules | Recover from dead ends and decide which exit to prefer. |
| 10–12 | Autonomous Navigation | Debug repeated decisions in larger mazes. |
| 13–15 | Moving Boxes | Push boxes and recognize exposed edges. |
| 16–18 | Pressure Plates | Keep plates covered to hold doors open. |

### Script mode

Levels 1–3 run your script from top to bottom. The teaching interpreter supports numbers, strings, booleans, variables, arithmetic, comparisons, conditionals, `while`, `for` with `range()`, `break`, `continue`, functions with positional arguments, `return` and `print()`. Use **Variables** and **Console** to follow the program. Imports, filesystem access and external libraries are unavailable.

### Autonomous mode

From level 4, define a single parameterless function called `navigate()`. The game calls it again after each decision with fresh sensor readings. Try this example to see how turning changes what the rover sees.

```python
def navigate():
    if front_clear():
        move()
    elif right_clear():
        turn_right()
    else:
        turn_left()
```

Check sensors before acting. Each decision can turn up to twice and optionally move once. Use `and`, `or`, `not` and a bare `return` to control the branches. The rule has no counters, loops, coordinates or memory between calls.

**Step** runs one decision. **Decisions** highlights the active sensor combination and flags missing actions. Hover over a decision to see its source lines. If the rover returns to the same tile and heading with the same box layout, the simulator stops because the rule would repeat.

### Commands and sensors

| Python | Effect |
| --- | --- |
| `move()` | Advance one tile, pushing a single box if there is space. |
| `turn_left()`, `turn_right()` | Rotate in place. |
| `left_clear()`, `front_clear()`, `right_clear()` | Return a boolean. Unoccupied plates and open doors count as clear. Boxes count as occupied. |
| `left_tile()`, `front_tile()`, `right_tile()` | Return `"clear"`, `"wall"`, `"box"`, `"edge"`, `"plate"` or `"door"`. Rocks read as walls. Open doors read as clear. |
| `at_goal()`, `print(value)` | Check the flag or print to the console in script mode. |

Use a comparison such as `front_tile() == "box"` to distinguish a box from a wall. Each sensor sees only the adjacent tile. Pushing a box over an open edge removes it. Driving the rover over the edge ends the run. All pressure plates must hold boxes at the same time to open the doors.

### Controls

- **Ctrl/⌘ + Enter** runs or pauses. **F10** steps. **Escape** pauses or exits the expanded view.
- Drag to orbit, right-drag to pan and scroll to zoom. The camera menu includes top-down and follow views.
- **Reset** restores the original layout. Editing code resets playback.

## Sandbox and saves

Paint a map from 5×5 to 50×50 tiles. Replace a border wall with floor to create an open edge. Choose **Test map** to switch between script and autonomous modes. Each mode keeps a separate draft. In script mode, click the maze and use the arrow keys to drive manually.

Progress, code and custom maps live in IndexedDB for the current browser profile and website address. Localhost and the hosted demo have separate saves. **Export map** saves the layout only. Copy important code separately before clearing browser data.

A version 1 map contains exactly three fields.

```json
{
  "version": 1,
  "name": "Corner",
  "rows": ["#####", "#..F#", "#.#.#", "#>..#", "#####"]
}
```

Use `.` for floor, `#` for wall, `R` for rock, `C` for box, `P` for plate, `D` for door and `F` for the finish. Place exactly one rover using `^`, `>`, `v` or `<`. The route checker has a limited search budget. A large puzzle can pass validation without a confirmed route, and a reachable map may still require memory to solve.

## Local development

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To build and preview the production site, run

```sh
npm run build
npm run preview -- --host 127.0.0.1
```

### Tests

```sh
npx vitest run --dir src
npm run build
npx playwright install chromium firefox webkit
npm run e2e -- --project=chromium
```

Run `npm run e2e` for the full browser suite. The Chrome project also requires Google Chrome installed locally. Playwright uses port 4185. Rebuild after source changes so browser tests exercise the latest production bundle.

### Architecture

| Area | Entry points |
| --- | --- |
| React interface, CodeMirror editor and Three.js scene | [App](src/main.tsx), [Editor](src/Editor.tsx), [Scene](src/Scene.tsx) |
| Levels, movement and sensor rules | [Simulation](src/game.ts), [Navigation](src/navigation.ts) |
| Restricted Python subset and decision tables | [Interpreter](src/python.ts), [Rule compiler](src/rules.ts), [Web Worker](src/runner.worker.ts) |
| Local saves, playback and map editing | [Session](src/session.ts), [Sandbox](src/Sandbox.tsx) |

Player input is parsed with Lezer and evaluated by an allowlisted interpreter in a browser Web Worker. The simulation applies movement and collision rules. Limits include 32 KiB of source, 100,000 instructions, 10,000 actions and bounded output. These application limits do not guarantee a fixed memory ceiling. Review changes to the interpreter and content security policy carefully.

### Deployment

For Cloudflare Pages, use `npm run build` and publish only `dist/` at the site root. The build copies [the response headers](public/_headers) into that directory. Other hosts should serve the same policies over HTTPS. The game needs no private environment variables. Keep credentials out of client code, public assets and browser-visible build variables.

## Development priorities

1. **Make map validation explicit.** Distinguish a confirmed route, an impossible route and a search that ran out of budget. Show the result in Sandbox and test all three cases.
2. **Make decisions easier to inspect.** Pin the current sensor readings and filter the 216 possible tile combinations by direction, missing actions or blocked moves.
3. **Back up player work.** Add a versioned export for drafts, progress and custom maps. Preview conflicts before restoring and never run imported code automatically.
4. **Add a replay timeline.** Let players rewind a decision and inspect the sensor readings, source line and box positions that led to a collision or loop.
5. **Expand puzzle design.** Introduce color-matched plate and door groups while keeping existing maps on a single circuit. Test every new campaign puzzle with a sensor-only solution.
