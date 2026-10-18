from fastapi import FastAPI
from src.agrivibe.api.knowledge import router as knowledgeRouter
app=FastAPI(
    title="AgriVibe API",
    description="API for AgriVibe, a platform for farmers to access agricultural knowledge and resources.",
    version="0.1.0",
)

app.include_router(knowledgeRouter)

@app.get("/health",tags=["Health Check"])
def health_check():
    return {"status": "healthy"}
