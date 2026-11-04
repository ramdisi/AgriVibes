import logging
import time

from langchain_core.documents import Document
from langchain_pinecone import PineconeRerank

from agrivibe.config import Settings

logger=logging.getLogger(__name__)
class Reranker:
    kind="pinecone"
    def __init__(self,settings:Settings) -> None:
        self.candidates=settings.rerank_candidates
        self.model=PineconeRerank(model=settings.rerank_model,pinecone_api_key=settings.pinecone_api_key)

    def score(self,query:str,docs:list[Document])->list[float]:
        passages=[{"id":doc.id,"text":doc.page_content}for doc in docs]
        results=self.model.rerank(passages,query,top_n=len(passages))
        scores={result["index"]:result["score"]for result in results}
        return [scores[i] for i in range(len(docs))] if results else []

def rerank(reranker:Reranker|None,query:str,hits:list[tuple[Document,float]],k:int)->list[tuple[Document,float]]:
    if reranker is None or not hits:
        return hits[:k]
    start=time.perf_counter()
    scores=reranker.score(query,[doc for doc,_score in hits])
    eloapsed_ms=(time.perf_counter()-start)*1000
    logger.info("Reranked %d chunks with %s in %.0f ms",len(hits),reranker.kind,eloapsed_ms)
    if not scores:
        logger.warning("Rerank failed,keeping the vector search order")
        return hits[:k]
    reranked=[]
    for (doc,similarity),rerank_score in zip(hits,scores):
        metadata={**doc.metadata,"rearank_score":rerank_score}
        doc=Document(id=doc.id,page_content=doc.page_content,metadata=metadata)
        reranked.append((doc,similarity))
    reranked.sort(key=lambda hit:hit[0].metadata["rerank_score"],reverse=True)
    return reranked[:k]