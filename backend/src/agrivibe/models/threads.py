from datetime import datetime
from pydantic import BaseModel,Field
from agrivibe.models.chat import Turn

class ThreadSummary(BaseModel):
    "list of turns summary details"
    thread_id:str
    title:str=Field(description="conversation foirst massage shortrned")
    created_at:datetime
    updated_at:datetime
    turns:int=Field(description='how many turns')

class Thread(ThreadSummary):
    """full conversation=all list of turns per thread id"""
    history:list[Turn]
