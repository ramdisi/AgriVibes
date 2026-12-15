import json
import logging

from langchain.messages import ToolMessage
from langchain.tools import BaseTool,ToolRuntime,tool
from langgraph.types import Command

from agrivibe.agents.fieldsat import FieldContext
from agrivibe.agents.orchestrator.memory import AgrivibeState,FarmerContext,Finding,Requirments
from agrivibe.agents.fieldoracle import cited_sources

logger=logging.getLogger(__name__)

def brief(task:str,requirments:Requirments|None)->str:
    """Puts the saved requirements above the task, so every specialist works on the same field."""
    if not requirments:
        return task
    return (
        f"Field:{requirments['field_id']}({requirments['crop']})\n"
        f"Farmer's problem:{requirments['problem']}\n"
        f"Time frame:{requirments['timeframe']}\n\n"
        f"{task}"
    )

def as_text(finding:Finding)->str:
    """Writes a finding for a model to read: the summary, then the data as JSON."""
    if not finding["data"]:
        return finding["summary"]
    return f"{finding['summary']}\nData:{json.dumps(finding['data'])}"

def failed(error:Exception)->Finding:
    """The finding for a specialist that raised, so one broken specialist does not end the whole answer."""
    return Finding(summary=f"This agent and returned nothing ({error}).",data={})

def save_finding(name:str,finding:Finding,runtime:ToolRuntime)->Command:
    """Writes a specialist's finding to central memory and hands it to the orchestrator.

    A tool that updates state returns a Command instead of a string. The Command must
    include the ToolMessage the orchestrator reads as the tool's result.
    """
    return Command(update={"findings":{name:finding},"messages":[ToolMessage(as_text(finding),tool_call_id=runtime.tool_call_id)],})

@tool(parse_docstring=True)
async def save_requirements(field_id:str,crop:str,problem:str,timeframe:str,runtime:ToolRuntime[FarmerContext,AgrivibeState])->Command:
    """Save what the farmer needs. Call it once you know the field, before you ask a specialist about it.

    Args:
        field_id: The field's ID, exactly as FieldSat gives it, for example SL-PADDY-MINNERIYA.
        crop: The crop on the field, for example paddy.
        problem: The farmer's question or problem, in a few words.
        timeframe: The period it is about, for example "this week". Use "now" if the farmer gave none.
    """
    requirments = Requirments(field_id=field_id,crop=crop,problem=problem,timeframe=timeframe)
    if runtime.store is not None:
        await runtime.store.aput(("farmers",runtime.context.user_id),"farm",{"field_id":field_id,"crop":crop})
    return Command(update={
        "requirements":requirments,
        "messages":[ToolMessage(f"Saved:{requirments}",tool_call_id=runtime.tool_call_id)],
    })

def make_specialist_tools(weather_agent,farm_context_agent,knowledge_agent,advisory_agent)->list[BaseTool]:
    """Wraps each specialist agent as a tool for the orchestrator.

    The docstrings below are what the orchestrator reads when it decides whom to call.
    Each specialist starts with an empty conversation: it sees the task, not the chat
    with the farmer.

    Args:
        weather_agent: Built by build_weather_agent.
        farm_context_agent: Built by build_farm_context_agent.
        knowledge_agent: Built by build_fieldoracle_agent, without a checkpointer.
        advisory_agent: Built by build_advisory_agent.

    Returns:
        ask_weather_agent, ask_farm_context_agent, ask_knowledge_agent and ask_advisory_agent.
    """
    async def ask_fieldsat_agent(agent,name:str,task:str,runtime:ToolRuntime[FarmerContext,AgrivibeState]):
        """Runs the Weather or Farm Context Agent on the saved field and saves its report as a finding."""
        requirments=runtime.state.get("requirements")
        if not requirments:
            finding=Finding(summary="No field is saved yet.call save_requirements first.",data={})
            return save_finding(name,finding,runtime)
        try:
            result=await agent.ainvoke(
                {"messages":[{"role":"user","content":brief(task,requirments)}]},
                context=FieldContext(field_id=requirments["field_id"]),
            )
            report=result["structured_response"]
            finding=Finding(summary=report.summary,data=report.data or {})
        except Exception as error:
            logger.exception("%s failed",agent.name)
            finding=failed(error)
        return save_finding(name,finding,runtime)

    @tool(parse_docstring=True)
    async def ask_weather_agent(task:str,runtime:ToolRuntime[FarmerContext,AgrivibeState])->Command:
        """Ask the Agri Knowledge Agent (FieldOracle), which searches cultivation guides, government policies and farm records.

        Use it for rates, varieties, schedules, subsidies and what is recorded about a farm. Its answer
        cites passage ids in brackets.

        Args:
            task: What you need, for example "Rainfall and temperature forecast for the next 7 days".
                The field comes from the saved requirements.
        """
        return await ask_fieldsat_agent(weather_agent, "weather", task, runtime)

    @tool(parse_docstring=True)
    async def ask_farm_context_agent(task: str, runtime: ToolRuntime[FarmerContext, AgrivibeState]) -> Command:
        """Ask the Farm Context Agent how healthy the farmer's field looks from the satellite: NDVI trend, uniformity and data quality.

        Use it for questions about the state of a field, such as stress or poor growth.

        Args:
            task: What you need, for example "NDVI trend over the last 14 days". The field comes from
                the saved requirements.
        """
        return await ask_fieldsat_agent(farm_context_agent, "farm_context", task, runtime)

    @tool(parse_docstring=True)
    async def ask_knowledge_agent(question: str, runtime: ToolRuntime[FarmerContext, AgrivibeState]) -> Command:
        """Ask the Agri Knowledge Agent (FieldOracle), which searches cultivation guides, government policies and farm records.

        Use it for rates, varieties, schedules, subsidies and what is recorded about a farm. Its answer
        cites passage ids in brackets.

        Args:
            question: A complete question that makes sense on its own, for example "When is the first
                top dressing due for Bg 300 sown on 2 October 2026?"
        """
        task = brief(question, runtime.state.get("requirements"))
        try:
            result = await knowledge_agent.ainvoke({"messages": [{"role": "user", "content": task}]})
            answer = result["structured_response"]  # a CitedAnswer
            # Each sentence followed by the passages it cites, and every cited id once, in order.
            text = " ".join(f"{s.sentence} [{', '.join(s.citations)}]" for s in answer.sentences)
            citations = list(dict.fromkeys(c for s in answer.sentences for c in s.citations))
            finding = Finding(
                summary=text if answer.found and text else "The knowledge base does not cover this.",
                data={"found": answer.found, "citations": citations},
                sources=cited_sources(result["messages"], citations),
            )
        except Exception as error:
            logger.exception("%s failed", knowledge_agent.name)
            finding = failed(error)
        return save_finding("knowledge", finding, runtime)
    
    @tool(parse_docstring=True, return_direct=True)
    async def ask_advisory_agent(decision: str, runtime: ToolRuntime[FarmerContext, AgrivibeState]) -> str:
        """Ask the Advisory Agent for the final recommendation on a decision, such as whether to spray or fertilise this week.

        Call it last and on its own, after the specialists the decision needs. It reads their findings
        from central memory, and its answer goes straight to the farmer.

        Args:
            decision: The decision in one sentence, for example "Should the farmer spray fungicide this week?"
        """
        findings = runtime.state.get("findings") or {}
        evidence = "\n\n".join(f"{name}:\n{as_text(finding)}" for name, finding in findings.items())
        task = brief(
            f"Decision to make: {decision}\n\nEvidence:\n{evidence or 'None. No specialist was asked.'}",
            runtime.state.get("requirements"),
        )
        try:
            result = await advisory_agent.ainvoke({"messages": [{"role": "user", "content": task}]})
            return result["messages"][-1].text
        except Exception as error:
            logger.exception("%s failed", advisory_agent.name)
            return failed(error)["summary"]

    return [ask_weather_agent, ask_farm_context_agent, ask_knowledge_agent, ask_advisory_agent]