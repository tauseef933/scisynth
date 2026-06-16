from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, VectorParams

from backend.agents.ingestion import QDRANT_COLLECTION, VECTOR_SIZE
from backend.api.routes.query import router as query_router
#from backend.api.routes.report import router as report_router
from backend.api.routes.sessions import router as sessions_router
from backend.api.routes.upload import router as upload_router
from backend.config import settings
from backend.db.models import Base
from backend.db.session import engine


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    qdrant = AsyncQdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)
    existing = await qdrant.get_collections()
    names = [c.name for c in existing.collections]
    if QDRANT_COLLECTION not in names:
        await qdrant.create_collection(
            collection_name=QDRANT_COLLECTION,
            vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE),
        )

    yield


app = FastAPI(title="SciSynth API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(upload_router)
app.include_router(query_router)
#app.include_router(report_router)
app.include_router(sessions_router)
