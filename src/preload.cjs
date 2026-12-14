const {contextBridge,ipcRenderer} = require('electron');
const subscribe = channel => callback => {
  const listener = (_event,value)=>callback(value);
  ipcRenderer.on(channel,listener);return ()=>ipcRenderer.removeListener(channel,listener);
};
contextBridge.exposeInMainWorld('toki',Object.freeze({
  get:()=>ipcRenderer.invoke('toki:get'),command:command=>ipcRenderer.invoke('toki:command',command),
  onStatus:subscribe('toki:status'),onAction:subscribe('toki:action'),onPointer:subscribe('toki:pointer'),
  onTelemetry:subscribe('toki:telemetry'),onVisibility:subscribe('toki:visibility'),
  hit:value=>ipcRenderer.send('toki:hit',!!value),drag:(phase,point)=>ipcRenderer.send('toki:drag',{phase,point}),
  report:value=>ipcRenderer.send('toki:runtime',value),
  visibility:value=>ipcRenderer.send('toki:surface-visibility',!!value),
}));
