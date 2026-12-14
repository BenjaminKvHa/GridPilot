import { useState } from "react";
import { Check, Lightbulb } from "lucide-react";

type Lesson = {
  title: string;
  intro: string;
  example: string;
  notes: [string, string][];
  question: string;
  answers: [string, string];
  correct: number;
  why: string;
};
const lessons: Lesson[] = [
  {
    title: "Move and turn",
    intro:
      "Type one command per line in main.py. The rover follows them from top to bottom. The parentheses tell Python to run the command.",
    example: "move()\nturn_right()",
    notes: [
      ["move()", "Go forward one tile. A wall or obstacle stops your run."],
      ["turn_left()", "Face 90° to the left, staying on the same tile."],
      ["turn_right()", "Face 90° to the right, staying on the same tile."],
    ],
    question: "How many tiles does this example travel?",
    answers: ["One tile", "Two tiles"],
    correct: 0,
    why: "Only move() changes the tile. Try Step to watch one line at a time.",
  },
  {
    title: "Think from the rover’s seat",
    intro:
      "Left and right depend on which way the rover faces. Rotating the camera changes your view, but the rover still faces the same way.",
    example: "turn_left()\nmove()",
    notes: [
      [
        "turn_left()",
        "Turn first. Imagine looking out through the rover’s eyes.",
      ],
      [
        "move()",
        "Travel in the new direction. Changing the order changes the route.",
      ],
    ],
    question: "If the rover starts facing east, which way does it travel here?",
    answers: ["East", "North"],
    correct: 1,
    why: "A left turn from east points north. The next line moves the rover north.",
  },
  {
    title: "Repeat a command",
    intro:
      "A for loop lets you repeat a short piece of code. You can also write each move on its own line.",
    example: "for i in range(3):\n    move()\nturn_right()",
    notes: [
      [
        "range(3)",
        "Run the indented lines three times. The name i keeps count.",
      ],
      [
        "Indentation",
        "The colon starts a block. Use four spaces to put a line inside it. Align a line with for to leave the loop.",
      ],
    ],
    question: "On an open path, how many times does this example turn?",
    answers: ["Once", "Three times"],
    correct: 0,
    why: "Only move() is indented. The turn happens once after the loop finishes.",
  },
  {
    title: "Make a decision with if",
    intro:
      "From here on, write one rule inside navigate(). The game runs it again with fresh sensor readings after each decision.",
    example:
      "def navigate():\n    if front_clear():\n        move()\n    else:\n        turn_right()",
    notes: [
      [
        "front_clear()",
        "Returns True when the next tile is open and False when it is blocked. Checking never moves the rover.",
      ],
      [
        "if / else",
        "Python runs the lines under if when the test is True. Otherwise it runs the lines under else.",
      ],
      [
        "Indentation",
        "End each heading with a colon. Indent its instructions four more spaces. Line up else with if.",
      ],
    ],
    question: "In this example, what happens when the front is blocked?",
    answers: ["Turn and move", "Turn only"],
    correct: 1,
    why: "The else block contains only a turn. The game checks the sensors again before deciding what to do next.",
  },
  {
    title: "Read the side sensors",
    intro:
      "Each sensor checks one neighboring tile. A sensor tells you whether the tile is open, not whether it leads to the flag.",
    example: "if left_clear():\n    turn_left()\n    move()",
    notes: [
      ["left_clear()", "Check the tile on the rover’s left before turning."],
      [
        "right_clear()",
        "Check the tile on its right. Neither check changes the heading.",
      ],
      [
        "Two commands",
        "Both indented commands belong to the same decision. Add this kind of block inside navigate().",
      ],
    ],
    question: "If the left tile is blocked, which commands in this block run?",
    answers: ["Neither command", "Just move()"],
    correct: 0,
    why: "Python skips the entire indented block when the test is False. An else can give the rover something else to do.",
  },
  {
    title: "Choose between options",
    intro:
      "When more than one sensor reads Clear, the order of your checks matters. Use elif to ask another question only if the earlier test was False.",
    example:
      "if front_clear():\n    move()\nelif left_clear():\n    turn_left()",
    notes: [
      [
        "elif",
        "Short for “else if”. Python stops at the first True condition in the chain.",
      ],
      [
        "else",
        "An optional final block for when none of the tests passed. It takes no condition.",
      ],
    ],
    question: "If both tiles are clear in this example, what runs?",
    answers: ["Both commands", "Only move()"],
    correct: 1,
    why: "The front test succeeds, so Python skips the elif. Changing the order changes which choice wins.",
  },
  {
    title: "Check for a blocked path",
    intro:
      "The word not flips a yes or no answer. It lets you describe a blocked direction directly.",
    example: "if not right_clear():\n    turn_left()",
    notes: [
      ["not", "Turns True into False and False into True."],
      [
        "Turning in place",
        "Each turn rotates 90°. Two turns in the same direction rotate 180°. You can turn up to twice and optionally move once.",
      ],
    ],
    question: "If the right tile is open, does this example turn?",
    answers: ["Yes", "No"],
    correct: 1,
    why: "right_clear() is True, so not right_clear() is False. Python skips the turn.",
  },
  {
    title: "Combine sensor checks",
    intro:
      "You can ask two questions in the same if statement. Check all the directions you need before the first action.",
    example: "if left_clear() and front_clear():\n    move()",
    notes: [
      ["and", "Both checks must be True."],
      [
        "or",
        "At least one check must be True. This includes the case where both are True.",
      ],
    ],
    question:
      "Only the front is clear. Which operator would make the test True?",
    answers: ["or", "and"],
    correct: 0,
    why: "One True reading is enough for or. The example uses and, so it skips the move.",
  },
  {
    title: "Finish a decision with return",
    intro:
      "A bare return ends the current call to navigate(). The game then calls it again with fresh readings.",
    example:
      "if left_clear():\n    turn_left()\n    return\nif front_clear():\n    move()",
    notes: [
      [
        "return",
        "Skip the rest of this decision. It does not stop the whole run.",
      ],
      [
        "Sensor timing",
        "All checks must happen before actions in a single decision. A new decision can check the new heading.",
      ],
    ],
    question: "When the left is clear, does this call also check the front?",
    answers: ["Yes", "No"],
    correct: 1,
    why: "The turn is followed by return. The second if is skipped on this call.",
  },
  {
    title: "Trace a decision",
    intro:
      "Use Step to watch one complete decision. The highlighted row in Decisions shows which combination of sensor readings the rover is using.",
    example: "if right_clear():\n    turn_right()\n    move()",
    notes: [
      [
        "Step",
        "A single decision can contain several actions. Watch the heading and tile change separately.",
      ],
      [
        "Console",
        "Each action has a decision number and a line number. Use them to find the branch that ran.",
      ],
    ],
    question:
      "With a clear right tile, how many decisions does this block take?",
    answers: ["One", "Two"],
    correct: 0,
    why: "The turn and move are in the same block. The game takes a fresh reading after both actions.",
  },
  {
    title: "Recognize a navigation loop",
    intro:
      "The rule has no memory. The same three readings always produce the same decision. Compare the rover’s heading as well as its tile.",
    example: "if front_clear() or left_clear():\n    turn_right()",
    notes: [
      [
        "Same tile",
        "Facing another way can change which sensors see an opening.",
      ],
      [
        "Same tile and heading",
        "Returning to both at the start of a decision means the route will repeat. The simulator stops and explains why.",
      ],
    ],
    question:
      "Is revisiting a tile with a different heading enough to prove a loop?",
    answers: ["Yes", "No"],
    correct: 1,
    why: "A new heading can reveal a different path. Use Step and the sensor panel to compare the two visits.",
  },
  {
    title: "Check your rule for gaps",
    intro:
      "Three sensors, each with two possible readings, make eight combinations. Use Decisions to review how your rule responds to each one.",
    example:
      "if front_clear():\n    move()\nelif right_clear():\n    turn_right()",
    notes: [
      [
        "No action",
        "No command runs for that combination. Check whether your conditions cover it.",
      ],
      [
        "Blocked move",
        "A branch asks the rover to enter a blocked tile. Check which way it faces after any turns.",
      ],
    ],
    question: "Only the left tile is clear. What does the example do?",
    answers: ["Nothing", "Turn right"],
    correct: 0,
    why: "Neither test passes. An else block can handle cases that the earlier tests missed.",
  },
  {
    title: "Push a box",
    intro:
      "A wooden box moves when the rover drives into it. The rover takes its old tile and the box slides one tile ahead.",
    example: 'if front_tile() == "box":\n    move()',
    notes: [
      [
        "front_tile()",
        "Returns a word describing the next tile. Use == to compare it with a word in quotes.",
      ],
      [
        "front_clear()",
        "Returns False for a box. A push only works if the next space beyond the box is free or off the map.",
      ],
    ],
    question:
      "A box is against a wall. What happens if you push it toward the wall?",
    answers: ["It moves", "The run stops"],
    correct: 1,
    why: "Boxes cannot go through walls, rocks, closed doors or other boxes.",
  },
  {
    title: "Approach from the side",
    intro:
      "All three sensors can tell you what is next to the rover. They read one tile each, relative to the current heading.",
    example: 'if right_tile() == "box":\n    turn_right()',
    notes: [
      [
        "left_tile()",
        "Checks the tile to the left. Use right_tile() for the other side.",
      ],
      [
        "Direction",
        "A push always goes straight ahead. Turning alone changes what the front sensor sees.",
      ],
    ],
    question: "In the example, does the box move when the rover turns?",
    answers: ["No", "Yes"],
    correct: 0,
    why: "Only move() can push a box. The next decision uses the new heading.",
  },
  {
    title: "Spot an open edge",
    intro:
      "Black and gold stripes mark an unprotected edge. Boxes can fall off the map. The rover can fall too, which ends the run.",
    example: 'if front_tile() == "edge":\n    turn_right()',
    notes: [
      [
        '"edge"',
        'The next tile is outside the map. A wall or rock reads "wall" instead.',
      ],
      [
        "After a push",
        "A falling box disappears. The rover stays on the last floor tile until its next command.",
      ],
    ],
    question: "Can you see the edge behind a box with front_tile()?",
    answers: ["Yes", "No"],
    correct: 1,
    why: "The sensor sees only the adjacent box. After a push, it checks the newly exposed tile.",
  },
  {
    title: "Power a door",
    intro:
      "A gold pressure plate needs a box to hold it down. The striped door retracts when every plate is covered.",
    example: 'if left_tile() == "door":\n    turn_right()',
    notes: [
      [
        '"plate"',
        "An empty plate is safe to drive over. The rover alone cannot activate it.",
      ],
      [
        '"door"',
        'A closed door blocks movement. An open door reads "clear" and passes the usual clear check.',
      ],
    ],
    question: "What happens when the box slides off the plate?",
    answers: ["The door closes", "It stays open"],
    correct: 0,
    why: "The plate needs continuous pressure from a box. Reset restores every starting position.",
  },
  {
    title: "Coordinate several plates",
    intro:
      "All plates on the board share one circuit. The indicator above the maze shows how many have a box on them.",
    example: 'if right_tile() == "plate":\n    turn_right()',
    notes: [
      [
        "Occupied plates",
        'A covered plate reads "box". The sensor reports the object on top.',
      ],
      [
        "Door state",
        "A door is open only while every plate is covered at the same time.",
      ],
    ],
    question:
      "Two plates, one box on a plate. Can the rover pass through a door?",
    answers: ["Yes", "No"],
    correct: 1,
    why: "Every plate needs a different box. Driving over a plate does not hold it down.",
  },
  {
    title: "Read a changing maze",
    intro:
      "The same tile may look different after a push. A box can disappear over an edge or change what the rover sees at a door.",
    example: 'if left_clear() and front_tile() == "edge":\n    turn_left()',
    notes: [
      [
        "Combine readings",
        "Use and to require both tests. Use or when either test is enough.",
      ],
      [
        "Decisions",
        "The highlighted row shows the inputs for one decision. Use Step and the console to connect a push to the next reading.",
      ],
    ],
    question: "Does returning to the same tile and heading always mean a loop?",
    answers: ["No", "Yes"],
    correct: 0,
    why: "Boxes may have moved. GridPilot checks their positions as well as the rover’s tile and heading.",
  },
];
export function Tutorial({
  index,
  close,
}: {
  index: number;
  close: () => void;
}) {
  const lesson = lessons[index];
  const [answer, choose] = useState<number>();
  return (
    <section className="lesson">
      <h3>{lesson.title}</h3>
      <p>{lesson.intro}</p>
      <pre>
        <code>
          {lesson.example
            .split(/(\b(?:def|if|elif|else|and|or|not|for|in|return)\b)/)
            .map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t))}
        </code>
      </pre>
      <dl>
        {lesson.notes.map(([term, meaning]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      <div className="quiz">
        <strong>Quick check · Optional</strong>
        <p>{lesson.question}</p>
        <div className="row">
          {lesson.answers.map((a, i) => (
            <button
              key={i}
              aria-pressed={answer === i}
              onClick={() => choose(i)}
            >
              {a}
            </button>
          ))}
        </div>
        <p aria-live="polite">
          {answer !== undefined && (
            <>
              <b>
                {answer === lesson.correct
                  ? "Correct! "
                  : "Take another look. "}
              </b>
              {lesson.why}
            </>
          )}
        </p>
      </div>
      <footer>
        <span>
          <Lightbulb />
          Reopen with Tutorial anytime.
        </span>
        <button className="primary" onClick={close}>
          <Check />
          Got it
        </button>
      </footer>
    </section>
  );
}
