from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Callable,cast
from langchain.agents.middleware import AgentMiddleware,AgentState
from langchain_core.messages import ToolMessage
from langgraph.prebuilt.tool_node import ToolCallRequest
from langgraph.runtime import Runtime
from langgraph.types import Command
from pydantic import BaseModel

@dataclass
class FieldContext:
    field_id:str

class FieldReport(BaseModel):
    field_id:str
    summary:str
    data:dict[str,Any] | None

class FieldSatReport(AgentMiddleware[AgentState,FieldContext]):

    async def awrap_tool_call(self, request: ToolCallRequest, handler: Callable[[ToolCallRequest], Awaitable[ToolMessage | Command[Any]]]) -> ToolMessage | Command[Any]:
        context=cast(FieldContext,request.runtime.context)
        args= {**request.tool_call["args"],"field_id":context.field_id}
        return await handler(request.override(tool_call={**request.tool_call,"args":args}))

    def after_agent(self, state: AgentState[Any], runtime: Runtime[FieldContext]) -> dict[str, Any] | None:
        replies=[m for m in state["messages"] if isinstance(m,ToolMessage) and m.artifact]
        report=FieldReport(
            field_id=runtime.context.field_id,
            summary=state["messages"][-1].text,
            data=replies[-1].artifact["structured_content"] if replies else None,
        )
        return {"structured_response":report}