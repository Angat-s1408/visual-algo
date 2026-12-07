"""Deterministic Java execution tracer for custom Java code questions."""

from __future__ import annotations

import re
import time
from typing import Optional

from app.schemas import CustomExecutionStep, CustomQuestionInput, CustomQuestionSpec


JAVA_DEFAULT_CODE = """int[] arr = {3, 8, 12, 17, 23, 31, 38, 42, 56};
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
}"""


def _find_line(lines: list[str], pattern: str, fallback: int = 1) -> int:
    rx = re.compile(pattern)
    for idx, line in enumerate(lines):
        if rx.search(line):
            return idx + 1
    return fallback


def _parse_java_array(code: str) -> Optional[list[int]]:
    m = re.search(
        r"(?:int\s*\[\s*\]\s*\w+\s*=\s*(?:new\s+int\s*\[\s*\]\s*)?\{([^}]+)\}|\{\s*(-?\d+(?:\s*,\s*-?\d+)+)\s*\})",
        code,
    )
    if not m:
        return None
    raw = m.group(1) or m.group(2) or ""
    nums: list[int] = []
    for part in raw.split(","):
        s = part.strip()
        if re.fullmatch(r"-?\d+", s):
            nums.append(int(s))
    return nums[:14] if len(nums) >= 2 else None


def _parse_int_literal(code: str, name_pattern: str) -> Optional[int]:
    m = re.search(rf"(?:int\s+)?(?:{name_pattern})\s*=\s*(-?\d+)", code)
    if not m:
        return None
    return int(m.group(1))


def build_deterministic_custom_question(
    inp: CustomQuestionInput,
) -> CustomQuestionSpec:
    raw_code = inp.code.strip()
    raw_question = inp.question.strip()
    language = inp.language or ("java" if raw_code else "concept")
    code = raw_code or JAVA_DEFAULT_CODE
    lines = code.splitlines()
    arr = _parse_java_array(code)
    ts = int(time.time() * 1000)

    if (
        arr
        and (re.search(r"\bmid\b", code) or re.search(r"\bbinary", f"{code} {raw_question}", re.I))
        and re.search(r"\blow\b|\bleft\b", code)
        and re.search(r"\bhigh\b|\bright\b", code)
    ):
        target = (
            _parse_int_literal(code, "target|key|x")
            or _parse_int_literal(raw_question, r"target|find|search\s+for")
            or arr[(len(arr) * 2) // 3]
        )
        sorted_arr = sorted(arr)
        steps: list[CustomExecutionStep] = []
        init_line = _find_line(lines, r"\blow\b|\bhigh\b", 1)
        while_line = _find_line(lines, r"\bwhile\b", init_line + 1)
        mid_line = _find_line(lines, r"\bmid\s*=", while_line + 1)
        found_line = _find_line(lines, r"println|return\s+mid", mid_line + 2)
        low_up_line = _find_line(lines, r"\blow\s*=|\bleft\s*=", mid_line + 4)
        high_down_line = _find_line(lines, r"\bhigh\s*=|\bright\s*=", mid_line + 6)

        low = 0
        high = len(sorted_arr) - 1
        step_num = 1
        found_idx: Optional[int] = None
        eliminated: set[int] = set()

        steps.append(
            CustomExecutionStep(
                stepNumber=step_num,
                lineNumber=init_line,
                headline=f"Initialize bounds low = 0, high = {high}",
                explanation=f"Start with the full sorted array of length {len(sorted_arr)} searching for target {target}.",
                variables={"low": low, "high": high, "target": target},
                arrayValues=sorted_arr,
                activeIndices=list(range(len(sorted_arr))),
                eliminatedIndices=[],
                foundIndex=None,
            )
        )
        step_num += 1

        while low <= high and len(steps) < 12:
            mid = (low + high) // 2
            val = sorted_arr[mid]
            steps.append(
                CustomExecutionStep(
                    stepNumber=step_num,
                    lineNumber=mid_line,
                    headline=f"Compute mid = {mid} -> arr[{mid}] = {val}",
                    explanation=f"floor(({low} + {high}) / 2) = {mid}. Compare arr[{mid}] ({val}) with target ({target}).",
                    variables={"low": low, "high": high, "mid": mid, f"arr[{mid}]": val, "target": target},
                    arrayValues=sorted_arr,
                    activeIndices=[mid],
                    eliminatedIndices=sorted(eliminated),
                    foundIndex=None,
                )
            )
            step_num += 1

            if val == target:
                found_idx = mid
                steps.append(
                    CustomExecutionStep(
                        stepNumber=step_num,
                        lineNumber=found_line,
                        headline=f"Match found at index {mid}",
                        explanation=f"arr[{mid}] == {target}, so Binary Search succeeds and prints index {mid}.",
                        variables={"low": low, "high": high, "mid": mid, "result": mid},
                        arrayValues=sorted_arr,
                        activeIndices=[mid],
                        eliminatedIndices=sorted(eliminated),
                        foundIndex=mid,
                        consoleOutput=f"Found at index {mid}",
                    )
                )
                break
            elif val < target:
                for i in range(low, mid + 1):
                    eliminated.add(i)
                low = mid + 1
                steps.append(
                    CustomExecutionStep(
                        stepNumber=step_num,
                        lineNumber=low_up_line,
                        headline=f"{val} < {target}: move low = {low}",
                        explanation=f"Left half [0..{mid}] cannot contain {target}, so advance low to {low}.",
                        variables={"low": low, "high": high, "mid": mid, "target": target},
                        arrayValues=sorted_arr,
                        activeIndices=[low, high] if low <= high else [],
                        eliminatedIndices=sorted(eliminated),
                        foundIndex=None,
                    )
                )
                step_num += 1
            else:
                for i in range(mid, high + 1):
                    eliminated.add(i)
                high = mid - 1
                steps.append(
                    CustomExecutionStep(
                        stepNumber=step_num,
                        lineNumber=high_down_line,
                        headline=f"{val} > {target}: move high = {high}",
                        explanation=f"Right half [{mid}..{len(sorted_arr) - 1}] is too large, so narrow high to {high}.",
                        variables={"low": low, "high": high, "mid": mid, "target": target},
                        arrayValues=sorted_arr,
                        activeIndices=[low, high] if low <= high else [],
                        eliminatedIndices=sorted(eliminated),
                        foundIndex=None,
                    )
                )
                step_num += 1

        final_output = f"Found at index {found_idx}" if found_idx is not None else "Target not found (-1)"
        return CustomQuestionSpec(
            id=f"custom-{ts}",
            title=inp.title.strip() if inp.title else "Java Binary Search Trace",
            language=language,
            code=code,
            question=raw_question or f"Trace this Java Binary Search on [{', '.join(str(x) for x in sorted_arr)}] for target {target}.",
            conceptSummary="Binary Search maintains [low..high], inspects mid = low + (high - low) / 2, and halves the remaining range on every comparison.",
            checklistLabels=[
                "Initial search bounds (low and high)",
                "Mid index and array[mid] check per iteration",
                "Correct boundary update (low or high)",
                "Final index or termination condition",
                "Final console / return output",
            ],
            steps=steps,
            finalOutput=final_output,
            finalAnswerMarkdown=f"### Java Execution Summary\n\n- **Target:** `{target}`\n- **Steps Executed:** {len(steps)}\n- **Final Output:** `{final_output}`",
        )

    if arr and re.search(r"\bfor\b", code):
        is_max = bool(re.search(r"\bmax\b|>", code))
        steps = []
        init_line = _find_line(lines, r"\bmax\b|\bsum\b|\bint\[\]", 1)
        loop_line = _find_line(lines, r"\bfor\b", init_line + 1)
        update_line = _find_line(lines, r"max\s*=|sum\s*\+=", loop_line + 1)
        print_line = _find_line(lines, r"println|return", len(lines))
        acc = arr[0] if is_max else 0
        var_name = "max" if is_max else "sum"
        start_idx = 1 if is_max else 0
        step_num = 1

        steps.append(
            CustomExecutionStep(
                stepNumber=step_num,
                lineNumber=init_line,
                headline=f"Initialize {var_name} = {acc}",
                explanation=f"Begin array traversal across [{', '.join(str(x) for x in arr)}].",
                variables={var_name: acc},
                arrayValues=arr,
                activeIndices=[0] if is_max else [],
                eliminatedIndices=[],
                foundIndex=None,
            )
        )
        step_num += 1

        for i in range(start_idx, len(arr)):
            if len(steps) >= 11:
                break
            curr = arr[i]
            updated = False
            if is_max and curr > acc:
                acc = curr
                updated = True
            elif not is_max:
                acc += curr
                updated = True
            steps.append(
                CustomExecutionStep(
                    stepNumber=step_num,
                    lineNumber=update_line if updated else loop_line,
                    headline=f"i = {i}, arr[{i}] = {curr} -> {var_name} = {acc}",
                    explanation=f"{'Updated' if updated else 'Checked'} {var_name} at index {i}.",
                    variables={"i": i, f"arr[{i}]": curr, var_name: acc},
                    arrayValues=arr,
                    activeIndices=[i],
                    eliminatedIndices=list(range(i)),
                    foundIndex=None,
                )
            )
            step_num += 1

        final_output = f"Max = {acc}" if is_max else f"Result = {acc}"
        steps.append(
            CustomExecutionStep(
                stepNumber=step_num,
                lineNumber=print_line,
                headline=f'Print "{final_output}"',
                explanation=f"Loop finishes after visiting {len(arr)} elements and outputs {final_output}.",
                variables={var_name: acc},
                arrayValues=arr,
                activeIndices=[arr.index(acc)] if is_max else [],
                eliminatedIndices=[],
                foundIndex=arr.index(acc) if is_max else None,
                consoleOutput=final_output,
            )
        )
        return CustomQuestionSpec(
            id=f"custom-{ts}",
            title=inp.title.strip() if inp.title else ("Java Array Max Trace" if is_max else "Java Array Loop Trace"),
            language=language,
            code=code,
            question=raw_question or f"Trace each iteration of the loop and state the final value of {var_name}.",
            conceptSummary="Linear array traversal inspects elements sequentially while updating an accumulator.",
            checklistLabels=[
                f"Initial {var_name} value before loop",
                "Loop index progression across array",
                f"Condition / update rule for {var_name}",
                "Loop termination after last index",
                "Final printed output",
            ],
            steps=steps,
            finalOutput=final_output,
            finalAnswerMarkdown=f"### Java Loop Trace\n\n- **Final {var_name}:** `{acc}`\n- **Output:** `{final_output}`",
        )

    non_empty = [
        (idx + 1, line.strip())
        for idx, line in enumerate(lines)
        if line.strip() and line.strip() not in {"{", "}"}
    ]
    steps = [
        CustomExecutionStep(
            stepNumber=i + 1,
            lineNumber=ln,
            headline=f"Execute line {ln}",
            explanation=f"Evaluate statement: {txt}",
            variables={"line": ln, "step": i + 1},
            arrayValues=arr,
            activeIndices=[i % len(arr)] if arr else [],
            eliminatedIndices=[],
            foundIndex=None,
        )
        for i, (ln, txt) in enumerate(non_empty[:8])
    ] or [
        CustomExecutionStep(
            stepNumber=1,
            lineNumber=1,
            headline="Analyze question reasoning",
            explanation=raw_question or "Break down the problem step by step.",
            variables={"step": 1},
        )
    ]

    return CustomQuestionSpec(
        id=f"custom-{ts}",
        title=inp.title.strip() if inp.title else "Custom Java & Concept Trace",
        language=language,
        code=code,
        question=raw_question or "Explain the execution flow and final result of this code.",
        conceptSummary="Step-by-step execution trace showing line control flow and state updates.",
        checklistLabels=[
            "Initial state & variable setup",
            "Control flow / loop behavior",
            "Intermediate state changes",
            "Termination condition",
            "Final output / result",
        ],
        steps=steps,
        finalOutput="Trace complete",
        finalAnswerMarkdown=f"### Execution Walkthrough\n\nTraced **{len(steps)} execution steps** through the snippet.",
    )
