"""搜索引擎浏览器 — FastAPI 入口"""
from __future__ import annotations

from contextlib import asynccontextmanager
from urllib.parse import quote

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import store
from .schemas import SearchRequest


@asynccontextmanager
async def lifespan(app: FastAPI):
    store.init_schema()
    print(f"[backend] 驱动={settings.DB_DRIVER} 端口={settings.PORT} 数据层初始化完成")
    yield


app = FastAPI(title="引擎浏览器 API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def ok(data):
    return {"code": 0, "data": data}


# ================= 引擎 =================
@app.get("/api/engines")
def list_engines():
    return ok(store.list_engines())


# ================= 搜索 =================
@app.post("/api/search")
def do_search(req: SearchRequest):
    engine = store.get_engine(req.engineKey)
    if not engine:
        raise HTTPException(status_code=404, detail="搜索引擎不存在或未启用")

    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="query 不能为空")

    store.add_history(query, engine["key"])
    url = engine["search_url"].replace("{q}", quote(query, safe=""))
    return ok({"url": url, "engine": engine["key"], "query": query})


# ================= 历史 =================
@app.get("/api/history")
def list_history(limit: int = Query(default=20, ge=1, le=100)):
    return ok(store.list_history(limit))


@app.delete("/api/history")
def clear_history():
    return ok({"deleted": store.clear_history()})


# ================= 健康检查 =================
@app.get("/api/health")
def health():
    return ok({"status": "ok", "driver": settings.DB_DRIVER})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=settings.PORT, reload=True)
