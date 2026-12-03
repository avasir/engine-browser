# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller 打包配置：把 FastAPI 后端打成一个独立 exe。"""
from PyInstaller.utils.hooks import collect_submodules

block_cipher = None

# pymssql 有 C 扩展，需要显式收集；uvicorn 的协议栈也需要
hidden = []
for pkg in ("pymssql", "uvicorn", "pydantic", "anyio", "starlette"):
    hidden += collect_submodules(pkg)

a = Analysis(
    ['server_entry.py'],
    pathex=[],
    binaries=[],
    datas=[],
    hiddenimports=hidden,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['uvloop', 'httptools', 'websockets', 'watchfiles'],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz, a.scripts, [],
    exclude_binaries=True,
    name='engine-browser-api',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
)
coll = COLLECT(
    exe, a.binaries, a.zipfiles, a.datas,
    strip=False, upx=False,
    name='engine-browser-api',
)
