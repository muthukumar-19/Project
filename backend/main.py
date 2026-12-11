"""FutureMe – AI Powered Digital Time Capsule FastAPI Entry Point."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.api import activity, ai, auth, capsules, gallery, goals, notifications, shares
from backend.core.config import get_settings
from backend.db.chroma_client import get_memory_collection
from backend.db.database import Base, engine, ensure_schema_upgrades
from backend.services.scheduler_service import start_scheduler, stop_scheduler
from backend.utils.file_utils import get_upload_root

settings = get_settings()
ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT_DIR / "frontend"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_upgrades()
    get_upload_root()
    get_memory_collection()
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "AI-powered Digital Time Capsule platform using FastAPI, SQLAlchemy, "
        "ChromaDB vector RAG, scheduled unlocking, and link/QR/email sharing."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(capsules.router)
app.include_router(shares.router)
app.include_router(gallery.router)
app.include_router(goals.router)
app.include_router(notifications.router)
app.include_router(activity.router)
app.include_router(ai.router)

FRONTEND_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")
app.mount("/uploads", StaticFiles(directory=str(get_upload_root())), name="uploads")


@app.get("/api/health", tags=["System"])
def health():
    return {"status": "ok", "app": settings.APP_NAME, "vector_store": "chromadb"}


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(str(FRONTEND_DIR / "index.html"))
