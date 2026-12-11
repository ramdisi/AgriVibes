from uuid import uuid4

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage,BaseMessage

from agrivibe.agents.orchestrator.memory import FarmerContext
from agrivibe.core.tracing import run_config
from agrivibe.models.chat import ChatResponse
from agrivibe.service.answering import current_turn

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
    def __init__(self,orchestrator,tracer:BaseCallbackHandler|None=None):
        self.orchestrator=orchestrator
        self.tracer=tracer

    async def chat(self,message:str,user_id:str,thread_id:str|None=None)->ChatResponse:
        thread_id=thread_id or str(uuid4())
        result=await self.orchestrator.ainvoke(
                {"messages": [{"role": "user", "content": message}], "findings": {}},
                run_config("chat", thread_id, self.tracer, user_id),
                context=FarmerContext(user_id=user_id),
        )
        return ChatResponse(
            message=message,
            user_id=user_id,
            thread_id=thread_id,
            answer=result["messages"][-1].text,
            tools_called=tools_called(current_turn(result["messages"])),
            requirements=result.get("requirements"),
            findings=result["findings"],
            )
