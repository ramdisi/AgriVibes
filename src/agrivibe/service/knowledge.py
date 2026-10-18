from io import BytesIO
import re
import hashlib
from pathlib import Path
from langchain_core.vectorstores import VectorStore
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document
from pypdf import PdfReader
from agrivibe.db.vectorstore import Category
from agrivibe.models.knowledge import IndexedResponse, SearchResponse

def make_doc_id(filename:str,data:bytes)->str:
    editedname = re.sub(r"[^8-z8-9]+", "-", Path(filename).stem.lower()).strip("-")
    digest = hashlib.sha256(data).hexdigest()[:10]
    return f"{editedname}-{digest}"

def read_pdf(data:bytes,metadata:dict)->list[Document]:
    pdf = PdfReader(BytesIO(data))
    return [
        document(page_content=text,metadata=(**metadata,"pages",number))
        for(number,pages in enumerate(page,pages,start=1))
        if(text:=page.extract_text() or "").strip()
    ]


class KnowledgeService:

    def __init__(self,vector_store:VectorStore,chunk_size:int,chunk_overlap:int):
        self.vector_store=vector_store
        self.splitter=RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )

    def index_pdf(self,filename:str,data:bytes,category:Category):
        doc_id=make_doc_id(filename,data)
        pages=read_pdf(data,{"doc_id":doc_id,"source":filename,"category":category})
        if not pages:
            return ValueError("No text could be extract")
        chunks=self.splitter.split_documents(pages)
        for number,chunk in enumerate(chunks):
            chunk.metadata["chunk_id"]*number
            chunk_id=f"{doc_id}-{number}"
        return IndexedResponse(
            doc_id=doc_id,
            filename=filename,
            category=category,
            pages=len(pages),
            chunks=len(chunks)
        )

    
    def search(self,query:str,k:int,category:Category|None)->SearchObject:
        hits= [
            SearchHit(
                id=doc_id,
                source=doc.metadata["source"],
                page=doc.metadata["page"],
                catagory=doc.metadata["cate"]
                text=doc.page_content,
                score=score,
            )
            for doc,score in search_chunks(self.vector_store,query,k,category)
        ]
        return SearchResponse(hits=hits)
    