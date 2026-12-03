"""数据访问层：默认 SQL Server(pymssql)，memory 仅用于本机无实例时的冒烟测试。

对外暴露统一的 Store 接口，业务层不感知底层驱动。
"""
from __future__ import annotations

import threading
from contextlib import contextmanager

from .config import settings

# 内置搜索引擎种子数据（两种后端共用）
SEED_ENGINES = [
    {"key": "baidu",      "name": "百度",       "search_url": "https://www.baidu.com/s?wd={q}",      "icon": "百", "color": "#2932e1"},
    {"key": "bing",       "name": "必应",       "search_url": "https://www.bing.com/search?q={q}",   "icon": "必", "color": "#0f7ac4"},
    {"key": "google",     "name": "Google",     "search_url": "https://www.google.com/search?q={q}", "icon": "G",  "color": "#4285f4"},
    {"key": "sogou",      "name": "搜狗",       "search_url": "https://www.sogou.com/web?query={q}", "icon": "搜", "color": "#00a5d6"},
    {"key": "duckduckgo", "name": "DuckDuckGo", "search_url": "https://duckduckgo.com/?q={q}",       "icon": "🦆", "color": "#de5833"},
]


class BaseStore:
    def init_schema(self) -> None:
        raise NotImplementedError

    def list_engines(self) -> list[dict]:
        raise NotImplementedError

    def get_engine(self, key: str) -> dict | None:
        raise NotImplementedError

    def add_history(self, query: str, engine_key: str) -> None:
        raise NotImplementedError

    def list_history(self, limit: int) -> list[dict]:
        raise NotImplementedError

    def clear_history(self) -> int:
        raise NotImplementedError


# ---------------- SQL Server ----------------
class MSSQLStore(BaseStore):
    def __init__(self) -> None:
        import pymssql  # 延迟导入，memory 模式下无需驱动

        self._pymssql = pymssql
        self._conn_kwargs = dict(
            server=settings.MSSQL_HOST,
            port=settings.MSSQL_PORT,
            user=settings.MSSQL_USER,
            password=settings.MSSQL_PASSWORD,
            database=settings.MSSQL_DATABASE,
        )
        if settings.MSSQL_TRUST_SERVER_CERTIFICATE:
            self._conn_kwargs["conn_properties"] = "SET ANSI_NULLS ON;SET ANSI_WARNINGS ON"

    @contextmanager
    def _cursor(self):
        conn = self._pymssql.connect(**self._conn_kwargs)
        conn.autocommit(True)
        cur = conn.cursor(as_dict=True)
        try:
            yield cur
        finally:
            cur.close()
            conn.close()

    def init_schema(self) -> None:
        with self._cursor() as cur:
            cur.execute("""
                IF OBJECT_ID('dbo.engines', 'U') IS NULL
                CREATE TABLE dbo.engines (
                    id          INT IDENTITY(1,1) PRIMARY KEY,
                    engine_key  VARCHAR(40)  NOT NULL UNIQUE,
                    name        NVARCHAR(80) NOT NULL,
                    search_url  NVARCHAR(500) NOT NULL,
                    icon        NVARCHAR(20) NOT NULL DEFAULT '',
                    color       VARCHAR(20)  NOT NULL DEFAULT '#4f46e5',
                    enabled     BIT NOT NULL DEFAULT 1,
                    sort_order  INT NOT NULL DEFAULT 0,
                    created_at  DATETIME NOT NULL DEFAULT GETDATE()
                )
            """)
            cur.execute("""
                IF OBJECT_ID('dbo.search_history', 'U') IS NULL
                CREATE TABLE dbo.search_history (
                    id          INT IDENTITY(1,1) PRIMARY KEY,
                    query       NVARCHAR(1000) NOT NULL,
                    engine_key  VARCHAR(40) NOT NULL,
                    created_at  DATETIME NOT NULL DEFAULT GETDATE()
                )
            """)
            cur.execute("""
                IF NOT EXISTS (SELECT 1 FROM sys.indexes
                               WHERE name = 'idx_history_created'
                                 AND object_id = OBJECT_ID('dbo.search_history'))
                CREATE INDEX idx_history_created ON dbo.search_history(created_at DESC)
            """)
            for i, e in enumerate(SEED_ENGINES):
                cur.execute("""
                    IF NOT EXISTS (SELECT 1 FROM dbo.engines WHERE engine_key = %s)
                    INSERT INTO dbo.engines (engine_key, name, search_url, icon, color, sort_order)
                    VALUES (%s, %s, %s, %s, %s, %s)
                """, (e["key"], e["key"], e["name"], e["search_url"], e["icon"], e["color"], i))

    def list_engines(self) -> list[dict]:
        with self._cursor() as cur:
            cur.execute("""SELECT id, engine_key AS [key], name, search_url, icon, color, sort_order
                           FROM dbo.engines WHERE enabled = 1 ORDER BY sort_order""")
            return [dict(r) for r in cur.fetchall()]

    def get_engine(self, key: str) -> dict | None:
        with self._cursor() as cur:
            cur.execute("""SELECT id, engine_key AS [key], name, search_url, icon, color
                           FROM dbo.engines WHERE engine_key = %s AND enabled = 1""", (key,))
            row = cur.fetchone()
            return dict(row) if row else None

    def add_history(self, query: str, engine_key: str) -> None:
        with self._cursor() as cur:
            cur.execute("INSERT INTO dbo.search_history (query, engine_key) VALUES (%s, %s)",
                        (query, engine_key))

    def list_history(self, limit: int) -> list[dict]:
        with self._cursor() as cur:
            cur.execute("""SELECT TOP (%d) id, query, engine_key, created_at
                           FROM dbo.search_history ORDER BY id DESC""" % limit)
            return [dict(r) for r in cur.fetchall()]

    def clear_history(self) -> int:
        with self._cursor() as cur:
            cur.execute("SELECT COUNT(*) AS n FROM dbo.search_history")
            n = cur.fetchone()["n"]
            cur.execute("TRUNCATE TABLE dbo.search_history")
            return int(n)


# ---------------- 内存后端（仅冒烟测试） ----------------
class MemoryStore(BaseStore):
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._engines: list[dict] = []
        self._history: list[dict] = []
        self._seq = 0
        self.init_schema()

    def init_schema(self) -> None:
        # 幂等：lifespan 与构造函数都会调用，需避免种子重复写入
        self._engines.clear()
        for i, e in enumerate(SEED_ENGINES):
            self._engines.append({**e, "id": i + 1, "enabled": 1, "sort_order": i})

    def list_engines(self) -> list[dict]:
        return [{k: v for k, v in e.items() if k in
                 ("id", "key", "name", "search_url", "icon", "color", "sort_order")}
                for e in self._engines if e["enabled"]]

    def get_engine(self, key: str) -> dict | None:
        return next((e for e in self._engines if e["key"] == key and e["enabled"]), None)

    def add_history(self, query: str, engine_key: str) -> None:
        with self._lock:
            self._seq += 1
            from datetime import datetime
            self._history.insert(0, {
                "id": self._seq, "query": query, "engine_key": engine_key,
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            })

    def list_history(self, limit: int) -> list[dict]:
        return self._history[:limit]

    def clear_history(self) -> int:
        with self._lock:
            n = len(self._history)
            self._history.clear()
            return n


def build_store() -> BaseStore:
    driver = settings.DB_DRIVER.lower()
    if driver == "memory":
        return MemoryStore()
    if driver == "mssql":
        return MSSQLStore()
    raise ValueError(f"未知的数据库驱动: {driver}（可选 mssql / memory）")


store = build_store()
