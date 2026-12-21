'use strict';
(() => {
  const SVG_NS='http://www.w3.org/2000/svg';
  const PILL_H=48;
  const GAP=6;
  const MAX_VISIBLE_EXPANDED=6;
  const WIDTH=278;
  const shell=document.getElementById('stack-shell');
  const list=document.getElementById('stack-list');
  const nodes=new Map();
  let items=[];
  let expanded=false;
  let side='bottom';
  let dockOffset=0;
  let lastReported='';
  function applyDockOffset() {
    shell.style.setProperty('--dock-y',`${side==='bottom'?dockOffset:0}px`);
  }

  const PRIORITY={waiting:4,error:3,working:2,completed:1};
  const FALLBACK_ACTION={working:'进行中',waiting:'等待确认',completed:'已完成',error:'执行失败'};
  const AGENT_LABELS={codex:'Codex',antigravity:'Antigravity'};

  function svgEl(tag,attrs={}) {
    const el=document.createElementNS(SVG_NS,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
    return el;
  }
  function buildStatusIcon(state) {
    const svg=svgEl('svg',{viewBox:'0 0 16 16',width:15,height:15,fill:'none','aria-hidden':'true'});
    if(state==='working') {
      svg.append(svgEl('circle',{cx:8,cy:8,r:5.6,stroke:'currentColor','stroke-width':1.6,opacity:.24}));
      svg.append(svgEl('path',{class:'ico-spin',d:'M8 2.4a5.6 5.6 0 0 1 5.6 5.6',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round'}));
    } else if(state==='waiting') {
      svg.append(svgEl('circle',{cx:8,cy:8,r:6,fill:'currentColor',opacity:.18}));
      svg.append(svgEl('circle',{class:'ico-dot',cx:8,cy:8,r:3.2,fill:'currentColor'}));
    } else if(state==='completed') {
      svg.append(svgEl('circle',{cx:8,cy:8,r:6,fill:'currentColor',opacity:.15}));
      svg.append(svgEl('path',{d:'M5.2 8.2l2 2 3.7-4.1',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round'}));
    } else {
      svg.append(svgEl('circle',{cx:8,cy:8,r:6,fill:'currentColor',opacity:.16}));
      svg.append(svgEl('path',{d:'M8 4.9v3.6',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round'}));
      svg.append(svgEl('circle',{cx:8,cy:11.1,r:.95,fill:'currentColor'}));
    }
    return svg;
  }
  function buildCloseIcon() {
    const svg=svgEl('svg',{viewBox:'0 0 12 12',width:10,height:10,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','aria-hidden':'true'});
    svg.append(svgEl('path',{d:'M3 3l6 6M9 3l-6 6'}));
    return svg;
  }
  function createPill(key) {
    const row=document.createElement('div');
    row.className='pill';
    row.dataset.key=key;

    const main=document.createElement('button');
    main.type='button';
    main.className='pill-main';

    const status=document.createElement('span');
    status.className='pill-status';

    const body=document.createElement('span');
    body.className='pill-body';
    const title=document.createElement('span');
    title.className='pill-title';
    const action=document.createElement('span');
    action.className='pill-action';
    body.append(title,action);

    const badge=document.createElement('span');
    badge.className='stack-count';
    badge.hidden=true;

    main.append(status,body,badge);
    main.addEventListener('click',()=>{
      const data=row._session;
      if(!data)return;
      if(items.length>1 && !expanded) {
        window.toki.command({type:'stack-expand'});
      } else {
        window.toki.command({type:'open-agent',agent:data.agent,sessionId:data.sessionId}).catch(()=>{});
      }
    });

    const dismiss=document.createElement('button');
    dismiss.type='button';
    dismiss.className='pill-dismiss';
    dismiss.title='移除气泡';
    dismiss.append(buildCloseIcon());
    dismiss.addEventListener('click',event=>{
      event.stopPropagation();
      const data=row._session;
      if(!data)return;
      window.toki.command({type:'clear-session',agent:data.agent,sessionId:data.sessionId}).catch(()=>{});
    });

    row.append(main,dismiss);
    list.append(row);
    const entry={row,main,status,title,action,badge,dismiss,state:''};
    nodes.set(key,entry);
    return entry;
  }
  function actionText(session) {
    const state=session.capsuleState;
    if(state==='completed')return '已完成';
    if(state==='error')return session.activity && session.activity!=='运行命令' ? session.activity : '执行失败';
    if(state==='waiting')return session.activity || '等待确认';
    return session.activity || FALLBACK_ACTION[state] || '进行中';
  }
  function reportSize(listHeight,scrollable) {
    const visibleHeight=scrollable?Math.min(listHeight,MAX_VISIBLE_EXPANDED*PILL_H+(MAX_VISIBLE_EXPANDED-1)*GAP):listHeight;
    const totalHeight=Math.max(66,Math.ceil(visibleHeight+18));
    const key=`${WIDTH}x${totalHeight}:${expanded}`;
    if(key===lastReported)return;
    lastReported=key;
    window.toki.command({type:'stack-size',width:WIDTH,height:totalHeight}).catch(()=>{});
  }
  function layout() {
    const count=items.length;
    if(count<=1)expanded=false;
    const isStacked=count>1 && !expanded;
    const flipTop=side==='top';
    const peekCount=Math.min(Math.max(count-1,0),2);
    const topBase=isStacked && flipTop?peekCount*7:0;
    const listHeight=count===0
      ? 0
      : expanded
        ? count*PILL_H+(count-1)*GAP
        : PILL_H+peekCount*7;
    const scrollable=expanded && count>MAX_VISIBLE_EXPANDED;

    shell.classList.toggle('expanded',expanded);
    shell.classList.toggle('stacked',isStacked);
    shell.classList.toggle('scrollable',scrollable);
    list.style.height=`${listHeight}px`;

    items.forEach((session,index)=>{
      const key=`${session.agent}:${session.sessionId}`;
      const entry=nodes.get(key);
      if(!entry)return;
      const {row,main,badge,dismiss}=entry;
      row.dataset.index=String(index);
      const hiddenBack=isStacked && index>2;
      const isBack=isStacked && index>0;
      row.classList.toggle('stacked-back',isBack);
      row.classList.toggle('stacked-hidden',hiddenBack);
      row.classList.toggle('dismissible',!isStacked);
      row.style.zIndex=String(Math.max(1,100-index));
      row.style.transitionDelay=expanded?`${Math.min(index*18,90)}ms`:'0ms';

      if(expanded || count===1) {
        row.style.transform=`translate3d(0,${index*(PILL_H+GAP)}px,0) scale(1)`;
        row.style.opacity='1';
        row.style.removeProperty('--hover-t1');
        row.style.removeProperty('--hover-t2');
      } else if(index===0) {
        row.style.transform=`translate3d(0,${topBase}px,0) scale(1)`;
        row.style.opacity='1';
      } else if(index===1) {
        const dy=flipTop?topBase-7:7;
        const hdy=flipTop?topBase-10:10;
        row.style.transform=`translate3d(0,${dy}px,0) scale(.945)`;
        row.style.setProperty('--hover-t1',`translate3d(0,${hdy}px,0) scale(.952)`);
        row.style.opacity='.88';
      } else if(index===2) {
        const dy=flipTop?topBase-13.5:13.5;
        const hdy=flipTop?topBase-18.5:18.5;
        row.style.transform=`translate3d(0,${dy}px,0) scale(.89)`;
        row.style.setProperty('--hover-t2',`translate3d(0,${hdy}px,0) scale(.902)`);
        row.style.opacity='.68';
      } else {
        const dy=flipTop?topBase-16:16;
        row.style.transform=`translate3d(0,${dy}px,0) scale(.85)`;
        row.style.opacity='0';
      }

      const showCount=isStacked && index===0;
      badge.hidden=!showCount;
      if(showCount)badge.textContent=`+${count-1}`;
      const agentName=AGENT_LABELS[session.agent] || session.agent;
      main.title=showCount?`共 ${count} 个会话，点击展开`:`${agentName} · 点击打开`;
      main.setAttribute('aria-label',showCount
        ? `${session.title}，${actionText(session)}，共 ${count} 个会话，点击展开`
        : `打开 ${agentName}：${session.title}，${actionText(session)}`);
      dismiss.setAttribute('aria-label',`移除 ${session.title}`);
    });

    if(count>0) {
      reportSize(listHeight,scrollable);
      if(!shell.classList.contains('visible')) {
        void shell.offsetWidth;
        shell.classList.add('visible');
      }
    } else {
      shell.classList.remove('visible');
      lastReported='';
    }
  }
  function applyStageTheme(value) {
    const root=document.documentElement;
    const theme=value.character?.theme || {};
    const preset=['sky','spotlight','pastel','beach','track','tactical','magical'].includes(theme.stagePreset)?theme.stagePreset:'sky';
    const pref=value.settings?.theme || 'system';
    const tone=pref==='light'?'light':pref==='dark'?'dark':(['spotlight','tactical','magical'].includes(preset)?'dark':'light');
    root.dataset.theme=value.theme || tone;
    root.dataset.stagePreset=preset;
    root.dataset.stageTone=tone;
    root.dataset.reducedMotion=String(!!value.settings?.reducedMotion);
    if(theme.accent)root.style.setProperty('--char-accent',theme.accent);
    if(theme.accentBright)root.style.setProperty('--char-bright',theme.accentBright);
    if(theme.accentDeep)root.style.setProperty('--char-deep',theme.accentDeep);
    if(theme.secondary)root.style.setProperty('--char-secondary',theme.secondary);
    if(theme.cta)root.style.setProperty('--char-cta',theme.cta);
    if(theme.ctaInk)root.style.setProperty('--char-cta-ink',theme.ctaInk);
    if(theme.haloColor)root.style.setProperty('--char-halo',theme.haloColor);
  }
  function render(value) {
    applyStageTheme(value);
    if(value.stackSide) {
      side=value.stackSide;
      document.documentElement.dataset.side=side;
    }
    if(typeof value.stackOffset==='number')dockOffset=Math.max(0,Math.round(value.stackOffset));
    applyDockOffset();
    if(typeof value.stackExpanded==='boolean')expanded=value.stackExpanded;

    items=(value.sessions || [])
      .filter(s=>!!s.capsuleState)
      .sort((a,b)=>(PRIORITY[b.capsuleState]||0)-(PRIORITY[a.capsuleState]||0) || b.updatedAt-a.updatedAt);

    const alive=new Set(items.map(s=>`${s.agent}:${s.sessionId}`));
    for(const [key,entry] of nodes.entries()) {
      if(!alive.has(key)){entry.row.remove();nodes.delete(key);}
    }
    for(const session of items) {
      const key=`${session.agent}:${session.sessionId}`;
      const entry=nodes.get(key) || createPill(key);
      entry.row._session=session;
      const state=session.capsuleState;
      entry.row.dataset.state=state;
      if(entry.state!==state) {
        entry.state=state;
        entry.status.replaceChildren(buildStatusIcon(state));
      }
      entry.title.textContent=session.title;
      entry.action.textContent=actionText(session);
    }
    layout();
  }
  window.toki.onAction(action=>{
    if(action.type==='stack-state') {
      if(typeof action.expanded==='boolean')expanded=action.expanded;
      if(action.side){side=action.side;document.documentElement.dataset.side=side;}
      if(typeof action.offset==='number')dockOffset=Math.max(0,Math.round(action.offset));
      applyDockOffset();
      layout();
    }
    if(action.type==='stack-leave')shell.classList.remove('visible');
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && expanded)window.toki.command({type:'stack-collapse'}).catch(()=>{});
  });
  window.toki.onStatus(render);
  window.toki.get().then(render);
})();
