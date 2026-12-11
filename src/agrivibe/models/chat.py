from typing import Any
from pydantic import BaseModel,Field

class ChatRequest(BaseModel):
    """masssage from farmer"""
    message:str=Field(min_length=1,max_length=2000)
    user_id:str=Field(min_length=1,max_length=100,description="logged user detail",examples=["farmer-001"],)
    thread_id:str|None=Field(default=None,max_length=200,description="leave empty to start new conversation",)

class Finding(BaseModel):
    """specialist report for the message"""
    summmary:str=Field(description="specialist summary text answer")
    data:dict[str,Any]=Field(description=("citation or weather,farm context findings"))

class ChatResponse(BaseModel):
    "Agrivibes reply"
    message:str
    user_id:str
    thread_id:str=Field(description="unique id per chat")
    answer:str
    tools_called:list[str]=Field(description="what orchstrator called tools about farmer need")
    requirements:dict[str,str]| None=Field(description="what orchstrator saved about farmer nee")
    findings:dict[str,Finding]=Field(description="what each agent reports")