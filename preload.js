const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  addMember: (data) => ipcRenderer.invoke('add-member', data),
  getMembers: () => ipcRenderer.invoke('get-members'),
  getJobs: () => ipcRenderer.invoke('get-jobs'),
  deleteMember: (id) => ipcRenderer.invoke('delete-member', id),
  updateMember: (data) => ipcRenderer.invoke('update-member', data)
});