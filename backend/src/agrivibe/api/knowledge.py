from fastapi import APIRouter, HTTPException, UploadFile,Form,Depends
from typing import Annotated
from agrivibe.db.vectorstore import Category
from agrivibe.service.knowledge import KnowledgeService
from agrivibe.dependencies import get_knowledge_service
from agrivibe.models.knowledge import SearchRequest, SearchResponse

router=APIRouter(prefix="/knowledge",tags=["knowledge/"])

Service=Annotated[KnowledgeService,Depends(get_knowledge_service)]

@router.post("/index",status_code=201)
def get_index_document (file:UploadFile,category:Annotated[Category, Form()],service:Service):
    if not (file.filename or "").endswith(".pdf"):
        raise HTTPException(status_code=400,detail="Only PDF files are allowed.")
    try:
        service.index_pdf(file.filename or "",file.file.read(),category)
    except Exception as e:
        raise HTTPException(status_code=422,detail=f"An error occurred while processing the file: {str(e)}")


@router.post("/search")
def search(request: SearchRequest, service: Service) -> SearchResponse:
    """ Plain vector search, no model involved. Useful for checking what retrieval returns."""
    return service.search(request.query, request.k, request.category,request.rerank)
