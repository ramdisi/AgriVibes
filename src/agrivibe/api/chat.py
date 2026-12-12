from typing import Annotated

from fastapi import APIRouter, Depends,HTTPException

from agrivibe.dependencies import get_chat_service,current_farmer
from agrivibe.models.chat import ChatRequest, ChatResponse
from agrivibe.service.chatting import ChatService
from agrivibe.models.farmer import Farmer
from agrivibe.service.threads import ThreadNotFound

router = APIRouter(tags=["agents"])


@router.post("/chat",responses={404:{"description":"Deneid acess for conversation"}})
async def chat(request: ChatRequest, farmer:Annotated[Farmer,Depends(current_farmer)], service: Annotated[ChatService, Depends(get_chat_service)]) -> ChatResponse:
    try:
        return await service.chat(request.message, farmer.id, request.thread_id)
    except ThreadNotFound as error:
        raise HTTPException(status_code=404,detail="conversion not found") from error
