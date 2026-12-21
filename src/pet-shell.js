'use strict';
window.TokiPetShell=class {
  constructor() {
    this.SVG_NS='http://www.w3.org/2000/svg';
    this.dock=document.querySelector('#quick-dock');
    this.toast=document.querySelector('#dock-toast');
    this.fxSwap=document.querySelector('#fx-swap');
    this.stickers=document.querySelector('#sticker-layer');
    this.hoverTimer=null;this.leaveTimer=null;this.dockHideTimer=null;
    this.toastTimer=null;this.toastHideTimer=null;this.swapTimer=null;
    this.hovered=false;this.dockVisible=false;
    this.formNames={smart:'智能换装',maid:'战斗女仆',mecha:'阿比·埃舒',daily:'纯日常'};
    this.dock.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{
      const cmd=button.dataset.command;
      if(cmd==='cycle-form') {
        window.toki.command({type:'cycle-form'}).then(next=>{
          const label=this.formNames[next?.settings?.formStrategy];
          if(label)this.flashToast(label);
        }).catch(()=>{});
      } else {
        window.toki.command({type:cmd});
      }
    }));
    this.dock.addEventListener('pointerdown',event=>event.stopPropagation());
    this.dock.addEventListener('pointerenter',()=>this.hover(true));
  }
  reduced() {
    return document.body.dataset.reducedMotion==='true' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
  svg(tag,attrs={}) {
    const node=document.createElementNS(this.SVG_NS,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
    return node;
  }
  buildSticker(kind) {
    const root=this.svg('svg',{viewBox:'0 0 32 32',width:28,height:28,fill:'none'});
    if(kind==='heart') {
      root.append(this.svg('path',{
        d:'M16 26.8s-9.6-6-11.2-11.6C3.5 10.8 6.4 6.6 10.9 6.6c2.3 0 4.1 1.2 5.1 3 1-1.8 2.8-3 5.1-3 4.5 0 7.4 4.2 6.1 8.6-1.6 5.6-11.2 11.6-11.2 11.6Z',
        fill:'#ff6fa4',stroke:'#ffffff','stroke-width':2.2,'stroke-linejoin':'round',
      }));
      root.append(this.svg('ellipse',{cx:11.2,cy:12.1,rx:2.1,ry:1.2,transform:'rotate(-32 11.2 12.1)',fill:'#ffd8e7'}));
    } else if(kind==='note') {
      root.append(this.svg('circle',{cx:16,cy:16,r:12.5,fill:'#ffffff',stroke:'#2cb9f2','stroke-width':2}));
      root.append(this.svg('path',{d:'M14.2 21V11.2l7.2-1.8v9.2',stroke:'#179ad4','stroke-width':2.1,'stroke-linecap':'round','stroke-linejoin':'round'}));
      root.append(this.svg('ellipse',{cx:11.8,cy:21,rx:2.6,ry:2,fill:'#179ad4'}));
      root.append(this.svg('ellipse',{cx:19,cy:18.8,rx:2.6,ry:2,fill:'#179ad4'}));
    } else if(kind==='sparkle') {
      root.append(this.svg('path',{
        d:'M15 3.6l2.9 7.8 7.8 2.9-7.8 2.9-2.9 7.8-2.9-7.8-7.8-2.9 7.8-2.9Z',
        fill:'#ffe042',stroke:'#ffffff','stroke-width':1.9,'stroke-linejoin':'round',
      }));
      root.append(this.svg('path',{
        d:'M24.6 18.6l1.2 3.1 3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2Z',
        fill:'#4fd4ff',stroke:'#ffffff','stroke-width':1.1,'stroke-linejoin':'round',
      }));
    } else if(kind==='alert') {
      root.append(this.svg('rect',{x:6,y:4,width:20,height:24,rx:10,fill:'#fff8eb',stroke:'#e38d14','stroke-width':2.2}));
      root.append(this.svg('path',{d:'M16 9.8v7.6',stroke:'#d47c08','stroke-width':2.8,'stroke-linecap':'round'}));
      root.append(this.svg('circle',{cx:16,cy:21.6,r:1.7,fill:'#d47c08'}));
    } else if(kind==='question') {
      root.append(this.svg('circle',{cx:16,cy:16,r:12.5,fill:'#fff3f5',stroke:'#e05263','stroke-width':2.1}));
      root.append(this.svg('path',{d:'M12.6 12.6a3.5 3.5 0 1 1 5.2 3c-1 .6-1.8 1.2-1.8 2.5',stroke:'#d43d50','stroke-width':2.4,'stroke-linecap':'round'}));
      root.append(this.svg('circle',{cx:16,cy:22,r:1.5,fill:'#d43d50'}));
    } else {
      root.append(this.svg('path',{d:'M8 18.5h6.5L8 24.8h6.5',stroke:'#7c8cf8','stroke-width':2.4,'stroke-linecap':'round','stroke-linejoin':'round'}));
      root.append(this.svg('path',{d:'M15.8 11.2h6.8l-6.8 6.4h6.8',stroke:'#5f72ee','stroke-width':2.4,'stroke-linecap':'round','stroke-linejoin':'round'}));
      root.append(this.svg('path',{d:'M21.8 5.5h5l-5 4.7h5',stroke:'#a3afff','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));
    }
    return root;
  }
  sticker(kind,pos={x:120,y:96}) {
    if(!this.stickers)return;
    const node=document.createElement('div');
    node.className='emo-sticker';
    node.dataset.kind=kind;
    node.style.left=`${Math.round(pos.x)}px`;
    node.style.top=`${Math.round(pos.y)}px`;
    node.append(this.buildSticker(kind));
    this.stickers.replaceChildren(node);
    const ttl=this.reduced()?850:1220;
    setTimeout(()=>{if(node.parentNode)node.remove();},ttl);
  }
  swapFlash(theme=null) {
    if(!this.fxSwap || this.reduced())return;
    const colors=theme?.sparkColors;
    const ring=this.fxSwap.querySelector('.fx-ring');
    const veil=this.fxSwap.querySelector('.fx-veil');
    if(ring && theme?.accentBright) {
      ring.style.borderColor=theme.accentBright;
      ring.style.boxShadow=`0 0 16px ${theme.accentBright}8c,inset 0 0 12px rgba(255,255,255,.45)`;
    }
    if(veil && theme?.accentBright) {
      veil.style.background=`linear-gradient(transparent,${theme.accentBright}8f,rgba(255,255,255,.62),transparent)`;
    }
    if(Array.isArray(colors)) {
      this.fxSwap.querySelectorAll('.fx-star').forEach((star,idx)=>{if(colors[idx])star.setAttribute('fill',colors[idx]);});
    }
    clearTimeout(this.swapTimer);
    this.fxSwap.classList.remove('active');
    void this.fxSwap.offsetWidth;
    this.fxSwap.classList.add('active');
    this.swapTimer=setTimeout(()=>{this.fxSwap.classList.remove('active');this.swapTimer=null;},430);
  }
  scan() {this.swapFlash();}
  setOpen(element,open,timerKey,delay=190) {
    clearTimeout(this[timerKey]);this[timerKey]=null;
    if(open) {
      if(element.hidden) {
        element.classList.remove('open');
        element.hidden=false;
        void element.offsetWidth;
      }
      element.classList.add('open');
    } else {
      if(element.hidden)return;
      element.classList.remove('open');
      if(this.reduced()){element.hidden=true;return;}
      this[timerKey]=setTimeout(()=>{element.hidden=true;this[timerKey]=null;},delay);
    }
  }
  flashToast(text,duration=1250) {
    clearTimeout(this.toastTimer);
    this.toast.textContent=text;
    this.setOpen(this.toast,true,'toastHideTimer',170);
    this.toastTimer=setTimeout(()=>this.setOpen(this.toast,false,'toastHideTimer',170),duration);
  }
  update(value) {
    const forms=value.character?.forms || [];
    const labelOf=(slot,fallback)=>forms.find(f=>f.slot===slot)?.strategyLabel || fallback;
    this.formNames={smart:'智能换装',daily:labelOf('daily','纯日常'),combat:labelOf('combat','战斗常驻'),special:labelOf('special','特殊形态'),maid:labelOf('combat','战斗常驻'),mecha:labelOf('special','特殊形态')};
    const label=this.formNames[value.settings.formStrategy] || '智能换装';
    this.dock.querySelector('[data-command=cycle-form]').title=`形态：${label}（点击切换）`;
    const display=value.character?.meta?.displayName || '角色';
    const root=document.documentElement;
    const theme=value.character?.theme || {};
    const preset=['sky','spotlight','pastel','beach','track','tactical','magical'].includes(theme.stagePreset)?theme.stagePreset:'sky';
    const pref=value.settings?.theme || 'system';
    const tone=pref==='light'?'light':pref==='dark'?'dark':(['spotlight','tactical','magical'].includes(preset)?'dark':'light');
    root.dataset.stagePreset=preset;
    root.dataset.stageTone=tone;
    if(theme.accent)root.style.setProperty('--char-accent',theme.accent);
    if(theme.accentBright)root.style.setProperty('--char-bright',theme.accentBright);
    if(theme.accentDeep)root.style.setProperty('--char-deep',theme.accentDeep);
    if(theme.secondary)root.style.setProperty('--char-secondary',theme.secondary);
    if(theme.cta)root.style.setProperty('--char-cta',theme.cta);
    if(theme.haloColor)root.style.setProperty('--char-halo',theme.haloColor);
    document.querySelector('#scene')?.setAttribute('aria-label',`${display} 3D 桌宠，单击互动，双击打开 Agent，拖动移动，右键菜单`);
  }
  hover(value) {
    if(value===this.hovered)return;
    this.hovered=value;clearTimeout(this.hoverTimer);clearTimeout(this.leaveTimer);
    if(value)this.hoverTimer=setTimeout(()=>this.showDock(),220);
    else this.leaveTimer=setTimeout(()=>this.hideDock(),220);
  }
  notifyDock(open) {
    if(this.dockVisible===open)return;
    this.dockVisible=open;
    window.toki.command({type:'dock-state',open}).catch(()=>{});
  }
  showDock() {
    clearTimeout(this.hoverTimer);clearTimeout(this.leaveTimer);
    this.setOpen(this.dock,true,'dockHideTimer',190);
    this.notifyDock(true);
  }
  hideDock() {
    clearTimeout(this.hoverTimer);clearTimeout(this.leaveTimer);
    this.setOpen(this.dock,false,'dockHideTimer',190);
    this.notifyDock(false);
  }
  hit(point) {
    if(!point || this.dock.hidden || !this.dock.classList.contains('open'))return false;
    const box=this.dock.getBoundingClientRect();
    return point.x>=box.left && point.x<=box.right && point.y>=box.top && point.y<=box.bottom;
  }
};
