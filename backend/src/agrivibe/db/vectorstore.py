
from langchain_core.vectorstores import VectorStore
from langchain_core.documents import Document
from langchain_pinecone import PineconeVectorStore
from typing import Literal
from langchain_openai import OpenAIEmbeddings
from pydantic import BaseModel
from pinecone import ServerlessSpec,Pinecone
from agrivibe.core.reranker import Reranker, rerank

from agrivibe.config import Settings

Category=Literal["cultivation_guids","policy","farm_record"]
def search_chunks(vector_store,query:str,k:int,category:Category | None=None,reranker: Reranker | None = None)->list[tuple[Document,float]]:
    search_filter={"category":category}
    fetch_k = max(reranker.candidates, k) if reranker else k
    hits = vector_store.similarity_search_with_score(query, k=fetch_k, filter=search_filter)
    return rerank(reranker, query, hits, k)

def create_vector_store(settings: Settings)->PineconeVectorStore:
    embeddings=OpenAIEmbeddings(model=settings.embedding_model,api_key=settings.openai_api_key.get_secret_value().__str__)
    pc=Pinecone(api_key=settings.pinecone_api_key.get_secret_value())
    if not pc.has_index(settings.pinecone_index):
        pc.create_index(name=settings.pinecone_index,spec=ServerlessSpec(cloud=settings.pinecone_cloud,region=settings.pinecone_region),dimension=settings.embedding_diamension,metric="cosine")
    return PineconeVectorStore(index_name=settings.pinecone_index,embedding=embeddings,pinecone_api_key=settings.pinecone_api_key.get_secret_value().__str__())
