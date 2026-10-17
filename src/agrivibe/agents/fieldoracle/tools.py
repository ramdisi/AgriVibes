from langchain.tools import tool
from agrivibe.db.vectorstore import search_chunks,Category
@tool
def search_knowledge(query:str,categorey:Category|None=None):
    docs=search_chunks(vector_store=v,query=query,k=5,category=category)