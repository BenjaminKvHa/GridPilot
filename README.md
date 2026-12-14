# GridPilot

Write a navigation program, watch the rover move and solve 18 campaign mazes. Sandbox supports named maps and version 1 JSON map files. No backend is required. Use a desktop browser with WebGL 2 and IndexedDB enabled.

## Local development

Use Node 24 and npm. Run `npm ci` and `npm run dev`. Use `npm run build` followed by `npm run preview -- --host 127.0.0.1` to serve the production build on port 4173. Each origin has its own local saves.

Run `npm test` for interpreter and simulation tests. After building, use `npx playwright install chromium firefox webkit` and `npm run e2e` for browser tests. The chrome project also expects installed Google Chrome. Use `npm run e2e -- --project=chromium` to test only bundled Chromium.

## Play

A movement advances one tile. A turn rotates 90 degrees. Sensors check adjacent tiles relative to the rover. Reach the flag to stop immediately. Code changes reset playback. Run always restarts a finished program. In script mode, Step executes one statement or loop test. Use the Variables tab for local values. The camera supports drag, secondary drag and scroll. Control or Command + Enter toggles playback, F10 steps and Escape pauses. In sandbox script mode, click the maze before using arrow keys to drive manually.

Try this for the first level.

```python
def travel(n):
    for i in range(n):
        move()

travel(3)
turn_left()
travel(4)
turn_right()
travel(3)
```

## Autonomous navigation

Levels 1–3 use Python scripts. Levels 4–18 require one sensor-only rule. In Sandbox, choose **Test map** and switch between Python script and Autonomous. Each mode keeps its own draft. Older campaign code remains available in **Saved code** and previous unlocks are preserved.

```python
def navigate():
    if front_clear():
        move()
    else:
        turn_left()
```

The game calls navigate() repeatedly. Use left_clear(), front_clear(), right_clear(), and, or, not, if, elif, else and an optional bare return. Test sensors before acting. A decision may turn up to twice and optionally move once. A turn never moves the rover on its own. Step animates one decision. The Decisions panel shows eight combinations for boolean rules or 216 for rules that compare tile names. Hover over a decision for its source lines.

**Run** plays the current map. Reach the flag to unlock the next level. Each level opens a short tutorial on the first visit. Reopen it using **Tutorial** for an example and an optional question. The simulator stops on collision, an empty decision or a repeated position, heading and box layout at a decision boundary. Arbitrary sandbox maps are not guaranteed to admit memoryless solutions.

The worker checks and compiles a bounded decision table. Playback and verification use the same simulation generator. No coordinates, draft history, map index, counters or writable state are available to the rule. Tests search sensor tables for a shared solution for each set of five maps. Map fixtures and saves are local and can be inspected or altered by the browser owner.

## Script mode Python subset

Use move(), turn_left(), turn_right(), front_clear(), left_clear(), right_clear(), at_goal() and print(). Use simple variable names and decimal integers, booleans, plain quoted strings, arithmetic (+ - * / // %), comparisons, boolean operators, if/elif/else, while, for with range, break, continue and top-level functions with positional arguments and return. Use a separate comparison on each side of and. Numbers use JavaScript precision with safe magnitude limits. This is a teaching interpreter with a smaller grammar and different error handling from CPython.

## Boxes, open edges and doors

Levels 13–15 introduce pushing and open edges. Levels 16–18 add pressure plates. Sandbox supports the same mechanics in both programming modes. Paint floor over a border wall to create an open edge.

Each of `left_tile()`, `front_tile()` and `right_tile()` returns one of "clear", "wall", "box", "edge", "plate" or "door". Rocks count as walls. The original clear checks return True for walkable floor, unoccupied plates and open doors. Closed doors read "door". A box on a plate reads "box".

```python
if front_tile() == "box":
    move()
```

Moving into one box pushes it forward if there is space. A box pushed over an edge disappears, but the rover remains on its old tile. Driving the rover over an edge ends the run. All plates must hold boxes at the same time to open the doors. Moving a box off its plate closes them. Reset restores the initial layout.

## Sandbox and storage

Maps have exactly three fields. For example

```json
{"version":1,"name":"Corner","rows":["#####","#..F#","#.#.#","#>..#","#####"]}
```

Use period for floor, # for wall, C for movable box, P for pressure plate, D for door, R for rock, F for finish and one rover from ^ > v <. Dimensions must be 5–50 on each axis. Map validation checks for a route with pushes. Large sandbox puzzles that reach the search budget may still be unsolvable. Local drafts may be unfinished. Layout export excludes programs, so copy important code separately before clearing browser data.

## Isolation and deployment

Serve dist at the site root over HTTPS. Apply public/_headers on hosts with header support. The build embeds an additional CSP in the HTML and bundles the trusted interpreter into a dedicated blob worker that inherits the document policy. Production disables outgoing connections. Development allows Vite's local reload connection. Do not deploy the development server.

Only trusted TypeScript executes in the worker. Lezer parses source, an allowlist checks it before stepping and a generator evaluates supported nodes using primitive values and scoped maps. The main thread sends only program text, controls and sensor booleans. It checks events and calculates collisions and completion independently. Reset destroys the worker.

Limits include 32 KiB source, 100,000 interpreter instructions, 10,000 actions, 32 call frames, 64 syntax levels, 256 variable slots, 4,096-character strings and five seconds of worker computation. Output is capped at 500 lines and 64 KiB. A watchdog stops unresponsive workers. These are application limits, not an operating-system memory quota. Review changes to the interpreter and CSP before exposing new capabilities. Client-side progress is editable by its owner.
