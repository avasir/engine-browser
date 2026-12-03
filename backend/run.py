"""后端启动入口：python backend/run.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.config import settings  # noqa: E402
import uvicorn  # noqa: E402

if __name__ == "__main__":
    uvicorn.run("app.main:app", app_dir=str(Path(__file__).resolve().parent),
                host="0.0.0.0", port=settings.PORT, reload=True)
