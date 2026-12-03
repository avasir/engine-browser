# 引擎浏览器（Engine Browser）

可切换搜索引擎的浏览器应用 —— 全栈项目（React + FastAPI + SQL Server），支持桌面单安装包。

## 环境要求

| 依赖 | 版本 | 说明 |
|---|---|---|
| Node.js | ≥ 18（推荐 22 LTS） | 前端构建 + 桌面打包 |
| npm | 随 Node 附带 | 包管理 |
| Python | ≥ 3.11（推荐 3.13） | 后端 |
| SQL Server | 可选 | 默认 memory 模式，不装也能跑 |

## 快速开始（开发调试）

### 1. 安装依赖（首次）

```bash
# 前端依赖
npm install

# 后端依赖（创建 venv 并安装）
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

### 2. 启动后端

```bash
cd backend
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

> 默认 memory 模式（数据存内存）。连接真实 SQL Server：复制 `.env.example` 为 `.env` 并填连接信息。

### 3. 启动前端

```bash
npm run dev -w client
```

浏览器打开 http://localhost:5173

### 4. 桌面版（开发模式）

```bash
npm run electron:dev
```

## 一键脚本

- Windows：双击 `start-dev.bat`（同时启动前后端）
- 打包安装包：`npm run pkg:all`

## 打包桌面安装包

```bash
npm run pkg:all
```

产物在 `release-*/引擎浏览器 Setup 0.1.0.exe`。

## 项目结构

```
client/      前端（React + Vite）
backend/     后端（FastAPI + pymssql）
electron/    桌面外壳（Electron 主进程）
```

## 数据库说明

数据层支持双后端（`backend/app/db.py`）：

- `DB_DRIVER=mssql`（默认）：连接真实 SQL Server
- `DB_DRIVER=memory`：内存模式，开箱即用，数据重启清空

内置 5 个搜索引擎：百度、必应、Google、搜狗、DuckDuckGo。
