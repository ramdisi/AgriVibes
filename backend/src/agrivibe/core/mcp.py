from dataclasses import dataclass
from typing import cast

from langchain.mcp import MCPAdapter
from fastmcp import Client,FastMCP
from langchain.tools import BaseTool

@dataclass
class FieldSat:
    tools:list[BaseTool]
    instruction:str

    def prompt(self,system_prompt:str)->str:
        """Returns an agent's system prompt with the servers instructions after it."""
        if not self.instruction:
            return system_prompt
        return(
            f"{system_prompt}\n\n"
            "The FieldSat server's instructions for its tools (you may have only some of them):\n"
            f"{self.instruction}"
        )

async def load_fieldsat(url:str|FastMCP)->FieldSat:
    try:
        async with MCPAdapter(url) as adapter:
            tools=await adapter.list_tools()
            client= cast(Client,adapter.client)
            return FieldSat(tools=tools,instruction=client.instructions or "")
    except Exception as error:
        raise RuntimeError(
            f"could not reach the FieldSat MCP server at{url}"
        ) from error

def pick_tools(tools:list[BaseTool],*names:str)->list[BaseTool]:
    by_name={tool.name:tool for tool in tools}
    return [by_name[name] for name in names]