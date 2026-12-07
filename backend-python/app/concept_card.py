"""Authoritative Binary Search Concept Card, Problem Bank, and Challenge Rules."""

from __future__ import annotations

from typing import Optional

CHALLENGE_LIMITS = {
    "maxTurns": 5,
    "maxHints": 4,
    "maxClarifications": 1,
    "maxHintsAfterClarification": 3,
}

UNDERSTANDING_LABELS = {
    "DEMONSTRATED": "Demonstrated Understanding",
    "DEVELOPING": "Developing",
    "GETTING_STARTED": "Getting Started",
}

DEFAULT_REQUIRED_ELEMENTS = [
    "The initial values of low and high.",
    "The mid index and corresponding array element in every iteration.",
    "How low or high changes after each comparison.",
    "The final index at which the target is found (or why the search ends).",
    "The number of middle elements inspected.",
]


def build_binary_search_problem(
    problem_id: str,
    title: str,
    difficulty: str,
    array: list[int],
    target: int,
    prompt: Optional[str] = None,
    required_elements: Optional[list[str]] = None,
) -> dict[str, object]:
    iterations: list[dict[str, object]] = []
    low = 0
    high = len(array) - 1
    found_at_index: Optional[int] = None
    step = 1

    while low <= high:
        mid = (low + high) // 2
        array_mid = array[mid]
        next_low = low
        next_high = high
        found = False

        if array_mid == target:
            decision = f"Target found at index {mid}."
            found = True
            found_at_index = mid
        elif array_mid < target:
            next_low = mid + 1
            decision = f"{target} is greater than {array_mid}. Set low = {next_low}."
        else:
            next_high = mid - 1
            decision = f"{target} is smaller than {array_mid}. Set high = {next_high}."

        iterations.append(
            {
                "iteration": step,
                "low": low,
                "high": high,
                "mid": mid,
                "arrayMid": array_mid,
                "decision": decision,
                "nextLow": next_low,
                "nextHigh": next_high,
                "found": found,
            }
        )
        if found:
            break
        low = next_low
        high = next_high
        step += 1

    mid_sequence = [int(it["mid"]) for it in iterations]  # type: ignore[arg-type]
    middle_elements_inspected = len(iterations)
    search_successful = found_at_index is not None

    table_rows = "\n".join(
        f"| {it['iteration']} | {it['low']} | {it['high']} | {it['mid']} | {it['arrayMid']} | "
        + (
            f"`array[{it['mid']}] === {target}` -> target found"
            if it["found"]
            else (
                f"{target} is greater than {it['arrayMid']} -> set `low = {it['nextLow']}`"
                if int(it["arrayMid"]) < target  # type: ignore[arg-type]
                else f"{target} is smaller than {it['arrayMid']} -> set `high = {it['nextHigh']}`"
            )
        )
        + " |"
        for it in iterations
    )

    final_outcome_line = (
        f"- **Found at index:** `{found_at_index}`"
        if search_successful
        else f"- **Result:** Target not present (`low = {low} > high = {high}`, search terminates)"
    )

    mid_indices_md = ", ".join(f"`{m}`" for m in mid_sequence)
    reference_solution_markdown = (
        f"Here is the complete worked trace for locating `{target}` in `[{', '.join(str(x) for x in array)}]`:\n\n"
        f"**Initial range:** `low = 0`, `high = {len(array) - 1}`\n\n"
        "| Iteration | Low | High | Mid | Array[Mid] | Decision |\n"
        "| :---: | :---: | :---: | :---: | :---: | :--- |\n"
        f"{table_rows}\n\n"
        "**Final result:**\n"
        f"- **Target element:** `{target}`\n"
        f"{final_outcome_line}\n"
        f"- **Middle elements inspected:** `{middle_elements_inspected}` (indices {mid_indices_md})\n"
        f"- **Search successful:** {'Yes' if search_successful else 'No'}"
    )

    return {
        "id": problem_id,
        "title": title,
        "difficulty": difficulty,
        "array": list(array),
        "target": target,
        "prompt": prompt or "Explain how Binary Search locates the target.",
        "requiredElements": required_elements
        or [
            "The initial values of low and high.",
            "The mid index and corresponding array element in every iteration.",
            "How low or high changes after each comparison.",
            (
                "The final index at which the target is found."
                if search_successful
                else "Why the search terminates when low > high (target not found)."
            ),
            "The number of middle elements inspected.",
        ],
        "iterations": iterations,
        "foundAtIndex": found_at_index,
        "middleElementsInspected": middle_elements_inspected,
        "midSequence": mid_sequence,
        "searchSuccessful": search_successful,
        "referenceSolutionMarkdown": reference_solution_markdown,
    }


PROBLEM_BANK = [
    build_binary_search_problem(
        "bs-1",
        "Challenge 1 · Standard 9-Element Trace",
        "Beginner Friendly",
        [3, 8, 12, 17, 23, 31, 38, 42, 56],
        31,
        required_elements=[
            "The initial values of low and high.",
            "The mid index and corresponding array element in every iteration.",
            "How low or high changes after each comparison.",
            "The final index at which the target is found.",
            "The number of middle elements inspected.",
        ],
    ),
    build_binary_search_problem(
        "bs-2",
        "Challenge 2 · Left-Half Boundary Narrowing",
        "Beginner Friendly",
        [4, 9, 15, 22, 28, 35, 44, 51, 63],
        15,
    ),
    build_binary_search_problem(
        "bs-3",
        "Challenge 3 · Compact Array Search",
        "Intermediate",
        [2, 6, 11, 18, 24, 29, 37],
        29,
    ),
    build_binary_search_problem(
        "bs-4",
        "Challenge 4 · Absent Target Termination",
        "Intermediate",
        [1, 4, 7, 10, 13],
        6,
        prompt="Explain how Binary Search determines whether the target is present.",
        required_elements=DEFAULT_REQUIRED_ELEMENTS,
    ),
    build_binary_search_problem(
        "bs-5",
        "Challenge 5 · Upper Boundary Edge Case",
        "Challenge",
        [5, 11, 14, 19, 25, 32, 41, 49],
        49,
    ),
]


def get_problem_by_index(index: int) -> dict[str, object]:
    return PROBLEM_BANK[index % len(PROBLEM_BANK)]


DEFAULT_PROBLEM = PROBLEM_BANK[0]

PRACTICE_PROBLEM = {
    "array": DEFAULT_PROBLEM["array"],
    "target": DEFAULT_PROBLEM["target"],
    "prompt": DEFAULT_PROBLEM["prompt"],
    "requiredElements": DEFAULT_PROBLEM["requiredElements"],
}

REFERENCE_ITERATIONS = DEFAULT_PROBLEM["iterations"]
REFERENCE_FINAL_RESULT = {
    "target": 31,
    "foundAtIndex": 5,
    "middleElementsInspected": 3,
    "midSequence": [4, 6, 5],
    "searchSuccessful": True,
}
REFERENCE_SOLUTION_MARKDOWN = DEFAULT_PROBLEM["referenceSolutionMarkdown"]

CONCEPT_CARD = {
    "title": "Concept Card — Binary Search",
    "learningObjective": (
        "By the end of the learning interaction, the learner should be able to explain "
        "how Binary Search works on a sorted array, trace the changes to its search "
        "boundaries, and identify the position of a target element."
    ),
    "whatIsBinarySearch": [
        "Binary Search is an efficient searching algorithm used to find an element in a sorted collection.",
        "Instead of checking every element one by one, it repeatedly divides the search range into two halves.",
    ],
    "howItWorks": [
        "Initialise low to the first index and high to the last index.",
        "Calculate the middle index: mid = floor((low + high) / 2).",
        "Compare the middle element with the target:",
        "  • If the middle element equals the target, the element has been found.",
        "  • If the middle element is smaller than the target, continue searching the right half by updating low = mid + 1.",
        "  • If the middle element is greater than the target, continue searching the left half by updating high = mid - 1.",
        "Repeat while low <= high.",
        "If low > high, the target is not present.",
    ],
    "importantPoints": [
        "The input must be sorted in ascending order.",
        "Array indexing starts from zero.",
        "Each iteration eliminates approximately half of the remaining search range.",
        "Time complexity: O(log n).",
        "Auxiliary space for the iterative approach: O(1).",
        "This card assumes that all array elements are distinct.",
    ],
    "evaluationCheckpoints": [
        "Why Binary Search requires sorted input.",
        "How the middle index is calculated.",
        "Why one half of the search range can be discarded.",
        "How low and high are updated.",
        "Why the algorithm terminates when the target is found or the search range becomes invalid.",
    ],
    "nextStepExtensions": [
        "Trace Binary Search on an absent target (for example, searching for 6 in [1, 4, 7, 10, 13]) to practice observing when low > high terminates the search.",
        "Practice recalculating mid = floor((low + high) / 2) and boundary updates (low = mid + 1, high = mid - 1) across a full trace.",
        "Review why Binary Search requires an ascending sorted array and how each comparison eliminates half the remaining range in O(log n) time.",
    ],
}
