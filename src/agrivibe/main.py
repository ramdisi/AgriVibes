from fastapi import FastAPI
from src.agrivibe.api.knowledge import router as knowledgeRouter
from src.agrivibe.api.chat import router as chatRouter
from src.agrivibe.api.farmer import router as farmerRouter
from src.agrivibe.api.threads import router as threadRouter
from agrivibe.core.database import open_database
from agrivibe.core.mcp import load_fieldsat
from agrivibe.dependencies import build_chat_service,get_settings
from agrivibe.models.farmer import Farmer
from agrivibe.service.threads import ThreadService

import logging
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

logging.basicConfig(format="%(levelname)s   %(name)s:%(message)s")
logging.getLogger("agrivibe").setLevel(logging.INFO)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """load resources """
    settings = get_settings()
    fieldsat = await load_fieldsat(settings.fieldsat_url)
    print("FieldSat tools:", ", ".join(tool.name for tool in fieldsat.tools))
    async with open_database(settings.database_url.get_secret_value()) as db:
        print("Postgres: connected; threads and farmer memory persist")
        app.state.thread_service = ThreadService(db.pool, db.checkpointer)
        # The seed: the one farmer this deployment serves (see current_farmer) must exist before they chat.
        await app.state.thread_service.add_farmer(Farmer(id=settings.farmer_id, name=settings.farmer_name))
        app.state.chat_service = build_chat_service(
            settings, fieldsat, db.checkpointer, db.store, app.state.thread_service
        )
        yield

app=FastAPI(
    title="AgriVibe API",
    description="API for AgriVibe, a platform for farmers to access agricultural knowledge and resources.",
    version="0.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(knowledgeRouter)
app.include_router(threadRouter)
app.include_router(farmerRouter)
app.include_router(chatRouter)

logging.basicConfig(format="%(levelname)s:     %(name)s: %(message)s")
logging.getLogger("agrivibe").setLevel(logging.INFO)

@app.get("/health",tags=["Health Check"])
def health_check():
    return {"status": "ok"}
