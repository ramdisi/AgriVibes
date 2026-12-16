from types import SimpleNamespace
from langchain_core.messages import AIMessage
from langgraph.store.memory import InMemoryStore

from agrivibe.models.chat import Turn
from agrivibe.models.threads import ThreadSummary
from agrivibe.service.threads import ThreadNotFound


class FakeOrchestrator:
    def __init__(self, reply: str = "Use 50 kg/ha urea on your Minneriya field."):
        self.reply = reply
        self.calls: list[dict] = []

    async def ainvoke(self, payload, config=None, context=None):
        self.calls.append({"payload": payload, "config": config, "context": context})
        return {
            "messages": [AIMessage(content=self.reply)],
            "requirements": {"field_id": "SL-PADDY-MINNERIYA", "crop": "paddy"},
            "findings": {},
        }


class FakeThreadService:
    def __init__(self):
        self.threads: dict[tuple[str, str], list[Turn]] = {}

    async def summary(self, farmer_id: str, thread_id: str) -> ThreadSummary:
        if (farmer_id, thread_id) not in self.threads:
            raise ThreadNotFound(thread_id)
        turns = self.threads[(farmer_id, thread_id)]
        return ThreadSummary(
            thread_id=thread_id,
            title=turns[0].message if turns else "",
            created_at=turns[0].started_at,
            updated_at=turns[-1].started_at,
            turns=len(turns),
        )

    async def record_turn(self, farmer_id: str, thread_id: str, turn: Turn) -> None:
        self.threads.setdefault((farmer_id, thread_id), []).append(turn)


class FakeObservability:
    def __init__(self):
        self.recorded: list[tuple[str, list[tuple[str, str]]]] = []

    def new_trace(self):
        return "trace-test-1", None

    def record_events(self, trace_id: str, events: list[tuple[str, str]]) -> None:
        self.recorded.append((trace_id, list(events)))


def make_store_with_field(farmer_id: str, field_id: str = "SL-PADDY-MINNERIYA", crop: str = "paddy") -> InMemoryStore:
    store = InMemoryStore()
    store.put(("farmers", farmer_id), "farm", {"field_id": field_id, "crop": crop})
    return store


def make_settings(**overrides):
    defaults = {"guardrails": True, "max_model_calls": 12, "max_tool_calls": 10}
    defaults.update(overrides)
    return SimpleNamespace(**defaults)
