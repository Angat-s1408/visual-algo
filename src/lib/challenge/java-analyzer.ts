import type {
  CustomExecutionStep,
  CustomQuestionInput,
  CustomQuestionSpec,
} from "@/lib/tutor/schemas";

export interface JavaPreset {
  id: string;
  title: string;
  code: string;
  question: string;
}

export const JAVA_PRESETS: JavaPreset[] = [
  {
    id: "java-binary-search",
    title: "Java Binary Search",
    code: `int[] arr = {3, 8, 12, 17, 23, 31, 38, 42, 56};
int target = 31;
int low = 0, high = arr.length - 1;
while (low <= high) {
  int mid = low + (high - low) / 2;
  if (arr[mid] == target) {
    System.out.println("Found at index " + mid);
    break;
  } else if (arr[mid] < target) {
    low = mid + 1;
  } else {
    high = mid - 1;
  }
}`,
    question:
      "Trace this Java Binary Search snippet step by step and find the printed output.",
  },
  {
    id: "java-max-element",
    title: "Java Array Maximum",
    code: `int[] arr = {14, 7, 29, 18, 42, 11};
int max = arr[0];
for (int i = 1; i < arr.length; i++) {
  if (arr[i] > max) {
    max = arr[i];
  }
}
System.out.println("Max = " + max);`,
    question:
      "Trace how `max` and `i` change in each iteration of this Java loop and give the final output.",
  },
  {
    id: "java-two-pointer-sum",
    title: "Java Two-Pointer Pair Sum",
    code: `int[] arr = {2, 5, 8, 11, 14, 19};
int target = 19;
int left = 0, right = arr.length - 1;
while (left < right) {
  int sum = arr[left] + arr[right];
  if (sum == target) {
    System.out.println("Pair: " + arr[left] + " + " + arr[right]);
    break;
  } else if (sum < target) {
    left++;
  } else {
    right--;
  }
}`,
    question:
      "Trace `left`, `right`, and `sum` on each iteration until the target pair is found.",
  },
];

function findLineNumber(lines: string[], pattern: RegExp, fallback = 1): number {
  const idx = lines.findIndex((line) => pattern.test(line));
  return idx >= 0 ? idx + 1 : fallback;
}

function parseJavaArray(code: string): number[] | null {
  const match = code.match(
    /(?:int\s*\[\s*\]\s*\w+\s*=\s*(?:new\s+int\s*\[\s*\]\s*)?\{([^}]+)\}|\{\s*(-?\d+(?:\s*,\s*-?\d+)+)\s*\})/
  );
  const raw = match?.[1] ?? match?.[2];
  if (!raw) return null;
  const nums = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  return nums.length >= 2 ? nums.slice(0, 14) : null;
}

function parseIntLiteral(code: string, namePattern: string): number | null {
  const rx = new RegExp(`(?:int\\s+)?(?:${namePattern})\\s*=\\s*(-?\\d+)`);
  const m = code.match(rx);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) ? val : null;
}

/**
 * Deterministic Java execution tracer that converts common Java algorithms
 * (Binary Search, Two-Pointer, Array Max/Sum/Linear Search, Loops) or general
 * code snippets into animated step-by-step visualization traces.
 */
export function buildDeterministicCustomQuestion(
  input: CustomQuestionInput
): CustomQuestionSpec {
  const rawCode = input.code.trim();
  const rawQuestion = input.question.trim();
  const language = input.language ?? (rawCode ? "java" : "concept");
  const code = rawCode || JAVA_PRESETS[0].code;
  const lines = code.split("\n");
  const arr = parseJavaArray(code);

  // 1. Java Binary Search pattern
  if (
    arr &&
    (/\bmid\b/.test(code) || /\bbinary/i.test(code + " " + rawQuestion)) &&
    /\blow\b|\bleft\b/.test(code) &&
    /\bhigh\b|\bright\b/.test(code)
  ) {
    const target =
      parseIntLiteral(code, "target|key|x") ??
      parseIntLiteral(rawQuestion, "target|find|search\\s+for") ??
      arr[Math.floor((arr.length * 2) / 3)];
    const sortedArr = [...arr].sort((a, b) => a - b);
    const steps: CustomExecutionStep[] = [];
    const initLine = findLineNumber(lines, /\blow\b|\bhigh\b/, 1);
    const whileLine = findLineNumber(lines, /\bwhile\b/, initLine + 1);
    const midLine = findLineNumber(lines, /\bmid\s*=/, whileLine + 1);
    const foundLine = findLineNumber(
      lines,
      /println|return\s+mid/,
      midLine + 2
    );
    const lowUpLine = findLineNumber(
      lines,
      /\blow\s*=|\bleft\s*=/,
      midLine + 4
    );
    const highDownLine = findLineNumber(
      lines,
      /\bhigh\s*=|\bright\s*=/,
      midLine + 6
    );

    let low = 0;
    let high = sortedArr.length - 1;
    let stepNum = 1;
    let foundIdx: number | null = null;
    const eliminated = new Set<number>();

    steps.push({
      stepNumber: stepNum++,
      lineNumber: initLine,
      headline: `Initialize bounds low = 0, high = ${high}`,
      explanation: `Start with the full sorted array of length ${sortedArr.length} searching for target ${target}.`,
      variables: { low, high, target },
      arrayValues: sortedArr,
      activeIndices: Array.from({ length: sortedArr.length }, (_, i) => i),
      eliminatedIndices: [],
      foundIndex: null,
    });

    while (low <= high && steps.length < 12) {
      const mid = Math.floor((low + high) / 2);
      const val = sortedArr[mid];
      steps.push({
        stepNumber: stepNum++,
        lineNumber: midLine,
        headline: `Compute mid = ${mid} -> arr[${mid}] = ${val}`,
        explanation: `floor((${low} + ${high}) / 2) = ${mid}. Compare arr[${mid}] (${val}) with target (${target}).`,
        variables: { low, high, mid, [`arr[${mid}]`]: val, target },
        arrayValues: sortedArr,
        activeIndices: [mid],
        eliminatedIndices: Array.from(eliminated),
        foundIndex: null,
      });

      if (val === target) {
        foundIdx = mid;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: foundLine,
          headline: `Match found at index ${mid}`,
          explanation: `arr[${mid}] == ${target}, so Binary Search succeeds and prints index ${mid}.`,
          variables: { low, high, mid, result: mid },
          arrayValues: sortedArr,
          activeIndices: [mid],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: mid,
          consoleOutput: `Found at index ${mid}`,
        });
        break;
      } else if (val < target) {
        for (let i = low; i <= mid; i += 1) eliminated.add(i);
        low = mid + 1;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: lowUpLine,
          headline: `${val} < ${target}: move low = ${low}`,
          explanation: `Left half [${0}..${mid}] cannot contain ${target}, so advance low to ${low}.`,
          variables: { low, high, mid, target },
          arrayValues: sortedArr,
          activeIndices: low <= high ? [low, high] : [],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: null,
        });
      } else {
        for (let i = mid; i <= high; i += 1) eliminated.add(i);
        high = mid - 1;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: highDownLine,
          headline: `${val} > ${target}: move high = ${high}`,
          explanation: `Right half [${mid}..${sortedArr.length - 1}] is too large, so narrow high to ${high}.`,
          variables: { low, high, mid, target },
          arrayValues: sortedArr,
          activeIndices: low <= high ? [low, high] : [],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: null,
        });
      }
    }

    const finalOutput =
      foundIdx !== null ? `Found at index ${foundIdx}` : "Target not found (-1)";

    return {
      id: `custom-${Date.now()}`,
      title: input.title?.trim() || "Java Binary Search Trace",
      language,
      code,
      question:
        rawQuestion ||
        `Trace this Java Binary Search on [${sortedArr.join(", ")}] for target ${target}.`,
      conceptSummary:
        "Binary Search maintains [low..high], inspects mid = low + (high - low) / 2, and halves the remaining range on every comparison.",
      checklistLabels: [
        "Initial search bounds (low and high)",
        "Mid index and array[mid] check per iteration",
        "Correct boundary update (low or high)",
        "Final index or termination condition",
        "Final console / return output",
      ],
      steps,
      finalOutput,
      finalAnswerMarkdown: `### Java Execution Summary\n\n- **Target:** \`${target}\`\n- **Steps Executed:** ${steps.length}\n- **Final Output:** \`${finalOutput}\``,
    };
  }

  // 2. Java Two-Pointer Pair Sum pattern
  if (arr && /\bleft\b/.test(code) && /\bright\b/.test(code) && /\bsum\b/.test(code)) {
    const target =
      parseIntLiteral(code, "target|sumTarget") ??
      arr[0] + arr[arr.length - 1];
    const steps: CustomExecutionStep[] = [];
    const initLine = findLineNumber(lines, /\bleft\b|\bright\b/, 1);
    const sumLine = findLineNumber(lines, /\bsum\s*=/, initLine + 2);
    const foundLine = findLineNumber(lines, /println|return/, sumLine + 2);
    const leftLine = findLineNumber(lines, /left\+\+|left\s*=/, sumLine + 4);
    const rightLine = findLineNumber(lines, /right--|right\s*=/, sumLine + 6);

    let left = 0;
    let right = arr.length - 1;
    let stepNum = 1;
    const eliminated = new Set<number>();
    let finalOutput = "No pair found";

    steps.push({
      stepNumber: stepNum++,
      lineNumber: initLine,
      headline: `Initialize left = 0, right = ${right}`,
      explanation: `Two pointers start at opposite ends of [${arr.join(", ")}] looking for pair sum ${target}.`,
      variables: { left, right, target },
      arrayValues: arr,
      activeIndices: [left, right],
      eliminatedIndices: [],
      foundIndex: null,
    });

    while (left < right && steps.length < 12) {
      const sum = arr[left] + arr[right];
      steps.push({
        stepNumber: stepNum++,
        lineNumber: sumLine,
        headline: `sum = arr[${left}] (${arr[left]}) + arr[${right}] (${arr[right]}) = ${sum}`,
        explanation: `Compare current pair sum ${sum} with target ${target}.`,
        variables: { left, right, sum, target },
        arrayValues: arr,
        activeIndices: [left, right],
        eliminatedIndices: Array.from(eliminated),
        foundIndex: null,
      });

      if (sum === target) {
        finalOutput = `Pair: ${arr[left]} + ${arr[right]}`;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: foundLine,
          headline: `Target sum ${target} matched!`,
          explanation: `arr[${left}] + arr[${right}] == ${target}. Print "${finalOutput}" and break.`,
          variables: { left, right, sum, result: finalOutput },
          arrayValues: arr,
          activeIndices: [left, right],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: left,
          consoleOutput: finalOutput,
        });
        break;
      } else if (sum < target) {
        eliminated.add(left);
        left += 1;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: leftLine,
          headline: `${sum} < ${target}: increment left -> ${left}`,
          explanation: `Sum is too small, so move left pointer right to increase sum.`,
          variables: { left, right, target },
          arrayValues: arr,
          activeIndices: [left, right],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: null,
        });
      } else {
        eliminated.add(right);
        right -= 1;
        steps.push({
          stepNumber: stepNum++,
          lineNumber: rightLine,
          headline: `${sum} > ${target}: decrement right -> ${right}`,
          explanation: `Sum is too large, so move right pointer left to decrease sum.`,
          variables: { left, right, target },
          arrayValues: arr,
          activeIndices: [left, right],
          eliminatedIndices: Array.from(eliminated),
          foundIndex: null,
        });
      }
    }

    return {
      id: `custom-${Date.now()}`,
      title: input.title?.trim() || "Java Two-Pointer Pair Sum",
      language,
      code,
      question:
        rawQuestion ||
        `Trace the two pointers left and right on [${arr.join(", ")}] to find sum ${target}.`,
      conceptSummary:
        "Two pointers converge inward from both ends of a sorted array in O(n) time.",
      checklistLabels: [
        "Initial left and right pointer positions",
        "Sum calculated at each step",
        "Correct pointer movement (left++ or right--)",
        "Stopping condition when sum == target",
        "Final printed output",
      ],
      steps,
      finalOutput,
      finalAnswerMarkdown: `### Java Two-Pointer Result\n\n- **Final Output:** \`${finalOutput}\``,
    };
  }

  // 3. Java Array Loop (Max / Sum / Traversal)
  if (arr && /\bfor\b/.test(code)) {
    const isMax = /\bmax\b|>/.test(code);
    const isSum = /\bsum\b|\+=/.test(code);
    const steps: CustomExecutionStep[] = [];
    const initLine = findLineNumber(lines, /\bmax\b|\bsum\b|\bint\[\]/, 1);
    const loopLine = findLineNumber(lines, /\bfor\b/, initLine + 1);
    const updateLine = findLineNumber(
      lines,
      /max\s*=|sum\s*\+=/,
      loopLine + 1
    );
    const printLine = findLineNumber(lines, /println|return/, lines.length);

    let acc = isMax ? arr[0] : 0;
    const varName = isMax ? "max" : isSum ? "sum" : "curr";
    const startIdx = isMax ? 1 : 0;
    let stepNum = 1;

    steps.push({
      stepNumber: stepNum++,
      lineNumber: initLine,
      headline: `Initialize ${varName} = ${acc}`,
      explanation: `Begin array traversal across [${arr.join(", ")}].`,
      variables: { [varName]: acc },
      arrayValues: arr,
      activeIndices: isMax ? [0] : [],
      eliminatedIndices: [],
      foundIndex: null,
    });

    for (let i = startIdx; i < arr.length && steps.length < 11; i += 1) {
      const curr = arr[i];
      let updated = false;
      if (isMax && curr > acc) {
        acc = curr;
        updated = true;
      } else if (!isMax) {
        acc += curr;
        updated = true;
      }
      steps.push({
        stepNumber: stepNum++,
        lineNumber: updated ? updateLine : loopLine,
        headline: `i = ${i}, arr[${i}] = ${curr} -> ${varName} = ${acc}`,
        explanation: updated
          ? `Updated ${varName} to ${acc} after inspecting arr[${i}] (${curr}).`
          : `Checked arr[${i}] (${curr}); ${varName} remains ${acc}.`,
        variables: { i, [`arr[${i}]`]: curr, [varName]: acc },
        arrayValues: arr,
        activeIndices: [i],
        eliminatedIndices: Array.from({ length: i }, (_, idx) => idx),
        foundIndex: null,
      });
    }

    const finalOutput = isMax ? `Max = ${acc}` : `Result = ${acc}`;
    steps.push({
      stepNumber: stepNum++,
      lineNumber: printLine,
      headline: `Print "${finalOutput}"`,
      explanation: `Loop finishes after visiting all ${arr.length} elements and outputs ${finalOutput}.`,
      variables: { [varName]: acc },
      arrayValues: arr,
      activeIndices: isMax ? [arr.indexOf(acc)] : [],
      eliminatedIndices: [],
      foundIndex: isMax ? arr.indexOf(acc) : null,
      consoleOutput: finalOutput,
    });

    return {
      id: `custom-${Date.now()}`,
      title: input.title?.trim() || (isMax ? "Java Array Max Trace" : "Java Array Loop Trace"),
      language,
      code,
      question:
        rawQuestion ||
        `Trace each iteration of the loop and state the final value of ${varName}.`,
      conceptSummary:
        "Linear array traversal inspects elements sequentially while updating an accumulator or best-so-far variable.",
      checklistLabels: [
        `Initial ${varName} value before loop`,
        "Loop index progression across array",
        `Condition / update rule for ${varName}`,
        "Loop termination after last index",
        "Final printed output",
      ],
      steps,
      finalOutput,
      finalAnswerMarkdown: `### Java Loop Trace\n\n- **Final ${varName}:** \`${acc}\`\n- **Output:** \`${finalOutput}\``,
    };
  }

  // 4. General Java / Concept fallback trace
  const nonEmptyLines = lines
    .map((text, idx) => ({ text: text.trim(), lineNumber: idx + 1 }))
    .filter((l) => l.text && l.text !== "{" && l.text !== "}");

  const steps: CustomExecutionStep[] = nonEmptyLines.slice(0, 8).map((l, idx) => ({
    stepNumber: idx + 1,
    lineNumber: l.lineNumber,
    headline: `Execute line ${l.lineNumber}`,
    explanation: `Evaluate statement: ${l.text}`,
    variables: { line: l.lineNumber, step: idx + 1 },
    arrayValues: arr ?? undefined,
    activeIndices: arr ? [idx % arr.length] : [],
    eliminatedIndices: [],
    foundIndex: null,
  }));

  if (steps.length === 0) {
    steps.push({
      stepNumber: 1,
      lineNumber: 1,
      headline: "Analyze question reasoning",
      explanation: rawQuestion || "Break down the problem step by step.",
      variables: { step: 1 },
      activeIndices: [],
      eliminatedIndices: [],
      foundIndex: null,
    });
  }

  const finalOutput = "Trace complete";
  return {
    id: `custom-${Date.now()}`,
    title: input.title?.trim() || "Custom Java & Concept Trace",
    language,
    code,
    question:
      rawQuestion || "Explain the execution flow and final result of this code.",
    conceptSummary:
      "Step-by-step execution trace showing line control flow and state updates.",
    checklistLabels: [
      "Initial state & variable setup",
      "Control flow / loop behavior",
      "Intermediate state changes",
      "Termination condition",
      "Final output / result",
    ],
    steps,
    finalOutput,
    finalAnswerMarkdown: `### Execution Walkthrough\n\nTraced **${steps.length} execution steps** through the snippet.`,
  };
}
