'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const SVG_NS='http://www.w3.org/2000/svg';
  const TABS=['overview','motion','furniture','settings'];
  const F=window.SchaleFurniture;
  let snapshot=null,catalog=[],category='全部',form='all',search='',favoritesOnly=false;
  const portraits=new Map();
  let catalogKey='',favoriteKey='',rosterKey='',activeCharId='',haloKey='',noticeTimer,previewInfo=null;
  const names={idle:'待机',working:'工作中',waiting:'待确认',completed:'已完成',error:'异常'};
  const toggles=['autonomous','stage','bubble','alwaysOnTop','reducedMotion','startQuiet','hideInFullscreen',
    'batterySaver','randomVariants','mechaEasterEggs','gaze','contactShadow','exCutin','strictPrivacy'];
  const selects=['facing','preset','theme','notificationMode','doubleClickAgent','primaryAgent','secondaryAgent'];
  const normalizeSlot=v=>v==='maid'?'combat':v==='mecha'?'special':(v || 'smart');

  function darkenHex(hex,factor=0.80) {
    if(!/^#[0-9a-fA-F]{6}$/.test(hex || ''))return '#c8a41e';
    const ch=off=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(off,off+2),16)*factor)));
    return `#${ch(1).toString(16).padStart(2,'0')}${ch(3).toString(16).padStart(2,'0')}${ch(5).toString(16).padStart(2,'0')}`;
  }
  async function command(value) {
    try {return await window.toki.command(value);}
    catch(error){notice(error.message,true);return null;}
  }
  function notice(text,error=false) {
    clearTimeout(noticeTimer);
    $('notice').textContent=text;
    $('notice').classList.toggle('error',error);
    if(text)noticeTimer=setTimeout(()=>$('notice').textContent='',5200);
  }
  function make(tag,className,text) {
    const element=document.createElement(tag);
    if(className)element.className=className;
    if(text!==undefined)element.textContent=text;
    return element;
  }
  function makeSvg(size,viewBox,d,filled=false,strokeWidth=1.55) {
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox',viewBox);
    svg.setAttribute('width',String(size));
    svg.setAttribute('height',String(size));
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('fill',filled?'currentColor':'none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width',String(strokeWidth));
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('stroke-linecap','round');
    const path=document.createElementNS(SVG_NS,'path');
    path.setAttribute('d',d);
    svg.append(path);
    return svg;
  }
  function renderHaloWatermark(shapes) {
    const key=JSON.stringify(shapes || []);
    if(key===haloKey)return;
    haloKey=key;
    const svg=$('stage-halo');
    svg.replaceChildren();
    for(const shape of shapes || []) {
      const node=document.createElementNS(SVG_NS,shape.tag);
      for(const [k,v] of Object.entries(shape.attrs || {}))node.setAttribute(k,String(v));
      svg.append(node);
    }
  }
  const STAGE_PRESETS=['sky','spotlight','pastel','beach','track','tactical','magical'];
  const DARK_DEFAULT_PRESETS=new Set(['spotlight','tactical','magical']);
  function applyStageTheme(character,settingsTheme,resolvedTheme) {
    const root=document.documentElement;
    const theme=character?.theme || {};
    const preset=STAGE_PRESETS.includes(theme.stagePreset)?theme.stagePreset:'sky';
    // Honor explicit user light/dark override; under "system", let spotlight/tactical/magical shine in dark tone.
    const tone=settingsTheme==='light'
      ? 'light'
      : settingsTheme==='dark'
        ? 'dark'
        : (DARK_DEFAULT_PRESETS.has(preset)?'dark':'light');
    root.dataset.theme=resolvedTheme || tone;
    root.dataset.stagePreset=preset;
    root.dataset.stageTone=tone;
    if(theme.accent)root.style.setProperty('--char-accent',theme.accent);
    if(theme.accentBright)root.style.setProperty('--char-bright',theme.accentBright);
    if(theme.accentDeep)root.style.setProperty('--char-deep',theme.accentDeep);
    if(theme.cta) {
      root.style.setProperty('--char-cta',theme.cta);
      root.style.setProperty('--char-cta-lip',darkenHex(theme.cta,0.82));
    }
    if(theme.ctaInk)root.style.setProperty('--char-cta-ink',theme.ctaInk);
    if(theme.secondary)root.style.setProperty('--char-secondary',theme.secondary);
    if(theme.haloColor)root.style.setProperty('--char-halo',theme.haloColor);
    $('stage-watermark').textContent=theme.watermarkText || character?.meta?.badge || '';
    renderHaloWatermark(theme.haloShapes);
  }
  function renderCharacterMeta(character) {
    if(!character?.meta)return;
    const {meta,forms=[]}=character;
    $('char-club').textContent=[meta.school,meta.club].filter(Boolean).join(' · ') || meta.code || '';
    $('char-name').textContent=meta.displayName || meta.name;
    $('char-subtitle').textContent=[meta.nativeName,meta.code].filter(Boolean).join(' · ');
    // Show Toki's idle mecha egg toggle only for characters carrying a dedicated mecha form.
    $('mecha-egg-row').hidden=!forms.some(f=>f.key==='mecha');
    if(meta.id===activeCharId)return;
    activeCharId=meta.id;
    const combat=forms.find(f=>f.slot==='combat');
    const special=forms.find(f=>f.slot==='special');
    const daily=forms.find(f=>f.slot==='daily');
    const strategySel=$('formStrategy');
    strategySel.replaceChildren();
    const opts=[
      ['smart','智能换装'],
      ...(combat?[['combat',combat.strategyLabel || combat.label]]:[]),
      ...(special?[['special',special.strategyLabel || special.label]]:[]),
      ...(daily?[['daily',daily.strategyLabel || daily.label]]:[]),
    ];
    for(const [val,label] of opts) {
      const opt=document.createElement('option');
      opt.value=val;opt.textContent=label;
      strategySel.append(opt);
    }
    const specialName=special?.label || combat?.label || '强化形态';
    const combatName=combat?.label || '战斗装';
    $('form-strategy-help').textContent=!combat?'此角色使用日常形态跟随任务':!special?
      `待机日常，工作切${combatName}`:`待机日常，工作切${combatName}，重任务切${specialName}`;
    const filterSel=$('form-filter');
    filterSel.replaceChildren();
    const allOpt=document.createElement('option');
    allOpt.value='all';allOpt.textContent='全部';
    filterSel.append(allOpt);
    for(const f of forms) {
      const opt=document.createElement('option');
      opt.value=f.key;opt.textContent=f.label;
      filterSel.append(opt);
    }
    if(form!=='all' && !forms.some(f=>f.key===form))form='all';
    filterSel.value=form;
  }
  const grid=$('character-grid');
  function updateDockEdges() {
    const remaining=grid.scrollWidth-grid.clientWidth-grid.scrollLeft;
    grid.classList.toggle('more-left',grid.scrollLeft>1);
    grid.classList.toggle('more-right',remaining>1);
  }
  function revealCurrentCard() {
    const current=grid.querySelector('.standee.active');
    if(current && grid.scrollWidth>grid.clientWidth)
      current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    updateDockEdges();
  }
  // The drawer can narrow the dock after the initial roster render.
  new ResizeObserver(revealCurrentCard).observe(grid);
  grid.addEventListener('scroll',updateDockEdges,{passive:true});
  function renderRoster(value) {
    const list=value.characters || [];
    const s=value.settings;
    const resolved=value.resolvedCharacters || {};
    const errs=value.characterErrors || [];
    const key=JSON.stringify({
      ids:list.map(c=>[c.id,c.avatarUrl,c.displayName,c.badge,c.theme?.accent]),
      active:resolved.primary || s.activeCharacter,
      secondary:resolved.secondary || s.secondaryCharacter,
      scheduled:resolved.scheduled,substituted:resolved.substituted,
      dutyMode:s.dutyMode,
      dutyPool:s.dutyPool,
      errs,
    });
    if(key===rosterKey)return;
    rosterKey=key;

    const tilts=[-2.1,1.6,-1.4,1.9,-1.7,1.4];
    grid.replaceChildren();
    list.forEach((c,idx)=>{
      const isPrimary=(resolved.primary || s.activeCharacter)===c.id;
      const isSecondary=s.dutyMode==='dual' && (resolved.secondary || s.secondaryCharacter)===c.id;
      const card=make('button','standee');
      card.type='button';
      card.dataset.character=c.id;
      card.classList.toggle('long-name',c.displayName.length>5);
      card.title=s.dutyMode==='rotate'?`今天请${c.displayName}值班，明天恢复轮换`:`${c.displayName} · ${c.code}`;
      card.setAttribute('role','option');
      card.setAttribute('aria-label',s.dutyMode==='rotate'?`今日值班 · ${c.displayName}`:`切换到 ${c.displayName}`);
      card.setAttribute('aria-selected',String(isPrimary));
      card.classList.toggle('active',isPrimary);
      card.style.setProperty('--tilt',`${tilts[idx%tilts.length]}deg`);
      if(c.theme?.accent)card.style.setProperty('--card-accent',c.theme.accent);

      const frame=make('span','standee-frame');
      if(c.avatarUrl || portraits.has(c.id)) {
        const img=document.createElement('img');
        img.src=c.avatarUrl || portraits.get(c.id);
        img.alt=c.displayName;
        frame.append(img);
      } else {
        frame.textContent=c.badge || c.id.slice(0,2).toUpperCase();
        frame.classList.add('monogram');
      }
      frame.append(make('span','standee-name',c.displayName));
      card.append(frame);

      if(isPrimary) {
        const star=make('span','standee-star');
        star.append(makeSvg(11.5,'0 0 16 16','M8 1.9l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.7l-3.8 2 .7-4.3-3.1-3 4.3-.6L8 1.9Z',true,1));
        card.append(star);
      }
      if(isSecondary) {
        card.append(make('span','standee-sub-badge','副'));
      }
      card.addEventListener('click',()=>{
        command({type:'settings',patch:{activeCharacter:c.id}});
      });
      grid.append(card);
    });
    revealCurrentCard();

    document.querySelectorAll('#duty-mode [data-duty]').forEach(btn=>{
      const checked=btn.dataset.duty===s.dutyMode;
      btn.setAttribute('aria-checked',String(checked));
      btn.classList.toggle('active',checked);
    });
    $('duty-pool-row').hidden=s.dutyMode!=='rotate';
    $('dual-config-row').hidden=s.dutyMode!=='dual';

    const poolWrap=$('duty-pool');
    poolWrap.replaceChildren();
    const ids=list.map(c=>c.id);
    const configured=s.dutyPool || [];
    const pool=configured.some(id=>ids.includes(id))?configured:ids;
    const display=id=>list.find(c=>c.id===id)?.displayName || '—';
    $('duty-today').textContent=resolved.substituted
      ?`${display(resolved.primary)}今日代班，明天恢复轮换`
      :`今日值班 · ${display(resolved.primary)}，点头像可临时换人`;
    $('duty-restore').hidden=!resolved.substituted;
    $('duty-restore').title=`恢复${display(resolved.scheduled)}值班`;
    $('duty-all').disabled=!configured.length;
    $('duty-all').textContent=configured.length?'全员轮换':'已选全员';
    for(const c of list) {
      const label=document.createElement('label');
      const input=document.createElement('input');
      input.type='checkbox';
      input.value=c.id;
      input.checked=pool.includes(c.id);
      input.addEventListener('change',()=>{
        const next=input.checked?[...new Set([...pool,c.id])]:pool.filter(id=>id!==c.id);
        if(!next.some(id=>ids.includes(id))){input.checked=true;notice('轮换池至少保留 1 位角色');return;}
        command({type:'settings',patch:{dutyPool:next}});
      });
      label.append(input,document.createTextNode(c.displayName));
      poolWrap.append(label);
    }

    const secSel=$('secondaryCharacter');
    secSel.replaceChildren();
    for(const c of list) {
      const opt=document.createElement('option');
      opt.value=c.id;opt.textContent=c.displayName;
      secSel.append(opt);
    }
    secSel.value=s.secondaryCharacter;

    $('char-errors').hidden=!errs.length;
    $('char-errors').textContent=errs.length?`跳过 ${errs.length} 个无效角色包：${errs[0]}`:'';
  }
  function applyCatalog(nextList) {
    if(!Array.isArray(nextList) || !nextList.length)return;
    const key=JSON.stringify(nextList.map(c=>c.id+':'+c.name));
    if(key===catalogKey)return;
    catalog=nextList;catalogKey=key;
    const total=catalog.filter(clip=>!clip.auxiliary).length;
    $('clip-count').textContent=`${total} 个动作`;
    renderClips();
  }
  function renderClips() {
    const favorites=snapshot?.settings.favorites || [];
    const clips=catalog.filter(clip=>(!clip.auxiliary || $('auxiliary').checked) &&
      (category==='全部' || clip.category===category) && (form==='all' || clip.form===form) &&
      (!favoritesOnly || favorites.includes(clip.id)) && `${clip.label} ${clip.name}`.toLowerCase().includes(search.toLowerCase()));
    $('clips').replaceChildren();
    for(const clip of clips) {
      const row=make('div','clip-row'),button=make('button','clip');
      button.type='button';button.dataset.id=clip.id;
      button.disabled=clip.auxiliary;button.title=clip.auxiliary?'辅助轨道需与主动作组合':clip.name;
      const info=make('span','info');
      info.append(make('span','title',clip.label),make('span','technical',clip.name));
      const playIcon=make('span','play-icon');
      if(clip.auxiliary)playIcon.textContent='轨';
      else playIcon.append(makeSvg(10,'0 0 12 12','M3.2 2.4L9.8 6 3.2 9.6Z',true,1.1));
      button.append(info,make('span','duration',`${clip.duration.toFixed(1)}s`),playIcon);
      button.addEventListener('click',()=>command({type:'play',id:clip.id,loop:$('loop').checked}));
      row.append(button);
      if(!clip.auxiliary) {
        const isFav=favorites.includes(clip.id);
        const favorite=make('button','favorite');
        favorite.type='button';
        favorite.setAttribute('aria-label',`收藏 ${clip.label}`);
        favorite.setAttribute('aria-pressed',String(isFav));
        favorite.append(makeSvg(12.5,'0 0 16 16','M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4-2.9-2.8 4-.6L8 2.2Z',isFav,1.45));
        favorite.addEventListener('click',()=>command({type:'favorite',id:clip.id}));
        row.append(favorite);
      }
      $('clips').append(row);
    }
    if(!clips.length)$('clips').append(make('p','empty',favoritesOnly?'暂无收藏动作':'没有匹配的动作'));
    updateSelection();
  }
  function updateSelection() {
    document.querySelectorAll('.clip').forEach(element=>{
      const selected=snapshot?.preview?.id===element.dataset.id;
      element.classList.toggle('selected',selected);
      element.setAttribute('aria-pressed',String(selected));
    });
  }
  let drawerInitialized=false,drawerMorphTimer=0,drawerMorphRaf=0;
  function isInstantMotion() {
    return document.body.dataset.reducedMotion==='true'
      || document.body.dataset.instantUi==='true'
      || (typeof window.matchMedia==='function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function stageRightInset() {
    if(document.body.classList.contains('drawer-collapsed'))return 0;
    const narrow=window.innerWidth<=960;
    const isOverview=document.body.dataset.panelTab==='overview';
    const drawerW=isOverview?(narrow?280:300):(narrow?348:382);
    return drawerW+18;
  }
  function syncStageLayout(instant=false) {
    const rightInset=stageRightInset();
    const root=document.documentElement;
    root.dataset.stageInsetR=String(rightInset);
    root.style.setProperty('--stage-inset-r',`${rightInset}px`);
    root.style.setProperty('--stage-shift-x',`${-(rightInset/2)}px`);
    window.dispatchEvent(new CustomEvent('schale-stage-layout',{detail:{rightInset,instant:instant || isInstantMotion()}}));
  }
  function clearDrawerMorph() {
    clearTimeout(drawerMorphTimer);drawerMorphTimer=0;
    cancelAnimationFrame(drawerMorphRaf);drawerMorphRaf=0;
    const drawer=$('control-drawer');
    drawer.classList.remove('morphing');
    drawer.style.top='';drawer.style.bottom='';drawer.style.height='';drawer.style.width='';
    drawer.style.transition='';
  }
  function switchTab(tab,instant=false) {
    const target=TABS.includes(tab)?tab:'overview';
    const drawer=$('control-drawer');
    const wasCollapsed=document.body.classList.contains('drawer-collapsed');
    const canMorph=!instant && drawerInitialized && !wasCollapsed && !isInstantMotion() && document.body.dataset.panelTab!==target;
    const from=canMorph?drawer.getBoundingClientRect():null;
    clearDrawerMorph();
    document.body.dataset.panelTab=target;
    if(wasCollapsed)setDrawerCollapsed(false,instant);
    for(const name of TABS) {
      const selected=name===target;
      $(`tab-${name}`).setAttribute('aria-selected',String(selected));
      $(`tab-${name}`).tabIndex=selected?0:-1;
      $(`${name}-pane`).hidden=!selected;
    }
    syncStageLayout(instant);
    if(from) {
      const to=drawer.getBoundingClientRect();
      if(Math.abs(from.width-to.width)>1 || Math.abs(from.height-to.height)>1 || Math.abs(from.top-to.top)>1) {
        drawer.style.transition='none';
        drawer.style.top=`${from.top}px`;
        drawer.style.bottom='auto';
        drawer.style.height=`${from.height}px`;
        drawer.style.width=`${from.width}px`;
        void drawer.offsetHeight;
        drawer.style.transition='';
        drawer.classList.add('morphing');
        drawerMorphRaf=requestAnimationFrame(()=>{
          drawerMorphRaf=0;
          drawer.style.top=`${to.top}px`;
          drawer.style.height=`${to.height}px`;
          drawer.style.width=`${to.width}px`;
        });
        drawerMorphTimer=setTimeout(clearDrawerMorph,330);
      }
    }
    window.dispatchEvent(new Event('furniture-tab'));
    if(snapshot)renderCta(snapshot);
  }
  function setDrawerCollapsed(collapsed,instant=false) {
    clearDrawerMorph();
    if(collapsed && $('control-drawer').contains(document.activeElement))$('toggle-drawer').focus();
    $('control-drawer').inert=collapsed;
    document.body.classList.toggle('drawer-collapsed',collapsed);
    $('toggle-drawer').setAttribute('aria-expanded',String(!collapsed));
    $('toggle-drawer').title=collapsed?'展开右侧面板':'收起右侧面板（纯舞台鉴赏）';
    syncStageLayout(instant);
  }
  function renderCta(value) {
    const btn=$('primary-cta');
    const pref=F.choice(value.character,value.settings);
    if(document.body.dataset.panelTab==='furniture' && pref.prop && !value.preview && !value.manual && !value.demo &&
      pref.scope!=='desktop' && !F.interactionBlock(value.character,value.settings,pref,value.state)) {
      btn.dataset.mode='furniture';
      btn.textContent='在舞台互动一次';
    } else if(document.body.dataset.panelTab==='furniture' && (value.preview || value.manual || value.demo)) {
      btn.dataset.mode='follow';btn.textContent='恢复跟随 Agent';
    } else if(value.preview) {
      btn.dataset.mode='send-clip';
      btn.textContent='发送到桌宠播放';
    } else if(!value.petVisible) {
      btn.dataset.mode='summon';
      btn.textContent='召唤到桌面';
    } else if(value.manual || value.demo) {
      btn.dataset.mode='follow';
      btn.textContent='恢复跟随 Agent';
    } else {
      btn.dataset.mode='open-agent';
      btn.textContent='打开 Agent';
    }
  }
  for(const value of ['全部','日常','互动','胜利','移动','战斗','特殊']) {
    const button=make('button','',value);
    button.type='button';
    button.classList.toggle('active',value===category);
    button.addEventListener('click',()=>{
      category=value;
      document.querySelectorAll('#filters button').forEach(item=>item.classList.toggle('active',item===button));
      renderClips();
    });
    $('filters').append(button);
  }
  function renderTelemetry(value) {
    const info=snapshot?.preview?previewInfo:(previewInfo && previewInfo.characterId===activeCharId?previewInfo:value);
    if(!info)return;
    const clip=catalog.find(c=>c.name===info.animation);
    $('current-animation').textContent=clip?.label || '安静待机';
    $('fps').textContent=`${Math.round(info.fps || 0)} FPS`;
  }
  let furnitureKey='';
  function setFurniture(patch) {
    const id=snapshot.character.meta.id;
    const current=snapshot.settings.furniture?.[id] || {};
    return command({type:'settings',patch:{furniture:{[id]:{...current,...patch}}}});
  }
  function renderFurniture(value) {
    const pack=value.character, pref=F.choice(pack,value.settings), props=F.props(pack);
    $('furniture-title').textContent=(pack?.meta?.displayName||'角色')+' · 家具';
    $('furniture-empty').hidden=!!props.length;
    $('furniture-options').hidden=!props.length;
    const key=JSON.stringify([pack?.meta?.id,props]);
    if(key!==furnitureKey) {
      furnitureKey=key;
      $('furniture-list').replaceChildren(...props.map(p=>{
        const button=make('button','prop-choice');
        button.type='button';button.dataset.id=p.id;button.dataset.kind=p.builtin || 'custom';
        const icon=make('span','prop-icon'), text=make('span');
        const path=p.builtin==='tea-cart'?'M2 4h2l2 13h13M5 9h15l-1 5H6M9 6h7l-1 3H10zM10 20a1 1 0 1 0 0 .01M18 20a1 1 0 1 0 0 .01':
          p.builtin==='piano'?'M3 13V9l16-6-2 10H3v5h18v-5h-4M5 18v3m14-3v3M7 13v3m3-3v3m4-3v3m3-3v3':
          'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10';
        icon.append(makeSvg(28,'0 0 24 24',path));
        const description=p.builtin==='piano'?(p.characterClip==='Public01'?'翻阅乐谱 · 琴键与音符':'琴键与音符'):
          p.builtin==='tea-cart'?'倒一杯茶 · 热气升起':'角色包自带家具';
        text.append(make('strong','',p.label),make('small','',description));button.append(icon,text);
        button.addEventListener('click',()=>setFurniture({id:p.id}));
        return button;
      }));
    }
    if(!pref.prop)return;
    for(const el of $('furniture-list').children)el.setAttribute('aria-pressed',String(el.dataset.id===pref.id));
    for(const el of $('furniture-display').children) {
      const selected=el.dataset.display===pref.display;
      el.classList.toggle('active',selected);el.setAttribute('aria-pressed',String(selected));
    }
    $('furniture-side').value=pref.side;
    $('furniture-scope').value=pref.scope;
    const s=value.settings, focus=pref.prop.mode==='focus';
    $('furniture-hint').textContent=pref.display==='off'?'已收起这位角色的家具，其他角色保持原样。':
      focus?'工作时显示。等待确认和报错时自动收起。':
      pref.display==='pinned'?'待机时常驻，接到任务、漫步或提起时收起。':
      '空闲时偶尔出现 16 秒。打开家具页时可在舞台预览。';
    const disabled=value.preview || value.manual || value.demo?'先恢复跟随，再体验家具。':
      F.interactionBlock(pack,s,pref,value.state);
    $('furniture-feedback').textContent=disabled || (!s.autonomous && pref.display==='auto'?'自主小动作已关闭，可手动触发。':'点击家具也能互动。设置按角色保存。');
    $('furniture-desktop').disabled=!!disabled || !value.petVisible || pref.scope==='stage';
    $('furniture-desktop').textContent=!value.petVisible?'桌宠已隐藏':pref.scope==='stage'?'仅在舞台显示':'在桌面互动一次';
  }
  function onStatus(value) {
    if(snapshot && snapshot.registryVersion!==value.registryVersion) {
      portraits.clear();rosterKey='';activeCharId='';
    }
    snapshot=value;
    renderFurniture(value);
    applyStageTheme(value.character,value.settings.theme,value.theme);
    renderCharacterMeta(value.character);
    if(value.characters)renderRoster(value);
    if(value.catalog?.length)applyCatalog(value.catalog);
    const nextFavorites=JSON.stringify(value.settings.favorites);
    if(nextFavorites!==favoriteKey){favoriteKey=nextFavorites;renderClips();}

    $('mode-label').textContent=value.demo?'试演中':value.manual?'临时播放':value.preview?'仅预览':'跟随中';
    $('state-label').textContent=value.preview?'预览':value.manual?'临时播放':names[value.state];
    $('state-dot').className=`state-dot ${value.state}`;
    $('overview-title').textContent=value.settings.paused?'稍作休息':({idle:'随时待命',working:'正在陪你工作',waiting:'有件事等你确认',completed:'这一轮，完成了',error:'有件事需要看看'}[value.state] || '随时待命');
    $('companion-note').textContent=value.character?.meta?.companionNote || '我会在这里陪着老师';
    $('bond-summary').textContent=value.life?`相伴 第 ${value.life.daysMet} 天 · ${value.life.label}`:'正在陪伴';
    $('duty-summary').textContent={single:'单人值班',rotate:value.resolvedCharacters?.substituted?'每日轮换 · 今日代班':'每日轮换',dual:'双席并行'}[value.settings.dutyMode] || '单人值班';
    const counts={working:0,waiting:0,completed:0,error:0};
    for(const s of value.sessions)if(s.state in counts)counts[s.state]++;
    $('task-summary').textContent=Object.entries(counts).filter(([,n])=>n).map(([k,n])=>`${n} ${names[k]}`).join(' · ') || '暂时没有待处理的任务';
    $('agent-summary').replaceChildren(...[['Codex',value.hooks.installed],['Antigravity',value.antigravity.installed]].map(([name,connected])=>make('span',connected?'connected':'',`${name} · ${connected?'已连接':'未连接'}`)));
    renderTelemetry(value.runtime);

    $('show-pet-toggle').checked=!!value.petVisible;
    $('pause').textContent=value.preview?(value.preview.paused?'继续预览':'暂停预览'):(value.settings.paused?'继续桌宠':'暂停桌宠');
    $('auto').textContent=value.preview || value.manual || value.demo?'恢复跟随':'跟随 Agent';
    $('preview-notice').textContent=value.manual?'桌宠临时播放中':(value.preview?'点底部按钮同步':'仅舞台预览');
    $('app-version').textContent=`v${value.version}`;
    renderCta(value);

    $('connection-dot').classList.toggle('online',!!value.lastEvent && !value.bridgeError);
    $('connection').textContent=value.bridgeError?'桥接异常':value.lastEvent?.demo?'测试中':value.lastEvent?'已同步':'待命';
    $('codex-dot').classList.toggle('connected',!!value.hooks.installed);
    $('agy-dot').classList.toggle('connected',!!value.antigravity.installed);
    $('codex-status').textContent=value.hooks.installed?'已配置 · 直达对话':'未连接';
    $('codex-status').classList.toggle('connected',!!value.hooks.installed);
    $('agy-status').textContent=value.antigravity.installed?'已配置 · 唤起应用':'未连接';
    $('agy-status').classList.toggle('connected',!!value.antigravity.installed);
    $('install-hooks').textContent=value.hooks.installed?'重连':'连接';
    $('install-agy').textContent=value.antigravity.installed?'重连':'连接';
    $('remove-hooks').hidden=!value.hooks.installed;
    $('remove-agy').hidden=!value.antigravity.installed;
    $('hook-description').hidden=!value.hooks.installed;
    $('hook-description').textContent=value.hooks.installed?'首次使用需在 Codex Hooks 设置中信任，桌宠不改写信任记录':'';
    $('last-event').textContent=value.lastEvent?`${value.lastEvent.agent} · ${new Date(value.lastEvent.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`:'暂无事件';
    $('curl-example').textContent=`curl --unix-socket "${value.socketPath}" \\\n  -H 'Content-Type: application/json' \\\n  -d '{"state":"working","sessionId":"my-task"}' \\\n  http://localhost/event/my-agent`;

    for(const key of toggles)$(key).checked=!!value.settings[key];
    if(document.activeElement!==$('formStrategy')) {
      const normalized=normalizeSlot(value.settings.formStrategy);
      if([...$('formStrategy').options].some(o=>o.value===normalized))$('formStrategy').value=normalized;
    }
    for(const key of selects)if(document.activeElement!==$(key))$(key).value=value.settings[key];
    if(document.activeElement!==$('scale'))$('scale').value=Math.round(value.settings.scale*100);
    if(document.activeElement!==$('yaw'))$('yaw').value=value.settings.yaw;
    $('scale-value').textContent=`${Math.round(value.settings.scale*100)}%`;
    $('yaw-value').textContent=`${value.settings.yaw}°`;
    $('fps-setting').value=value.settings.fps;
    $('privacy-note').hidden=!value.settings.strictPrivacy;
    $('power-status').textContent=value.onBattery?(value.settings.batterySaver?'电池 · 15 FPS':'电池'):'已接电';
    $('shortcut-status').textContent=`${value.shortcut.label} 显隐${value.shortcut.registered?'':'（未注册）'}`;

    $('session-list').replaceChildren();
    for(const session of value.sessions.slice(0,3)) {
      const row=make('div','session-row');
      row.append(make('span','',`${session.agent} · ${session.title}`),make('span','',session.stale?'已过期':names[session.state]));
      const clear=make('button','link-btn','清除');
      clear.type='button';
      clear.setAttribute('aria-label',`清除 ${session.agent} ${session.sessionId.slice(0,8)}`);
      clear.addEventListener('click',()=>command({type:'clear-session',agent:session.agent,sessionId:session.sessionId}));
      row.append(clear);
      $('session-list').append(row);
    }
    updateSelection();
  }

  for(const name of TABS)$(`tab-${name}`).addEventListener('click',()=>switchTab(name));
  document.querySelector('.tabs').addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const idx=TABS.findIndex(name=>!$(`${name}-pane`).hidden);
    const next=TABS[(idx+(event.key==='ArrowRight'?1:TABS.length-1))%TABS.length];
    switchTab(next);$(`tab-${next}`).focus();
  });
  function instantKeyboard(event) {
    if(event.detail===0 || event.type==='keydown') {
      document.body.dataset.instantUi='true';
      requestAnimationFrame(()=>requestAnimationFrame(()=>delete document.body.dataset.instantUi));
    }
  }
  $('toggle-drawer').addEventListener('click',event=>{instantKeyboard(event);setDrawerCollapsed(!document.body.classList.contains('drawer-collapsed'));});
  // Leave horizontal trackpad gestures, Shift+wheel and pinch zoom to Chromium.
  grid.addEventListener('wheel',event=>{
    if(event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || grid.scrollWidth<=grid.clientWidth)return;
    const unit=event.deltaMode===WheelEvent.DOM_DELTA_PAGE?grid.clientWidth:
      event.deltaMode===WheelEvent.DOM_DELTA_LINE?20:1;
    grid.scrollLeft+=event.deltaY*unit;
    event.preventDefault();
  },{passive:false});
  $('manage-duty').addEventListener('click',()=>{switchTab('settings');$('settings-pane').scrollTop=0;$('tab-settings').focus();});
  document.addEventListener('keydown',event=>{
    instantKeyboard(event);
    if(event.key==='Escape' && !document.body.classList.contains('drawer-collapsed')){event.preventDefault();setDrawerCollapsed(true);}
  });
  for(const key of toggles)$(key).addEventListener('change',()=>command({type:'settings',patch:{[key]:$(key).checked}}));
  for(const key of [...selects,'formStrategy','secondaryCharacter'])$(key).addEventListener('change',()=>command({type:'settings',patch:{[key]:$(key).value}}));
  document.querySelectorAll('#duty-mode [data-duty]').forEach(btn=>btn.addEventListener('click',()=>command({type:'settings',patch:{dutyMode:btn.dataset.duty}})));
  $('duty-restore').addEventListener('click',()=>command({type:'settings',patch:{dutyOverride:null}}));
  $('duty-all').addEventListener('click',()=>command({type:'settings',patch:{dutyPool:[]}}));
  $('open-chars-dir').addEventListener('click',()=>command({type:'open-characters-dir'}));
  function showImport(result) {
    if(!result)return;
    const messages=result.added.length?['已导入 '+result.added.join('、')]:[];
    notice([...messages,...result.errors].join(' · '),!!result.errors.length);
  }
  $('import-students').addEventListener('click',async()=>{
    $('import-students').disabled=true;
    const result=await command({type:'import-students'});
    $('import-students').disabled=false;
    showImport(result);
  });
  for(const el of $('furniture-display').children)el.addEventListener('click',()=>setFurniture({display:el.dataset.display}));
  for(const key of ['side','scope'])$('furniture-'+key).addEventListener('change',e=>setFurniture({[key]:e.target.value}));
  $('furniture-desktop').addEventListener('click',()=>command({type:'furniture'}));
  window.addEventListener('furniture-error',e=>notice(e.detail,true));
  $('reload-chars').addEventListener('click',async()=>{
    const res=await command({type:'reload-characters'});
    if(res)notice(`已载入 ${res.characters?.length || 0} 位角色`);
  });
  $('show-pet-toggle').addEventListener('change',()=>command({type:$('show-pet-toggle').checked?'show':'hide'}));
  $('primary-cta').addEventListener('click',async()=>{
    const mode=$('primary-cta').dataset.mode;
    if(mode==='furniture') {
      window.dispatchEvent(new Event('furniture-interact'));
    } else if(mode==='send-clip' && snapshot?.preview) {
      await command({type:snapshot.preview.combo?'combo-pet':'play-pet',id:snapshot.preview.id,loop:snapshot.preview.loop,form:snapshot.preview.form});
      notice('已发送到桌宠播放');
    } else if(mode==='summon') {
      await command({type:'show'});
    } else if(mode==='follow') {
      await command({type:'auto'});
    } else {
      const res=await command({type:'open-primary-agent'});
      if(res && !res.opened)notice('尚未连接 Agent，先点上方连接');
    }
  });
  $('scale').addEventListener('input',()=>command({type:'settings',patch:{scale:Number($('scale').value)/100}}));
  $('yaw').addEventListener('input',()=>command({type:'settings',patch:{yaw:Number($('yaw').value),facing:'manual'}}));
  $('fps-setting').addEventListener('change',()=>command({type:'settings',patch:{fps:Number($('fps-setting').value)}}));
  $('reset-position').addEventListener('click',()=>command({type:'reset-position'}));
  $('reset-yaw').addEventListener('click',()=>command({type:'settings',patch:{yaw:0,facing:'manual'}}));
  $('react').addEventListener('click',()=>command({type:'react'}));
  $('auto').addEventListener('click',()=>command({type:'auto'}));
  $('pause').addEventListener('click',()=>command(snapshot.preview?{type:'preview-pause',paused:!snapshot.preview.paused}:{type:'settings',patch:{paused:!snapshot.settings.paused}}));
  for(const [id,type] of [['install-hooks','install-hooks'],['remove-hooks','remove-hooks'],['install-agy','install-antigravity'],['remove-agy','remove-antigravity']]) {
    $(id).addEventListener('click',async()=>{
      const result=await command({type});
      if(result)notice(type.startsWith('remove')?'已移除':'已配置');
    });
  }
  document.querySelectorAll('[data-test]').forEach(button=>button.addEventListener('click',()=>command({type:'test-agent',agent:button.dataset.test})));
  document.querySelectorAll('[data-state]').forEach(button=>button.addEventListener('click',()=>command({type:'demo',state:button.dataset.state})));
  $('search').addEventListener('input',()=>{search=$('search').value;renderClips();});
  $('form-filter').addEventListener('change',()=>{form=$('form-filter').value;renderClips();});
  $('auxiliary').addEventListener('change',renderClips);
  $('favorites-only').addEventListener('click',()=>{
    favoritesOnly=!favoritesOnly;
    $('favorites-only').setAttribute('aria-pressed',String(favoritesOnly));
    renderClips();
  });
  $('combo').addEventListener('click',()=>{
    const forms=snapshot?.character?.forms || [];
    const combatKey=forms.find(f=>f.slot==='combat')?.key || forms[0]?.key || 'maid';
    command({type:'combo',form:form!=='all'?form:combatKey});
  });
  $('loop').addEventListener('change',()=>{
    if(snapshot?.preview)command({type:'play',id:snapshot.preview.id,loop:$('loop').checked});
  });

  window.toki.onStatus(onStatus);
  window.toki.onTelemetry(renderTelemetry);
  window.toki.onAction(value=>{
    if(value.type==='student-import')showImport(value.result);
    if(value.type==='tab') {
      setDrawerCollapsed(false);
      switchTab(value.tab);
    }
    if(value.type==='drawer')setDrawerCollapsed(!!value.collapsed);
  });
  window.addEventListener('toki-render-info',event=>{previewInfo=event.detail;renderTelemetry(snapshot?.runtime);});
  window.addEventListener('toki-ready',event=>{
    if(event.detail?.catalog)applyCatalog(event.detail.catalog);
    const {character,portrait}=event.detail;
    if(portrait && !portraits.has(character.meta.id)) {
      portraits.set(character.meta.id,portrait);rosterKey='';
      if(snapshot?.characters)renderRoster(snapshot);
    }
  });
  window.addEventListener('resize',()=>{clearDrawerMorph();syncStageLayout(true);});
  switchTab(new URLSearchParams(location.search).get('tab') || 'overview',true);
  drawerInitialized=true;
  window.toki.get().then(onStatus);
})();
