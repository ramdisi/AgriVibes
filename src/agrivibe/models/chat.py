from typing import Any
from pydantic import BaseModel,Field
from datetime import datetime

from agrivibe.models.knowledge import Source


class ChatRequest(BaseModel):
    """masssage from farmer"""
    message:str=Field(min_length=1,max_length=2000)
    thread_id:str|None=Field(default=None,max_length=200,description="leave empty to start new conversation",)

class Finding(BaseModel):
    """specialist report for the message"""
    summmary:str=Field(description="specialist summary text answer")
    data:dict[str,Any]=Field(description=("citation or weather,farm context findings"))
    sources:list[Source]=Field(default_factory=list,description="cites, with its file, page, text and rerank score")

class ChatResponse(BaseModel):
    "Agrivibes reply"
    thread_id:str=Field(description="conversation the turn belongs to")

class Turn(BaseModel):
    "massage from farmer and the answer for it"
    message:str
    answer:str
    tools_called:list[str]=Field(description="what orchstrator called tools about farmer need")
    requirements:dict[str,str]| None=Field(description="what orchstrator saved about farmer nee")
    findings:dict[str,Finding]=Field(description="what each agent reports")
    started_at:datetime
    seconds:float=Field(description="how long turn takes")