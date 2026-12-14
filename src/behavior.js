'use strict';
(function (root, factory) {
  const api=factory();
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.TokiBehavior=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const forms={daily:'日常',maid:'女仆',mecha:'机甲'};
  const pick=(items,random=Math.random)=>items[Math.min(items.length-1,Math.floor(random()*items.length))];
  function form(name,model) {
    if(model==='cafe' || name.startsWith('Cafe_'))return 'daily';
    if(/Victory_.*_Random|Normal_Callsign_Random|02(?:_|$)|Exs0[12]/.test(name))return 'mecha';
    return 'maid';
  }
  function label(name,model) {
    const special={Cafe_Idle:'待机',Cafe_Reaction:'触摸反应',Cafe_Walk:'行走',
      Formation_Idle:'编队待机',Formation_Pickup:'被提起',Exs01:'EX · 变身',Exs02:'EX · 展开',
      Normal_Callsign:'呼号',Normal_Callsign_Random:'呼号',Public01:'展示',Public02:'展示',FormRelease:'解除形态',
      'Take 001':'导出辅助轨道'};
    let text=special[name];
    if(!text)text=name.replace(/_Random$/,' · 变化').replace(/_Rootmotion$/,' · 根位移').replace(/_Machine$/,' · 机甲辅助')
      .replace(/^Normal_Idle/,'战斗待机').replace(/^Normal_Attack_/,'攻击 · ').replace(/^Normal_Reload/,'装填')
      .replace(/^Victory_/,'胜利 · ').replace(/^Move_/,'移动 · ').replace(/^Vital_Death/,'倒下')
      .replace(/^Vital_Dying_?/,'濒危 · ').replace(/^Vital_Panic/,'慌乱').replace(/^Vital_Retreat/,'撤退')
      .replace(/_?Normal/,'').replace(/Start/gi,'开始').replace(/End/gi,'结束').replace(/Ing/gi,'持续')
      .replace(/Delay/gi,'间隔').replace(/0[12]/g,'').replaceAll('_',' ').replace(/\s+/g,' ').trim();
    return `${forms[form(name,model)]} · ${text}`;
  }
  function order(clip) {
    const n=clip.name;
    const families=['Cafe_Idle','Cafe_Reaction','Cafe_Walk','Formation','Normal_Idle','Normal_Callsign',
      'Public','Exs','Normal_Attack','Normal_Reload','Move','Victory','Vital_Panic','Vital_Retreat','Vital_Dying','Vital_Death','FormRelease'];
    let family=families.findIndex(f=>n.startsWith(f));if(family<0)family=99;
    const phase=/Start/i.test(n)?0:/Ing/i.test(n)?1:/Delay/i.test(n)?2:/End/i.test(n)?3:0;
    return (clip.auxiliary?100000:0)+family*100+(['daily','maid','mecha'].indexOf(form(n,clip.model)))*10+phase;
  }
  const idle={daily:'Cafe_Idle',maid:'Formation_Idle',mecha:'Normal_Idle02'};
  function plan(state,settings,random=Math.random) {
    let f=settings.residentForm || 'daily';
    if(settings.mechaEasterEggs && ['completed','waiting'].includes(state) && random()<.15)f='mecha';
    if(state==='idle')return [idle[f]];
    if(state==='working')return [f==='daily'?'Cafe_Idle':f==='maid'?'Normal_Idle01':'Normal_Idle02'];
    if(f==='daily')return ['Cafe_Reaction','Cafe_Idle'];
    if(state==='waiting')return [f==='mecha'?'Normal_Callsign_Random':'Normal_Callsign',idle[f]];
    if(state==='completed')return f==='mecha'?['Victory_Start_Random','Victory_End_Random']:['Victory_Start','Victory_End'];
    return [f==='mecha'?'Vital_Panic02':'Vital_Panic01'];
  }
  function ambient(settings,random=Math.random) {
    let f=settings.residentForm || 'daily';
    if(settings.mechaEasterEggs && random()<.12)f='mecha';
    const pool={daily:['Cafe_Reaction'],maid:['Public01','Normal_Reload01','Normal_Callsign'],
      mecha:['Public02','Normal_Reload02','Normal_Callsign_Random']}[f];
    if(settings.randomVariants)pool.push(...(f==='mecha'?['Normal_Reload02_Random','Victory_Start_Random']:f==='maid'?['Public01','Victory_Start']:['Cafe_Reaction']));
    return pick(pool,random);
  }
  const lines={
    working:['收到，开始处理','在跑了，稍等','交给我盯着','正在推进'],
    waiting:['老师，这里要你确认','等你的下一步指令'],
    error:['有一项报错，老师看一下','遇到点状况，请过目'],
    completed:['做完了，辛苦','全部搞定，随时继续'],
    touch:['……这也算奖励吗','我在','可以再摸一下','记下了']
  };
  function summary(sessions=[]) {
    const counts={working:0,waiting:0,error:0};
    for(const s of sessions)if(!s.stale && s.state in counts)counts[s.state]++;
    return [['working','进行中'],['waiting','待确认'],['error','需留意']]
      .filter(([s])=>counts[s]).map(([s,label])=>`${counts[s]} ${label}`).join(' · ');
  }
  return {form,label,order,plan,ambient,summary,line:(kind,random)=>pick(lines[kind] || lines.working,random)};
});
