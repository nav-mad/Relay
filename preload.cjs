const { contextBridge, ipcRenderer } = require('electron')
const api = {}
for (const method of [
  'settings',
  'configure',
  'login',
  'logout',
  'paste',
  'copy',
  'download',
  'saveLibrary',
  'beginBatch',
  'batchFile',
  'endBatch',
  'openCode',
  'readCode',
  'closeCode',
])
  api[method] = (...args) => ipcRenderer.invoke(method, ...args)
contextBridge.exposeInMainWorld('relay', api)
