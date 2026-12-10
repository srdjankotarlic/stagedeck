const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cover', {
  onImage: callback => ipcRenderer.on('cover:image', (_, source) => callback(source)),
  painted: () => ipcRenderer.send('cover:painted')
});
