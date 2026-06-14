const { contextBridge, ipcRenderer } = require('electron');

// 暴露安全的 API 给渲染进程（为后续功能扩展预留）
contextBridge.exposeInMainWorld('electronAPI', {
  // 平台信息
  platform: process.platform,

  // 后续可在此添加 IPC 通信方法
  // 例如：文件读写、系统通知、托盘图标等
  // saveData: (data) => ipcRenderer.invoke('save-data', data),
  // loadData: () => ipcRenderer.invoke('load-data'),
});
