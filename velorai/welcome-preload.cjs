const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('welcome',{
 send:(action,value)=>ipcRenderer.invoke('velorai:onboard',action,value),
 onCode:fn=>ipcRenderer.on('velorai:code',(_,code)=>fn(code))
})
