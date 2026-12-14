'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
function trayBounds(pet, area, height=350) {
  const width=320, gap=8;
  const right=pet.x+pet.width+gap-24;
  const left=pet.x-width-gap+24;
  let side='right',x=right,y=pet.y+Math.max(0,(pet.height-height)/2);
  if (right+width>area.x+area.width) {side='left';x=left;}
  if (x<area.x && right+width>area.x+area.width) {
    side=pet.y-height-gap>=area.y?'top':'bottom';
    x=pet.x+(pet.width-width)/2;
    y=side==='top'?pet.y-height-gap:pet.y+pet.height+gap;
  }
  x=Math.max(area.x+6,Math.min(x,area.x+area.width-width-6));
  y=Math.max(area.y+6,Math.min(y,area.y+area.height-height-6));
  return {x:Math.round(x),y:Math.round(y),width,height,side};
}
function stackBounds(pet, area, width=278, height=66) {
  const restY=pet.y+Math.round(pet.height*0.85);
  const openY=pet.y+pet.height-Math.round(pet.height*0.03)+5;
  const shift=Math.max(0,openY-restY);
  const bottomHeight=height+shift;
  const aboveY=pet.y-height+Math.round(pet.height*0.14);
  const fitsBelow=restY+bottomHeight<=area.y+area.height-4;
  const fitsAbove=aboveY>=area.y+4;
  const side=!fitsBelow && fitsAbove?'top':'bottom';
  const dockShift=side==='bottom'?shift:0;
  const winHeight=height+dockShift;
  let x=pet.x+(pet.width-width)/2;
  let y=side==='bottom'?restY:aboveY;
  x=Math.max(area.x+6,Math.min(x,area.x+area.width-width-6));
  y=Math.max(area.y+4,Math.min(y,area.y+area.height-winHeight-4));
  return {x:Math.round(x),y:Math.round(y),width:Math.round(width),height:Math.round(winHeight),side,dockShift:Math.round(dockShift)};
}
function speechBounds(pet, area, width=240, height=96) {
  const rightX=pet.x+pet.width*0.56;
  const leftX=pet.x+pet.width*0.44-width;
  const preferRight=rightX+width<=area.x+area.width-6;
  const fitsLeft=leftX>=area.x+6;
  const side=!preferRight && fitsLeft?'left':'right';
  const anchorY=pet.y+pet.height*0.37;
  let x=side==='right'?rightX:leftX;
  let y=anchorY-height;
  x=Math.max(area.x+6,Math.min(x,area.x+area.width-width-6));
  y=Math.max(area.y+6,Math.min(y,area.y+area.height-height-6));
  return {x:Math.round(x),y:Math.round(y),width:Math.round(width),height:Math.round(height),side};
}
function cutinBounds(pet, area, width=500, height=106) {
  let x=pet.x+(pet.width-width)/2;
  let y=pet.y+pet.height*0.15-height/2;
  x=Math.max(area.x+10,Math.min(x,area.x+area.width-width-10));
  y=Math.max(area.y+10,Math.min(y,area.y+area.height-height-10));
  return {x:Math.round(x),y:Math.round(y),width:Math.round(width),height:Math.round(height)};
}
function agentForBundle(bundleId) {
  if (bundleId==='com.google.antigravity') return 'antigravity';
  if (bundleId==='com.openai.codex' || bundleId==='com.openai.chat') return 'codex';
  return null;
}
function startForegroundMonitor(root, onChange) {
  const executable=path.join(root.endsWith('app.asar')?root+'.unpacked':root,'assets','foreground-monitor');
  if (process.platform!=='darwin' || !fs.existsSync(executable)) return null;
  const child=spawn(executable,[],{stdio:['ignore','pipe','ignore']});
  let pending='';
  child.stdout.on('data',chunk=>{
    pending+=chunk.toString();
    const lines=pending.split('\n');pending=lines.pop().slice(-160);
    for (const line of lines) if (/^[A-Za-z0-9.-]{0,160}$/.test(line)) onChange(line);
  });
  child.on('error',()=>{});
  return child;
}
function notificationAllowed(settings, agent, foreground) {
  if (!settings.bubble || settings.notificationMode==='quiet') return false;
  if (settings.notificationMode==='always') return true;
  if (!agent) return true;
  return agentForBundle(foreground)!==agent;
}
module.exports={trayBounds,stackBounds,speechBounds,cutinBounds,agentForBundle,startForegroundMonitor,notificationAllowed};
