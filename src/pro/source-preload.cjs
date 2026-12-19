// Hidden pages that turn a PDF or a captured Windows PowerPoint window into frames.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('source', {
  readPdf: id => ipcRenderer.invoke('pdf:read', id),
  position: (page, total) => ipcRenderer.send('pdf:position', page, total),
  failed: message => ipcRenderer.send('pdf:failed', message),
  onCommand: callback => ipcRenderer.on('pdf:command', (_, command) => callback(command)),
  frame: (role, data) => ipcRenderer.send('pro:frame', role, data),
  captureFailed: (message, ended) => ipcRenderer.send('pro:capture-failed', message, ended)
});
