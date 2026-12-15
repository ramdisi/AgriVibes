from uuid import uuid4
import time
from datetime import UTC,datetime

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage,BaseMessage,HumanMessage

from agrivibe.agents.orchestrator.memory import FarmerContext
from agrivibe.core.tracing import run_config
from agrivibe.models.chat import ChatResponse,Turn
from agrivibe.service.threads import ThreadService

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
    def __init__(self,orchestrator,threads:ThreadService,tracer:BaseCallbackHandler|None=None):
        self.orchestrator=orchestrator
        self.tracer=tracer
        self.threads=threads

    async def chat(self,message:str,farmer_id:str,thread_id:str|None=None)->ChatResponse:
        if thread_id:
            await self.threads.summary(farmer_id,thread_id)
        else:
            thread_id=str(uuid4())
        started_at, started = datetime.now(UTC), time.monotonic()
        result=await self.orchestrator.ainvoke(
                {"messages": [{"role": "user", "content": message}], "findings": {}},
                run_config("chat", thread_id, self.tracer, farmer_id),
                context=FarmerContext(user_id=farmer_id),
        )
        turn=Turn(message=message,
                  answer=result["messages"][-1].text,
                  tools_called=tools_called(current_turn(result["messages"])),
                  requirements=result.get("requirements"),
                  findings=result["findings"],
                  started_at=started_at,
                  seconds=round(time.monotonic()-started,1),
                  )
        await self.threads.record_turn(farmer_id,thread_id,turn)
        return ChatResponse(**turn.model_dump(),thread_id=thread_id)

def current_turn(messages: list[BaseMessage]) -> list[BaseMessage]:
    starts = [i for i, message in enumerate(messages) if isinstance(message, HumanMessage)]
    return messages[starts[-1]:] if starts else messages
