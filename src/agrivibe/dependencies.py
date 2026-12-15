from functools import lru_cache
from langchain_pinecone import PineconeVectorStore
from langgraph.checkpoint.memory import InMemorySaver
from fastapi import Request
from langgraph.store.memory import InMemoryStore
from langfuse.langchain import CallbackHandler
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.store.base import BaseStore

from agrivibe.db.vectorstore import create_vector_store
from agrivibe.service.knowledge import KnowledgeService
from agrivibe.config import Settings
from agrivibe.agents.fieldoracle.agent import build_field_oracle_agent
from agrivibe.core.llm import create_chat_model
from agrivibe.core.reranker import Reranker
from agrivibe.agents.advisory import build_advisory_agent
from agrivibe.agents.farm_context import build_farm_context_agent
from agrivibe.agents.orchestrator import build_orchestrator
from agrivibe.agents.weather import build_weather_agent
from agrivibe.core.mcp import FieldSat
from agrivibe.core.reranker import Reranker
from agrivibe.core.tracing import create_tracer
from agrivibe.db.vectorstore import create_vector_store
from agrivibe.service.chatting import ChatService
from agrivibe.service.knowledge import KnowledgeService
from agrivibe.service.threads import ThreadService
from agrivibe.models.farmer import Farmer

@lru_cache
def get_knowledge_service()->KnowledgeService:
    settings=get_settings();
    vector_store=get_vector_store()
    return KnowledgeService(
        vector_store=vector_store,
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
        reranker=get_reranker()
    )

@lru_cache
def get_settings()->Settings:
    return Settings()

@lru_cache
def get_vector_store()->PineconeVectorStore:
    settings=get_settings()
    return create_vector_store(settings)

@lru_cache
def get_reranker() -> Reranker | None:
    settings = get_settings()
    if settings.reranker == "none":
        return None
    return Reranker(settings)

@lru_cache
def get_tracer() -> CallbackHandler | None:
    """Returns the shared Langfuse handler, or None when the Langfuse keys are not set."""
    return create_tracer(get_settings())


def build_chat_service(settings: Settings, fieldsat: FieldSat,checkpointer: BaseCheckpointSaver, store: BaseStore,thread:ThreadService) -> ChatService:
    """Builds the specialists and the orchestrator that calls them.

    Called once, from the lifespan in main.py: the FieldSat tools are only known after
    the app has asked the server for them.

    Args:
        settings: Application settings.
        fieldsat: The tools and instructions loaded from the FieldSat MCP server.

    Returns:
        The service behind POST /chat.
    """
    model = create_chat_model(settings)
    weather_agent = build_weather_agent(model, fieldsat)
    farm_context_agent = build_farm_context_agent(model, fieldsat)
    knowledge_agent = build_field_oracle_agent(model, get_vector_store(), k=settings.search_k, reranker=get_reranker())
    advisory_agent = build_advisory_agent(model)
    orchestrator = build_orchestrator(
        model,
        fieldsat,
        weather_agent,
        farm_context_agent,
        knowledge_agent,
        advisory_agent,
        checkPointer=InMemorySaver(),
        store=InMemoryStore(),
    )
    return ChatService(orchestrator,thread, get_tracer())

def get_chat_service(request: Request) -> ChatService:
    """Returns the chat service the lifespan built at startup."""
    return request.app.state.chat_service

def current_farmer()->Farmer:
    settings=get_settings()
    return Farmer(id=settings.farmer_id,name=settings.farmer_name) 

def get_thread_service(request: Request) -> ThreadService:
    """Returns the thread service the lifespan built at startup."""
    return request.app.state.thread_service
