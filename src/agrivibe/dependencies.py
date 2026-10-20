from agrivibe.db.vectorstore import create_vector_store
from agrivibe.service.knowledge import KnowledgeService
from agrivibe.config import Settings
from functools import lru_cache
from langchain_pinecone import PineconeVectorStore
from agrivibe.service.answering import AnswerService
from agrivibe.agents.fieldoracle.agent import build_field_oracle_agent
from agrivibe.core.llm import create_chat_model

@lru_cache
def get_knowledge_service()->KnowledgeService:
    settings=get_settings();
    vector_store=get_vector_store()
    return KnowledgeService(
        vector_store=vector_store,
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )

@lru_cache
def get_settings()->Settings:
    return Settings()

@lru_cache
def get_vector_store()->PineconeVectorStore:
    settings=get_settings()
    return create_vector_store(settings)

@lru_cache
def get_answer_service()->AnswerService:
    Settings=get_settings()
    rag_agent=build_field_oracle_agent(
        create_chat_model(Settings),
        get_vector_store(),
        k=Settings.search_k
    )
    return AnswerService(rag_agent)