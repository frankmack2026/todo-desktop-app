/* ============================================
   待办事项 — 预加载脚本
   安全暴露 IPC 接口给渲染进程
   ============================================ */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 平台信息
  platform: process.platform,

  // 窗口控制
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),

  // 透明度控制
  setOpacity: (value) => ipcRenderer.invoke('window:setOpacity', value),
  getOpacity: () => ipcRenderer.invoke('window:getOpacity'),

  // 固定窗口
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:setAlwaysOnTop', flag),
  isAlwaysOnTop: () => ipcRenderer.invoke('window:isAlwaysOnTop'),
});
