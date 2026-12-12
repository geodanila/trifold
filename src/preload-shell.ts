import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('trifold', {
  select: (id: string) => ipcRenderer.send('select', id),
  onActive: (callback: (id: string) => void) =>
    ipcRenderer.on('active', (_event, id: string) => callback(id)),
});
