/**
 * Authoritative Binary Search Concept Card, Practice Problem Bank,
 * Reference Solution Generator, and Challenge Rules.
 */

export const CHALLENGE_LIMITS = {
  maxTurns: 3,
  maxHints: 2,
  maxClarifications: 1,
  maxHintsAfterClarification: 1,
} as const;

export const UNDERSTANDING_LABELS = {
  DEMONSTRATED: "Demonstrated Understanding",
  DEVELOPING: "Developing",
  GETTING_STARTED: "Getting Started",
} as const;

export type UnderstandingLabel =
  (typeof UNDERSTANDING_LABELS)[keyof typeof UNDERSTANDING_LABELS];

export interface ReferenceIteration {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  arrayMid: number;
  decision: string;
  nextLow: number;
  nextHigh: number;
  found: boolean;
}

export interface PracticeProblemSpec {
  id: string;
  title: string;
  difficulty: string;
  array: number[];
  target: number;
  prompt: string;
  requiredElements: string[];
  iterations: ReferenceIteration[];
  foundAtIndex: number | null;
  middleElementsInspected: number;
  midSequence: number[];
  searchSuccessful: boolean;
  referenceSolutionMarkdown: string;
}

const DEFAULT_REQUIRED_ELEMENTS = [
  "The initial values of low and high.",
  "The mid index and corresponding array element in every iteration.",
  "How low or high changes after each comparison.",
  "The final index at which the target is found (or why the search ends).",
  "The number of middle elements inspected.",
];

export function buildBinarySearchProblem(args: {
  id: string;
  title: string;
  difficulty: string;
  array: number[];
  target: number;
  prompt?: string;
  requiredElements?: string[];
}): PracticeProblemSpec {
  const { id, title, difficulty, array, target } = args;
  const iterations: ReferenceIteration[] = [];
  let low = 0;
  let high = array.length - 1;
  let foundAtIndex: number | null = null;
  let step = 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const arrayMid = array[mid];
    let decision: string;
    let nextLow = low;
    let nextHigh = high;
    let found = false;

    if (arrayMid === target) {
      decision = `Target found at index ${mid}.`;
      found = true;
      foundAtIndex = mid;
    } else if (arrayMid < target) {
      nextLow = mid + 1;
      decision = `${target} is greater than ${arrayMid}. Set low = ${nextLow}.`;
    } else {
      nextHigh = mid - 1;
      decision = `${target} is smaller than ${arrayMid}. Set high = ${nextHigh}.`;
    }

    iterations.push({
      iteration: step,
      low,
      high,
      mid,
      arrayMid,
      decision,
      nextLow,
      nextHigh,
      found,
    });

    if (found) break;
    low = nextLow;
    high = nextHigh;
    step += 1;
  }

  const midSequence = iterations.map((it) => it.mid);
  const middleElementsInspected = iterations.length;
  const searchSuccessful = foundAtIndex !== null;

  const tableRows = iterations
    .map((it) => {
      const actionText = it.found
        ? `\`array[${it.mid}] === ${target}\` -> target found`
        : it.arrayMid < target
          ? `${target} is greater than ${it.arrayMid} -> set \`low = ${it.nextLow}\``
          : `${target} is smaller than ${it.arrayMid} -> set \`high = ${it.nextHigh}\``;
      return `| ${it.iteration} | ${it.low} | ${it.high} | ${it.mid} | ${it.arrayMid} | ${actionText} |`;
    })
    .join("\n");

  const finalOutcomeLine = searchSuccessful
    ? `- **Found at index:** \`${foundAtIndex}\``
    : `- **Result:** Target not present (\`low = ${low} > high = ${high}\`, search terminates)`;

  const referenceSolutionMarkdown = `Here is the complete worked trace for locating \`${target}\` in \`[${array.join(", ")}]\`:

**Initial range:** \`low = 0\`, \`high = ${array.length - 1}\`

| Iteration | Low | High | Mid | Array[Mid] | Decision |
| :---: | :---: | :---: | :---: | :---: | :--- |
${tableRows}

**Final result:**
- **Target element:** \`${target}\`
${finalOutcomeLine}
- **Middle elements inspected:** \`${middleElementsInspected}\` (indices ${midSequence.map((m) => `\`${m}\``).join(", ")})
- **Search successful:** ${searchSuccessful ? "Yes" : "No"}`;

  return {
    id,
    title,
    difficulty,
    array: [...array],
    target,
    prompt: args.prompt ?? "Explain how Binary Search locates the target.",
    requiredElements: args.requiredElements ?? [
      "The initial values of low and high.",
      "The mid index and corresponding array element in every iteration.",
      "How low or high changes after each comparison.",
      searchSuccessful
        ? "The final index at which the target is found."
        : "Why the search terminates when low > high (target not found).",
      "The number of middle elements inspected.",
    ],
    iterations,
    foundAtIndex,
    middleElementsInspected,
    midSequence,
    searchSuccessful,
    referenceSolutionMarkdown,
  };
}

export const PROBLEM_BANK: readonly PracticeProblemSpec[] = [
  buildBinarySearchProblem({
    id: "bs-1",
    title: "Challenge 1 · Standard 9-Element Trace",
    difficulty: "Beginner Friendly",
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    requiredElements: [
      "The initial values of low and high.",
      "The mid index and corresponding array element in every iteration.",
      "How low or high changes after each comparison.",
      "The final index at which the target is found.",
      "The number of middle elements inspected.",
    ],
  }),
  buildBinarySearchProblem({
    id: "bs-2",
    title: "Challenge 2 · Left-Half Boundary Narrowing",
    difficulty: "Beginner Friendly",
    array: [4, 9, 15, 22, 28, 35, 44, 51, 63],
    target: 15,
  }),
  buildBinarySearchProblem({
    id: "bs-3",
    title: "Challenge 3 · Compact Array Search",
    difficulty: "Intermediate",
    array: [2, 6, 11, 18, 24, 29, 37],
    target: 29,
  }),
  buildBinarySearchProblem({
    id: "bs-4",
    title: "Challenge 4 · Absent Target Termination",
    difficulty: "Intermediate",
    array: [1, 4, 7, 10, 13],
    target: 6,
    prompt: "Explain how Binary Search determines whether the target is present.",
    requiredElements: DEFAULT_REQUIRED_ELEMENTS,
  }),
  buildBinarySearchProblem({
    id: "bs-5",
    title: "Challenge 5 · Upper Boundary Edge Case",
    difficulty: "Challenge",
    array: [5, 11, 14, 19, 25, 32, 41, 49],
    target: 49,
  }),
];

export function getProblemByIndex(index: number): PracticeProblemSpec {
  const safeIndex =
    ((index % PROBLEM_BANK.length) + PROBLEM_BANK.length) % PROBLEM_BANK.length;
  return PROBLEM_BANK[safeIndex];
}

export const DEFAULT_PROBLEM = PROBLEM_BANK[0];

export const PRACTICE_PROBLEM = {
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56] as const,
  target: 31,
  prompt: "Explain how Binary Search locates the target.",
  requiredElements: DEFAULT_PROBLEM.requiredElements,
} as const;

export const REFERENCE_ITERATIONS = DEFAULT_PROBLEM.iterations;

export const REFERENCE_FINAL_RESULT = {
  target: 31,
  foundAtIndex: 5,
  middleElementsInspected: 3,
  midSequence: [4, 6, 5] as const,
  searchSuccessful: true,
} as const;

export const REFERENCE_SOLUTION_MARKDOWN =
  DEFAULT_PROBLEM.referenceSolutionMarkdown;

export const CONCEPT_CARD = {
  title: "Concept Card — Binary Search",
  learningObjective:
    "By the end of the learning interaction, the learner should be able to explain how Binary Search works on a sorted array, trace the changes to its search boundaries, and identify the position of a target element.",
  whatIsBinarySearch: [
    "Binary Search is an efficient searching algorithm used to find an element in a sorted collection.",
    "Instead of checking every element one by one, it repeatedly divides the search range into two halves.",
  ],
  howItWorks: [
    "Initialise low to the first index and high to the last index.",
    "Calculate the middle index: mid = floor((low + high) / 2).",
    "Compare the middle element with the target:",
    "  • If the middle element equals the target, the element has been found.",
    "  • If the middle element is smaller than the target, continue searching the right half by updating low = mid + 1.",
    "  • If the middle element is greater than the target, continue searching the left half by updating high = mid - 1.",
    "Repeat while low <= high.",
    "If low > high, the target is not present.",
  ],
  importantPoints: [
    "The input must be sorted in ascending order.",
    "Array indexing starts from zero.",
    "Each iteration eliminates approximately half of the remaining search range.",
    "Time complexity: O(log n).",
    "Auxiliary space for the iterative approach: O(1).",
    "This card assumes that all array elements are distinct.",
  ],
  evaluationCheckpoints: [
    "Why Binary Search requires sorted input.",
    "How the middle index is calculated.",
    "Why one half of the search range can be discarded.",
    "How low and high are updated.",
    "Why the algorithm terminates when the target is found or the search range becomes invalid.",
  ],
  nextStepExtensions: [
    "Trace Binary Search on an absent target (for example, searching for 6 in [1, 4, 7, 10, 13]) to practice observing when low > high terminates the search.",
    "Practice recalculating mid = floor((low + high) / 2) and boundary updates (low = mid + 1, high = mid - 1) across a full trace.",
    "Review why Binary Search requires an ascending sorted array and how each comparison eliminates half the remaining range in O(log n) time.",
  ],
} as const;
