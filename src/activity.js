'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const SVG_NS='http://www.w3.org/2000/svg';
  const card=document.querySelector('.activity-card');
  let snapshot=null,listKey='',recentKey='',hasEntered=false;
  const labels={working:'进行中',waiting:'待确认',completed:'已完成',error:'异常',idle:'待机'};
  const modes=['background','quiet','always'];
  const modeNames={background:'后台时弹泡',quiet:'勿扰',always:'始终弹泡'};
  async function command(value) {
    try {return await window.toki.command(value);}
    catch(error) {$('activity-notice').textContent=error.message;$('activity-notice').hidden=false;}
  }
  function make(tag,className,text) {
    const element=document.createElement(tag);element.className=className;
    if(text!==undefined)element.textContent=text;
    return element;
  }
  function makeCloseIcon() {
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox','0 0 12 12');svg.setAttribute('width','10');svg.setAttribute('height','10');
    svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(SVG_NS,'path');
    path.setAttribute('d','M3 3l6 6M9 3l-6 6');
    svg.append(path);
    return svg;
  }
  function playEnter(side) {
    if(side)document.documentElement.dataset.side=side;
    hasEntered=true;
    card.classList.remove('closing','open');
    void card.offsetWidth;
    card.classList.add('open');
  }
  function playLeave(side) {
    if(side)document.documentElement.dataset.side=side;
    card.classList.remove('open');
    card.classList.add('closing');
  }
  function elapsed(session) {
    const seconds=Math.floor(session.elapsedMs/1000);
    return seconds<60?`${seconds}s`:`${Math.floor(seconds/60)}m ${seconds%60}s`;
  }
  function render(value) {
    snapshot=value;
    document.documentElement.dataset.theme=value.theme;
    if(value.traySide)document.documentElement.dataset.side=value.traySide;
    document.documentElement.dataset.reducedMotion=String(!!value.settings?.reducedMotion);
    if(!hasEntered)playEnter(value.traySide || 'left');
    const sessions=value.sessions.filter(session=>!session.stale && (session.state!=='idle' || session.unread));
    const key=JSON.stringify(sessions.map(({elapsedMs,...session})=>session));
    if(key!==listKey) {
      listKey=key;$('task-list').replaceChildren();
      for(const session of sessions) {
        const row=make('article','task');row.dataset.state=session.state;
        const open=make('button','task-open');open.type='button';
        open.setAttribute('aria-label',`打开 ${session.agent} ${session.title}`);
        open.title=session.agent==='antigravity'?'唤起 Antigravity，可复制标题或 ID 定位':session.agent==='codex'?'打开这个 Codex 对话':'未配置应用跳转';
        const icon=make('span','agent-icon',session.agent==='antigravity'?'AGY':session.agent==='codex'?'CX':session.agent.slice(0,2).toUpperCase());
        const content=make('span','task-content'),heading=make('span','task-heading');
        heading.append(make('i',''),make('span','task-name',session.title));
        const meta=make('span','task-meta');
        meta.append(make('span','activity',[session.project,session.activity || labels[session.state]].filter(Boolean).join(' · ')));
        const time=make('time','',elapsed(session));time.dataset.session=`${session.agent}:${session.sessionId}`;meta.append(time);
        content.append(heading,meta);
        const detail=[session.toolName,session.model].filter(Boolean).join(' · ');
        if(detail)content.append(make('span','task-detail',detail));
        if(session.demo || session.fullyIdle===false)content.append(make('span','task-extra',session.demo?'测试事件':'后台仍在运行'));
        open.append(icon,content);open.addEventListener('click',()=>command({type:'open-agent',agent:session.agent,sessionId:session.sessionId}));
        const actions=make('div','row-actions');
        if(session.agent==='antigravity')for(const [field,label] of [['title','复制标题'],['id','复制 ID']]) {
          const button=make('button','',field==='title'?'标题':'ID');button.type='button';button.title=label;button.setAttribute('aria-label',label);
          button.addEventListener('click',()=>command({type:'copy-session',agent:session.agent,sessionId:session.sessionId,field}));actions.append(button);
        }
        const clear=make('button','icon-clear');clear.type='button';clear.setAttribute('aria-label',`清除 ${session.title}`);clear.title='仅从列表移除，不停止任务';
        clear.append(makeCloseIcon());
        clear.addEventListener('click',()=>command({type:'clear-session',agent:session.agent,sessionId:session.sessionId}));actions.append(clear);
        row.append(open,actions);$('task-list').append(row);
      }
    } else {
      const times=new Map(sessions.map(session=>[`${session.agent}:${session.sessionId}`,elapsed(session)]));
      document.querySelectorAll('time[data-session]').forEach(time=>time.textContent=times.get(time.dataset.session)||'');
    }
    const activeCount=sessions.filter(session=>['working','waiting','error'].includes(session.state)).length;
    $('live-badge').textContent=String(activeCount);
    $('live-badge').hidden=!activeCount;
    $('empty').hidden=!!sessions.length;
    $('onboarding').hidden=sessions.length>0 || value.hooks.installed || value.antigravity.installed;
    $('task-count').textContent=`${sessions.length} 项`;
    const mode=value.settings.notificationMode || 'background';
    $('notifications').dataset.mode=mode;
    $('notifications').title=`气泡通知：${modeNames[mode]}`;
    $('notifications').setAttribute('aria-label',`通知策略：${modeNames[mode]}`);
    $('pin').setAttribute('aria-pressed',String(value.settings.trayPinned));
    $('pin').title=value.settings.trayPinned?'取消固定':'固定显示';
    const recent=(value.recent || []).filter(item=>!value.sessions.some(session=>session.agent==='codex' && session.sessionId===item.sessionId));
    const nextRecent=JSON.stringify(recent);
    if(recentKey!==nextRecent) {
      recentKey=nextRecent;$('recent-list').replaceChildren();
      for(const item of recent) {
        const button=make('button','recent-row',item.title);button.type='button';
        button.addEventListener('click',()=>command({type:'open-agent',agent:'codex',sessionId:item.sessionId}));$('recent-list').append(button);
      }
    }
    $('recent-section').hidden=!recent.length;
  }
  $('notifications').addEventListener('click',()=>command({type:'settings',patch:{notificationMode:modes[(modes.indexOf(snapshot.settings.notificationMode)+1)%modes.length]}}));
  $('pin').addEventListener('click',()=>command({type:'settings',patch:{trayPinned:!snapshot.settings.trayPinned}}));
  $('close').addEventListener('click',()=>command({type:'tray-close'}));
  $('clear-completed').addEventListener('click',()=>command({type:'clear-completed'}));
  $('settings').addEventListener('click',()=>command({type:'panel',tab:'settings'}));
  document.querySelectorAll('[data-connect]').forEach(button=>button.addEventListener('click',()=>command({type:button.dataset.connect==='codex'?'install-hooks':'install-antigravity'})));
  document.body.addEventListener('pointerenter',()=>command({type:'tray-enter'}));
  document.body.addEventListener('pointerleave',()=>command({type:'tray-leave'}));
  document.addEventListener('keydown',event=>{if(event.key==='Escape')command({type:'tray-close'});});
  window.toki.onAction(value=>{
    if(value.type==='tray-enter-anim')playEnter(value.side);
    if(value.type==='tray-leave-anim')playLeave(value.side);
  });
  new ResizeObserver(()=>window.toki.command({type:'tray-size',height:card.getBoundingClientRect().height+14})).observe(card);
  window.toki.onStatus(render);window.toki.get().then(render);
})();
