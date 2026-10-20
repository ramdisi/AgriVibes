from fastapi import APIRouter,Depends
from agrivibe.models.ask import AskRequest,AskResponse
from typing import Annotated
from agrivibe.service.answering import AnswerService
from agrivibe.dependencies import get_answer_service

ask_router=APIRouter(tags=["ask","agents"])
@ask_router.post("/ask")
def ask(request:AskRequest,service:Annotated[AnswerService,Depends(get_answer_service)])->AskResponse:
        return service.ask(request.question)