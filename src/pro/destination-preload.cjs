const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('destination', {
  onMessage: callback => ipcRenderer.on('destination:message', (_, type, data) => callback(type, data)),
  onFrame: callback => ipcRenderer.on('destination:frame', (_, role, data) => callback(role, data)),
  ready: () => ipcRenderer.send('destination:ready'),
  action: action => ipcRenderer.send('destination:action', action),
  controls: () => ipcRenderer.send('destination:controls')
});
