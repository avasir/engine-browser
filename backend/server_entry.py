"""PyInstaller 打包入口：启动 FastAPI API 服务。

桌面安装版默认使用 memory 驱动（开箱即用）；若 exe 同目录存在 .env
则按其中的 DB_DRIVER 连接真实 SQL Server。
"""
import os
import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(APP_DIR))

FROZEN = getattr(sys, "frozen", False)
EXE_DIR = Path(sys.executable).resolve().parent if FROZEN else APP_DIR

# 打包版：仅当同目录没有 .env 时，回退到 memory，保证双击即可运行
if FROZEN and not (EXE_DIR / ".env").exists():
    # 空字符串也视为未设置（Electron 传参可能带空值）
    if not os.environ.get("DB_DRIVER"):
        os.environ["DB_DRIVER"] = "memory"

from app.main import app  # noqa: E402
import uvicorn  # noqa: E402

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    # 用纯 Python 的 asyncio + h11，避开 uvloop/httptools/websockets 的 C 扩展打包问题
    uvicorn.run(app, host="127.0.0.1", port=port,
                loop="asyncio", http="h11", ws="none", log_level="warning")
