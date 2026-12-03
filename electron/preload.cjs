// 预加载脚本：通过 contextBridge 安全暴露环境标志与更新 API 给渲染进程
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ELECTRON', {
  isElectron: true,
  // 更新相关
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateEvent: (callback) => {
    const wrap = (type) => (_e, payload) => callback({ type, ...payload });
    const handlers = {
      'update:available': wrap('available'),
      'update:not-available': wrap('not-available'),
      'update:progress': wrap('progress'),
      'update:downloaded': wrap('downloaded'),
      'update:error': wrap('error'),
    };
    Object.entries(handlers).forEach(([ch, h]) => ipcRenderer.on(ch, h));
    return () => {
      Object.entries(handlers).forEach(([ch, h]) => ipcRenderer.removeListener(ch, h));
    };
  },
});
