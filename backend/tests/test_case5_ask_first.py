import pytest

from agrivibe.agents.orchestrator.clarification import REQUIRED_INPUTS
from agrivibe.service.chatting import ChatService
from tests.fakes import FakeOrchestrator, FakeThreadService, make_store_with_field


def test_required_inputs_by_question_type():
    assert REQUIRED_INPUTS["decision"] == ("field", "problem")
    assert REQUIRED_INPUTS["knowledge"] == ()


@pytest.mark.asyncio
async def test_new_farmer_decision_asks_field_then_problem_then_answers():
    orch = FakeOrchestrator(reply="Spray fungicide for leaf blast on Minneriya.")
    service = ChatService(orch, FakeThreadService())

    t1 = await service.chat("Should I spray?", farmer_id="new-farmer")
    assert t1.status == "needs_clarification"
    assert t1.answer == "Which field is this about?"
    assert t1.tools_called == []
    assert len(orch.calls) == 0

    t2 = await service.chat("Minneriya", farmer_id="new-farmer", thread_id=t1.thread_id)
    assert t2.status == "needs_clarification"
    assert t2.answer == "What problem are you seeing on the crop?"
    assert t2.tools_called == []
    assert len(orch.calls) == 0

    t3 = await service.chat("Leaf blast", farmer_id="new-farmer", thread_id=t1.thread_id)
    assert t3.status == "answered"
    assert len(orch.calls) == 1
    sent = orch.calls[0]["payload"]["messages"][0]["content"]
    assert "Minneriya" in sent
    assert "Leaf blast" in sent


@pytest.mark.asyncio
async def test_saved_field_skips_field_question_and_knowledge_asks_nothing():
    orch = FakeOrchestrator(reply="First top dressing is due at 2 weeks after sowing.")
    store = make_store_with_field("farmer-saved", "SL-PADDY-MINNERIYA")
    service = ChatService(orch, FakeThreadService(), store=store)

    res = await service.chat("When is the first top dressing due?", farmer_id="farmer-saved")
    assert res.status == "answered"
    assert len(orch.calls) == 1

    t1 = await service.chat("Should I spray?", farmer_id="farmer-saved")
    assert t1.status == "needs_clarification"
    assert t1.answer == "What problem are you seeing on the crop?"


@pytest.mark.asyncio
async def test_clarification_capped_at_two_consecutive_questions():
    orch = FakeOrchestrator(reply="Proceeding with available details.")
    service = ChatService(orch, FakeThreadService())

    t1 = await service.chat("Should I spray?", farmer_id="farmer-cap")
    assert t1.status == "needs_clarification"

    t2 = await service.chat("Minneriya", farmer_id="farmer-cap", thread_id=t1.thread_id)
    assert t2.status == "needs_clarification"

    t3 = await service.chat("Not sure", farmer_id="farmer-cap", thread_id=t1.thread_id)
    assert t3.status == "answered"
    assert len(orch.calls) == 1
