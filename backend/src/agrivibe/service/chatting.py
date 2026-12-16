from uuid import uuid4
import time
from datetime import UTC,datetime

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage,BaseMessage,HumanMessage
from langgraph.store.base import BaseStore

from agrivibe.agents.orchestrator.clarification import ClarificationState,resolve_clarification
from agrivibe.agents.orchestrator.memory import FarmerContext
from agrivibe.core.tracing import run_config,Observability
from agrivibe.models.chat import ChatResponse,Turn
from agrivibe.service.threads import ThreadService
from agrivibe.core.guardrails import REFUSAL,detect_prompt_injection,record,redact_pii,start_recording

def tools_called(messages:list[BaseMessage])->list[str]:
    """Lists the tools the orchestrator called, in order.

    Args:
        messages: The orchestrator's messages for one turn.

    Returns:
        The tool names. A specialist's own tool calls are not here: they stay inside
        the specialist's run.
    """
    return [call["name"] for message in messages if isinstance(message,AIMessage) for call in message.tool_calls]

class ChatService:
    def __init__(self,orchestrator,threads:ThreadService,tracer:BaseCallbackHandler|None=None,observability: Observability | None = None,store:BaseStore|None=None,guardrails_enabled:bool=True):
        self.orchestrator=orchestrator
        self.tracer=tracer
        self.observability=observability
        self.threads=threads
        self.store=store
        self.guardrails_enabled=guardrails_enabled
        self._clarifications:dict[str,ClarificationState]={}

    async def chat(self,message:str,farmer_id:str,thread_id:str|None=None)->ChatResponse:
        if thread_id:
            await self.threads.summary(farmer_id,thread_id)
        else:
            thread_id=str(uuid4())
        started_at, started = datetime.now(UTC), time.monotonic()
        trace_id, tracer = None, self.tracer
        if self.observability is not None:
            trace_id, tracer = self.observability.new_trace()
        events = start_recording()

        if self.guardrails_enabled and (reason := detect_prompt_injection(message)):
            record("prompt_injection", reason)
            return await self._early_reply(farmer_id,thread_id,message,REFUSAL,"refused",started_at,started,events,trace_id)

        question, prompt_input = await resolve_clarification(self._clarifications,self.store,farmer_id,thread_id,message)
        if question is not None:
            return await self._early_reply(farmer_id,thread_id,message,question,"needs_clarification",started_at,started,events,trace_id)

        result=await self.orchestrator.ainvoke(
                {"messages": [{"role": "user", "content": prompt_input}], "findings": {}},
                run_config("chat", thread_id, tracer, farmer_id),
                context=FarmerContext(user_id=farmer_id),
        )
        turn=Turn(message=redact_pii(message),
                  answer=redact_pii(result["messages"][-1].text),
                  tools_called=tools_called(current_turn(result["messages"])),
                  requirements=result.get("requirements"),
                  findings=result["findings"],
                  started_at=started_at,
                  seconds=round(time.monotonic()-started,1),
                  )
        await self.threads.record_turn(farmer_id,thread_id,turn)
        if self.observability is not None and trace_id is not None:
            self.observability.record_events(trace_id, events)
        fired=[name for name,_ in events]
        status="refused" if any(g in fired for g in ("prompt_injection","input_flagged")) else "answered"
        return ChatResponse(**turn.model_dump(),thread_id=thread_id,status=status,guardrails=fired,trace_id=trace_id)

    async def _early_reply(self,farmer_id:str,thread_id:str,message:str,answer:str,status:str,started_at:datetime,started:float,events:list[tuple[str,str]],trace_id:str|None)->ChatResponse:
        turn=Turn(
            message=redact_pii(message),
            answer=answer,
            tools_called=[],
            requirements=None,
            findings={},
            started_at=started_at,
            seconds=round(time.monotonic()-started,1),
        )
        await self.threads.record_turn(farmer_id,thread_id,turn)
        if self.observability is not None and trace_id is not None:
            self.observability.record_events(trace_id, events)
        return ChatResponse(**turn.model_dump(),thread_id=thread_id,status=status,guardrails=[name for name,_ in events],trace_id=trace_id)

def current_turn(messages: list[BaseMessage]) -> list[BaseMessage]:
    starts = [i for i, message in enumerate(messages) if isinstance(message, HumanMessage)]
    return messages[starts[-1]:] if starts else messages
