from typing import Literal
from pydantic_settings import SettingsConfigDict,BaseSettings
from pydantic import SecretStr
class Settings(BaseSettings):
    model_config=SettingsConfigDict(env_file=".env",env_file_encoding="utf-8")
    openai_api_key: SecretStr
    chat_model:str="openai-gpt-5.6-luna"
    pinecone_api_key: SecretStr
    embedding_model:str="text-embedding-3-large"
    embedding_diamension:int=1536
    pinecone_index:str="fieldoracle"
    pinecone_cloud:str="aws"
    pinecone_region:str="us-east-1"
    chunk_size: int = 1000
    chunk_overlap: int = 150
    search_k: int = 4
    reranker:Literal["pinecone","none"]="pinecone"
    rerank_model:str="bge-reranker-v2-m3"
    rerank_candidates:int=20
    cors_origins:list[str]=["http://localhost:3000"]
    fieldsat_url: str = "http://127.0.0.1:8001/mcp"
    langfuse_public_key: str | None = None
    langfuse_secret_key: SecretStr | None = None
    langfuse_base_url: str = "https://cloud.langfuse.com"
    langfuse_environment:str="development"
    farmer_id: str = "frm_7f3a9c2e"
    farmer_name: str = "Nimal Perera"
    database_url: SecretStr
    moderation: bool = True
    moderation_model: str = "omni-moderation-latest"
    guardrails: bool = True
    max_model_calls: int = 12
    max_tool_calls: int = 10