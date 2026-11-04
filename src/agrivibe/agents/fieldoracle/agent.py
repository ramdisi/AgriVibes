from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_core.vectorstores import VectorStore
from agrivibe.agents.fieldoracle.prompt import SYSTEM_PROMPT
from agrivibe.agents.fieldoracle.tools import make_search_tool
from agrivibe.agents.fieldoracle.schemas import CitedAnswer
from agrivibe.core.reranker import Reranker

def build_field_oracle_agent(model:BaseChatModel,vector_store:VectorStore,k:int=20,reranker: Reranker | None = None,):
    
    agent = create_agent(
            model="openai:qpt-5.6-luna",
            tools=[make_search_tool(vector_store=vector_store, k=k,reranker)],
            system_prompt=SYSTEM_PROMPT,
            response_format=CitedAnswer,
            name="FieldOracle",
        )
    return agent