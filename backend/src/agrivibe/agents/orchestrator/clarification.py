from dataclasses import dataclass
import re
from typing import Literal

QuestionType = Literal["decision", "field_state", "knowledge"]

REQUIRED_INPUTS: dict[QuestionType, tuple[str, ...]] = {
    "decision": ("field", "problem"),
    "field_state": ("field",),
    "knowledge": (),
}

MAX_CLARIFICATIONS = 2

CLARIFICATION_QUESTIONS: dict[str, str] = {
    "field": "Which field is this about?",
    "problem": "What problem are you seeing on the crop?",
}

_DECISION_RE = re.compile(
    r"\b(?:should i|do i need to|can i|is it time to|whether to|recommend|spray|apply|fertilis[ez]|harvest|sell now or wait)\b",
    re.IGNORECASE,
)
_FIELD_STATE_RE = re.compile(
    r"\b(?:stressed|ndvi|satellite|how is my|health of my|weather on|rain on|forecast for)\b",
    re.IGNORECASE,
)
_FIELD_ID_RE = re.compile(r"\bSL-PADDY-[A-Z0-9-]+\b", re.IGNORECASE)
_KNOWN_FIELD_RE = re.compile(r"\b(minneriya|sammanthurai|kala\s?wewa)\b", re.IGNORECASE)
_FIELD_PHRASE_RE = re.compile(r"\b(?:my|on|at|in)\s+([a-z][a-z\s]{1,25}?)\s+field\b", re.IGNORECASE)
_PROBLEM_RE = re.compile(
    r"\b(?:leaf\s+blast|blast|blight|brown\s+planthopper|planthopper|bph|gall\s+midge|stem\s+borer|"
    r"weeds?|yellowing|wilting|fungicide|insecticide|pesticide|herbicide|urea|fertilis[ez]r|"
    r"top\s+dressing|nutrient|stress|flood|drought|rot|spot|rust|sheath|pest|disease)\b",
    re.IGNORECASE,
)


@dataclass
class ClarificationState:
    pending_question: str | None = None
    question_type: QuestionType | None = None
    field: str | None = None
    problem: str | None = None
    clarification_count: int = 0
    asked_slot: str | None = None


def classify_question(text: str) -> QuestionType:
    if _DECISION_RE.search(text):
        return "decision"
    if _FIELD_STATE_RE.search(text):
        return "field_state"
    return "knowledge"


def extract_field(text: str, asked_slot: str | None = None) -> str | None:
    if match := _FIELD_ID_RE.search(text):
        return match.group(0).upper()
    if match := _KNOWN_FIELD_RE.search(text):
        return match.group(1).strip().title()
    if match := _FIELD_PHRASE_RE.search(text):
        return match.group(1).strip().title()
    if asked_slot == "field" and text.strip():
        return text.strip()
    return None


def extract_problem(text: str, asked_slot: str | None = None) -> str | None:
    if asked_slot == "problem" and text.strip():
        return text.strip()
    if match := _PROBLEM_RE.search(text):
        return match.group(0).strip()
    return None


def missing_slots(question_type: QuestionType, field: str | None, problem: str | None) -> list[str]:
    values = {"field": field, "problem": problem}
    return [slot for slot in REQUIRED_INPUTS[question_type] if not values.get(slot)]


def build_augmented_message(state: ClarificationState, latest_message: str) -> str:
    base = state.pending_question or latest_message
    details = []
    if state.field:
        details.append(f"Field: {state.field}")
    if state.problem:
        details.append(f"Problem: {state.problem}")
    if not details or base == latest_message and all(d.split(": ", 1)[1].lower() in base.lower() for d in details):
        return latest_message
    return f"{base} ({'; '.join(details)})"


async def resolve_clarification(
    clarifications: dict[str, ClarificationState],
    store,
    farmer_id: str,
    thread_id: str,
    message: str,
) -> tuple[str | None, str]:
    state = clarifications.get(thread_id, ClarificationState())
    if state.pending_question is None:
        state.pending_question = message
        state.question_type = classify_question(message)
    if found_field := extract_field(message, state.asked_slot):
        state.field = found_field
    if found_problem := extract_problem(message, state.asked_slot):
        state.problem = found_problem
    if state.field is None and store is not None:
        saved = await store.aget(("farmers", farmer_id), "farm")
        if saved is not None and isinstance(saved.value, dict) and saved.value.get("field_id"):
            state.field = saved.value["field_id"]

    missing = missing_slots(state.question_type, state.field, state.problem)
    if missing and state.clarification_count < MAX_CLARIFICATIONS:
        slot = missing[0]
        state.clarification_count += 1
        state.asked_slot = slot
        clarifications[thread_id] = state
        return CLARIFICATION_QUESTIONS[slot], message

    clarifications.pop(thread_id, None)
    return None, build_augmented_message(state, message)
