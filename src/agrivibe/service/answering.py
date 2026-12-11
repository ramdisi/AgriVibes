from agrivibe.agents.fieldoracle.schemas import CitedAnswer
from agrivibe.models.ask import AskResponse
from agrivibe.models.knowledge import Source
from langchain_core.documents import Document
from langchain_core.messages import ToolMessage,BaseMessage,AIMessage,HumanMessage
from langchain_core.callbacks import BaseCallbackHandler
from uuid import uuid4

NOT_FOUND = "The indexed documents do not cover this question."

def retrieved_chunks(messages:list[BaseMessage])->dict[str,Document]:
    """Collects every chunk the search tool returned during one agent run.
    Args:
        messages:The agent's message history for the run
    returns: 
        the retrieved chunks,keyed by chunk id
    """
    chunks={}
    for message in messages:
        if isinstance(message,ToolMessage) and message.name=="search_knowledge":
            for doc in message.artifact or []:
                chunks[doc.id]=doc
    return chunks

def to_source(doc:Document)->Source:
        meta=doc.metadata
        return Source(id=doc.id or "",source=meta["source"],page=meta["page"],category=meta["category"],text=doc.page_content,rerank_score=meta.get("rerank_score"))

def search_queries(messages:list[BaseMessage])->list[str]:
    """Lists the queries the agent choose to search for.
        Args:
            messages:the agents message history for the run
        Returns:
            The search queries,in the order the agent run them."""
    return[
        call["args"]["query"]
        for message in messages if isinstance(message,AIMessage)
        for call in message.tool_calls if call["name"]=="search_knowledge"
    ]

def current_turn(messages:list[BaseMessage])->list[BaseMessage]:
    starts=[i for i,message in enumerate(messages) if isinstance(message,HumanMessage)]
    return messages[starts[-1]:]if starts else messages

class AnswerService:
    """Answers questions with the rag agent"""
    def __init__(self,rag_agent,tracer:BaseCallbackHandler|None=None):
        """Initializes the service.
        Args:rag_agent:the agent build by 'build rag agent
.
        """
        self.rag_agent=rag_agent

    def ask(self,question:str,thread_id:str|None=None):
        result=self.rag_agent.invoke({"messages":[{"role":"user","content":question}]})
        answer:CitedAnswer=result["structured_response"]
        messages=current_turn(result["messages"])
        found=answer.found and bool(answer.sentences)
        sentences=answer.sentences if found else []
        cited={chunk_id for s in sentences for chunk_id in s.citations}
        thread_id=thread_id or str(uuid4())
        return AskResponse(question=question,
                           thread_id=thread_id,
                           found=found,
                           answer=" ".join(f"{s.sentence}[{','.join(s.citations)}]"for s in sentences) if found else NOT_FOUND,
                           sentences=sentences,
                           sources=[to_source(doc) for chunk_id,doc in retrieved_chunks(messages).items()if chunk_id in cited],
                           searches=search_queries(messages)
        )
