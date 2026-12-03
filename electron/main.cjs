const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const { autoUpdater } = require('electron-updater');

// 调试日志：写入用户临时目录，便于排查打包后的问题
// 固定写到 exe 所在目录，确保打包后可定位
const LOG = path.join(path.dirname(process.execPath), 'engine-browser-debug.log');
function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.join(' ')}\n`;
  try { fs.appendFileSync(LOG, line); } catch (_) {}
  process.stdout.write(line);
}

const API_PORT = 8000;
const HEALTH_URL = `http://127.0.0.1:${API_PORT}/api/health`;

let apiProcess = null;
let mainWindow = null;

// ================= 自动更新 =================
function setupAutoUpdater() {
  // 仅打包版启用（开发模式无安装包可更新）
  if (!app.isPackaged) {
    log('开发模式，跳过自动更新检查');
    return;
  }

  autoUpdater.logger = { info: (m) => log('[updater]', m), warn: (m) => log('[updater:warn]', m), error: (m) => log('[updater:err]', m), debug: () => {} };
  autoUpdater.autoDownload = false; // 发现新版本后提示用户，由用户决定是否下载

  const send = (channel, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, payload);
    }
  };

  autoUpdater.on('update-available', (info) => {
    log('发现新版本:', info.version);
    send('update:available', info);
  });
  autoUpdater.on('update-not-available', (info) => {
    log('已是最新版本:', info.version);
    send('update:not-available', info);
  });
  autoUpdater.on('download-progress', (p) => {
    send('update:progress', p);
  });
  autoUpdater.on('update-downloaded', (info) => {
    log('新版本下载完成:', info.version);
    send('update:downloaded', info);
  });
  autoUpdater.on('error', (err) => {
    log('更新出错:', err.message);
    send('update:error', { message: err.message });
  });
}

// 启动后延迟检查更新（等窗口就绪）
function checkForUpdates() {
  if (!app.isPackaged) return;
  try {
    autoUpdater.checkForUpdates().catch((e) => log('检查更新失败:', e.message));
  } catch (e) {
    log('检查更新异常:', e.message);
  }
}

// IPC：渲染进程请求手动检查 / 下载 / 立即安装
ipcMain.handle('update:check', () => {
  if (!app.isPackaged) return { dev: true };
  return autoUpdater.checkForUpdates().then((r) => ({ ok: true, result: r })).catch((e) => ({ ok: false, message: e.message }));
});
ipcMain.handle('update:download', () => autoUpdater.downloadUpdate().then(() => ({ ok: true })).catch((e) => ({ ok: false, message: e.message })));
ipcMain.handle('update:install', () => { autoUpdater.quitAndInstall(); return { ok: true }; });

function backendCommand() {
  if (app.isPackaged) {
    // 打包后：exe 位于 resources/backend/engine-browser-api/ 目录
    const dir = path.join(process.resourcesPath, 'backend', 'engine-browser-api');
    return { cmd: path.join(dir, 'engine-browser-api.exe'), args: [], cwd: dir };
  }
  // 开发模式：直接跑 Python 源码，用 memory 驱动便于本机验证
  const root = path.join(__dirname, '..');
  return {
    cmd: path.join(root, 'backend', '.venv', 'Scripts', 'python.exe'),
    args: ['server_entry.py'],
    cwd: path.join(root, 'backend'),
  };
}

function startBackend() {
  const { cmd, args, cwd } = backendCommand();
  log('启动后端:', cmd, '参数:', args.join(' '), 'cwd:', cwd, '打包:', app.isPackaged);
  const childEnv = { ...process.env, PORT: String(API_PORT) };
  // 开发模式强制 memory 便于本机验证；打包版不覆盖，由 exe 自行决定（默认 memory，有 .env 则读配置）
  if (!app.isPackaged) childEnv.DB_DRIVER = 'memory';

  apiProcess = spawn(cmd, args, {
    cwd,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  apiProcess.on('error', (err) => log('后端 spawn 错误:', err.message));
  apiProcess.stdout.on('data', (d) => log('[api]', String(d).trim()));
  apiProcess.stderr.on('data', (d) => log('[api:err]', String(d).trim()));
  apiProcess.on('exit', (code) => log(`[api] 进程退出 code=${code}`));
}

function isHealthy() {
  return new Promise((resolve) => {
    const req = http.get(HEALTH_URL, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => { req.destroy(); resolve(false); });
  });
}

async function waitForBackend(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isHealthy()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function loadFrontend(win) {
  if (app.isPackaged) {
    const file = path.join(process.resourcesPath, 'client', 'index.html');
    win.loadFile(file);
  } else {
    win.loadURL('http://localhost:5173');
  }
}

async function createWindow() {
  log('createWindow 开始, isPackaged=', app.isPackaged);
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    title: '引擎浏览器',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  mainWindow = win;

  if (!(await isHealthy())) {
    log('后端未就绪，启动后端');
    startBackend();
    const ready = await waitForBackend();
    log('等待后端结果:', ready);
    if (!ready) {
      dialog.showErrorBox('启动失败', '后端服务未能启动，请检查端口 8000 是否被占用。');
    }
  } else {
    log('后端已在运行，复用');
  }
  loadFrontend(win);
  log('前端已加载');
}

app.whenReady().then(() => {
  log('whenReady 触发');
  setupAutoUpdater();
  createWindow().catch((e) => log('createWindow 异常:', e.message));
  // 窗口就绪后延迟 5 秒检查更新，避免影响启动
  setTimeout(checkForUpdates, 5000);
});

app.on('window-all-closed', () => {
  if (apiProcess && !apiProcess.killed) apiProcess.kill();
  app.quit();
});
