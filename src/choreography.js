'use strict';
(function(root,factory) {
  if(typeof module==='object' && module.exports)module.exports=factory(require('./rhythm.js'));
  else root.TokiChoreography=factory(root.TokiRhythm);
})(typeof globalThis!=='undefined'?globalThis:this,(Rhythm)=>{
  const DEFAULT_LINES={
    piano:['谱翻到这里了，要一起听吗','今天先练这一小段吧','下一页的节奏刚刚好','这一段，慢一点更好听','老师喜欢哪一小节','再听一遍前奏吧'],
    tea:['茶泡好了，先歇一会儿吧','这一杯留给老师','趁热喝，点心也准备好了','今天想加几块糖','这次换了一种茶叶','蛋糕给你留了一块'],
    touch:['……头顶不是开关，不过老师的话可以','摸头，记一次','这种程度的夸奖……还不算讨厌','头发压扁了，老师要负责','补给收到，继续维持即可','如果是奖励，我收下了'],
    cheek:['还在执勤，老师','虽然没表情，但我正在抗议','脸颊没装传感器','……手很暖和，不过请放开','不要捏，会影响威严','想夸我的话，摸头比较顺手'],
    halo:['别戳光环，有点痒','亮度正常，不用手调','……那个不是提示灯','再碰一下我就记账了','老师好像很在意这个','收到，虽然不太明白意思'],
    weapon:['出力正常，交给我吧','弹匣满着，随时能上','保养过了，放心','这里别乱按，会走火','装备没问题，老师看屏幕就好','今天也在最佳状态'],
    rapid:['……点太快了，老师','我听见了，不用连按五次','指令塞满了，停一下','这也算突击测试吗','连续骚扰，申请摸头补偿','手酸不酸，老师'],
    working:['收到，开始处理','在跑了，老师歇会儿','交给我盯着','这点小事，很快','正在推进，有事叫你','按步骤来，不会乱'],
    transform:['有点棘手……阿比·埃舒，着装','看来不能划水了，换装','火力全开，交给阿比·埃舒','着装完毕，继续','比预想久一点，认真上了','提升护卫规格，老师退后'],
    compact:['记录太长，整理一下','正在归档上下文','压一压笔记，重点会留着','清空桌面，继续下一轮','日志有点满，稍等','简报整理中'],
    waiting:['老师，这里要你拍板','卡在确认这一步了','先停着，等老师点头','需要授权，看一眼吧','接下来听你的','不敢擅自决定，交给老师'],
    completed:['Peace, peace，做完了','全部搞定——可以夸我了吗，老师','无伤收工','弄好了，完美女仆的常规操作','结束，老师验收吧','没有遗漏，下一件是什么'],
    error:['出点状况，老师来看看','有一步报错了，我先看着','好像卡住了，需要你介入','红灯亮了，别放着不管','遇到麻烦，但还能救','异常在这里，请过目'],
    night:['很晚了，差不多收工吧','熬夜的话，明天状态会掉','跑完这一轮就去睡','咖啡顶不住太久的','守夜归我，睡觉归老师','明天继续也来得及'],
    comeback:['折腾了好一会儿，总算过了','报错全清，这次可以好好夸我了','有点波折，好在结局还是完美','险胜也是无伤——我是说心态上','卡住的地方解决了，老师歇口气吧','费了点劲，没丢完美女仆的脸'],
    rub:['……摸太久了，老师','嗯……头发要起静电了','再蹭下去，待机效率会下降的','……其实，还不赖','只允许再揉三秒钟','老师今天好像特别闲呢'],
    morning:['早安，老师，今天也准时就位','早上好，桌面已经确认完毕','早安，先喝口水再开工吧','新的一天，待命状态良好','早上好，老师，今天的日程准备好了吗','Peace, peace，早安'],
    welcomeBack:['欢迎回来，老师','老师回来了，随时可以继续','刚刚稍微歇了一会儿，状态良好','你回来了，桌面一直替你看着','欢迎归队，下一件任务是什么','回来了吗，我这边一切正常'],
    nap:['……稍微闭眼待机一会儿','电源进入节能模式……','老师离开挺久了，先省点电','……还没睡着，只是在待机','安静的时候，有点困呢','微休眠中，有事叫我就好'],
    activity:['例行整理一下仪容','执勤姿势确认，没问题','稍微伸展一下，保持待命','确认一下状态，准备万全','今天也很安静呢','顺手检查一下装备'],
    rare:['阿比·埃舒例行自检，一分钟就好','偶尔活动一下武装，免得生锈','Peace, peace，特别演练完毕','刚才那一下，老师看见了吗','隐藏模式检查通过，继续待机','难得有空，展示一下完美状态'],
    battery:['切换成电池供电了，我会省着点用','没接电源呢，先帮你降到省电节奏','电池模式下也能稳稳陪着老师','电量记得留意一下，老师','进入轻负载待机，放心吧','离电中，先把动作放轻一点'],
    banterSend:['那边待机还顺利吗','老师好像在思考，我们小声点','今天的桌面气氛挺安静的','执勤进度确认，我这边正常','待会儿有任务的话，一起上吧','顺便打个招呼，状态如何'],
    banterReply:['收到，我这边也一切正常','嗯，保持安静陪着老师就好','明白，随时可以配合','这边状态良好，不用担心','好，有动静我马上响应','收到回应，继续各就各位'],
    bondWarm:['有老师在旁边，待机也很安心','最近越来越默契了呢，老师','……其实我很喜欢现在这样陪着你','老师一靠近，心情就会稳定下来','不管是忙是闲，我都会留在这里','今天也请多关照，老师'],
    shy:['……连续摸这么多下，有点犯规了','老师，再这样下去我要保持不住冷静了','唔……这种偏爱，我会当真的','好啦，知道老师最信任我了','……脸有点热，先暂停一下','被这么照顾的话，我也会忍不住笑的'],
  };

  function normalizeSlot(strategy) {
    if(strategy==='maid')return 'combat';
    if(strategy==='mecha')return 'special';
    return strategy || 'smart';
  }
  function blendDuration(fromName,toName,intent='') {
    const from=fromName || '',to=toName || '';
    if(intent==='reactive' || /Panic|Pickup/.test(to))return 110;
    if(intent==='idle' || /Idle/.test(to)) {
      return /Move_End|Victory_End|FormRelease|Cafe_Reaction|Public/.test(from)?320:280;
    }
    if(/Attack|Reload|Move_|Callsign/.test(to))return 145;
    if(/Victory|Public|Exs|FormRelease/.test(to))return 200;
    return 185;
  }
  function exitLead(fromName,durationSec) {
    if(!Number.isFinite(durationSec) || durationSec<0.42)return 0;
    const name=fromName || '';
    if(/Start|Exs|Attack/.test(name))return Math.min(0.16,durationSec*0.24);
    return Math.min(0.20,durationSec*0.22);
  }

  function forCharacter(pack) {
    const last=new Map();
    const rhythm=Rhythm.profileFor(pack);
    const forms=pack?.forms || [];
    const formMap=new Map(forms.map(f=>[f.key,f]));
    const bySlot=slot=>forms.find(f=>f.slot===slot);
    const dailyKey=bySlot('daily')?.key || forms[0]?.key || 'daily';
    const combatKey=bySlot('combat')?.key || dailyKey;
    const specialKey=forms.find(f=>f.heavyTarget)?.key || bySlot('special')?.key || combatKey;
    const motions=pack?.motions || {};
    const slotMotion=formKey=>motions[formKey] || motions[combatKey] || motions[dailyKey] || {};
    const lines=pack?.dialogue || DEFAULT_LINES;
    const gazeBlockedRe=new RegExp(pack?.formRules?.gazeBlockedPattern || 'Exs|Victory_Start|Death|FormRelease|Cafe_Walk|Move_');
    const auxRe=new RegExp(pack?.formRules?.auxiliaryPattern || 'Rootmotion|_Machine$|Take 001');
    const matchers=(pack?.formRules?.matchers || []).map(m=>({re:new RegExp(m.pattern),form:m.form}));
    const byModel=pack?.formRules?.byModel || {};
    const defaultForm=pack?.formRules?.defaultForm || combatKey;
    const customLabels=pack?.formRules?.labels || {};

    function line(kind,rng=Math.random,opts={}) {
      let chosenKind=kind;
      const tier=Number(opts?.bondTier) || 1;
      const warmPool=Array.isArray(lines.bondWarm) && lines.bondWarm.length?lines.bondWarm:DEFAULT_LINES.bondWarm;
      if(tier>=2 && ['touch','rub','welcomeBack','morning'].includes(kind) && warmPool.length) {
        const chance=tier>=3?0.40:0.22;
        if(rng()<chance)chosenKind='bondWarm';
      }
      const pool=(Array.isArray(lines[chosenKind]) && lines[chosenKind].length)
        ? lines[chosenKind]
        : (DEFAULT_LINES[chosenKind] || lines.working || DEFAULT_LINES.working);
      let index=Math.floor(rng()*pool.length)%pool.length;
      if(pool.length>1 && index===last.get(chosenKind))index=(index+1)%pool.length;
      last.set(chosenKind,index);
      return pool[index];
    }
    function resolveFormKey(strategy) {
      if(formMap.has(strategy))return strategy;
      const slot=normalizeSlot(strategy);
      if(slot==='daily')return dailyKey;
      if(slot==='combat')return combatKey;
      if(slot==='special')return specialKey;
      return dailyKey;
    }
    function form(settings,session,state) {
      const raw=settings?.formStrategy || settings?.residentForm || 'smart';
      const slot=normalizeSlot(raw);
      if(slot!=='smart')return resolveFormKey(raw);
      if(state==='idle')return dailyKey;
      return session?.heavy?specialKey:combatKey;
    }
    function isDaily(formKey) {return formMap.get(formKey)?.slot==='daily' || formKey===dailyKey;}
    function isLargeForm(formKey) {return !!formMap.get(formKey)?.large;}
    function formSpec(formKey) {return formMap.get(formKey) || forms[0] || null;}
    function clipForm(name,modelKey) {
      if(byModel[modelKey])return byModel[modelKey];
      for(const m of matchers)if(m.re.test(name))return m.form;
      return defaultForm;
    }
    function isAuxiliary(name) {return auxRe.test(name);}
    function clipLabel(name,modelKey) {
      const f=clipForm(name,modelKey);
      const prefix=formMap.get(f)?.label || f;
      let text=customLabels[name];
      if(!text)text=name.replace(/_Random$/,' · 变化').replace(/_Rootmotion$/,' · 根位移').replace(/_Machine$/,' · 机甲辅助')
        .replace(/^Normal_Idle/,'战斗待机').replace(/^Normal_Attack_/,'攻击 · ').replace(/^Normal_Reload/,'装填')
        .replace(/^Victory_/,'胜利 · ').replace(/^Move_/,'移动 · ').replace(/^Vital_Death/,'倒下')
        .replace(/^Vital_Dying_?/,'濒危 · ').replace(/^Vital_Panic/,'慌乱').replace(/^Vital_Retreat/,'撤退')
        .replace(/_?Normal/,'').replace(/Start/gi,'开始').replace(/End/gi,'结束').replace(/Ing/gi,'持续')
        .replace(/Delay/gi,'间隔').replace(/0[12]/g,'').replaceAll('_',' ').replace(/\s+/g,' ').trim();
      return `${prefix} · ${text}`;
    }
    const listify=v=>Array.isArray(v)?v.filter(Boolean):(v?[v]:[]);
    function idle(f) {return slotMotion(f).idle;}
    function working(f) {return slotMotion(f).working || idle(f);}
    function callsign(f) {return listify(slotMotion(f).callsign || slotMotion(f).touch || idle(f));}
    function panic(f) {return slotMotion(f).panic || idle(f);}
    function pickup(f) {return slotMotion(f).pickup || idle(f);}
    function moveIng(f) {return slotMotion(f).moveIng || idle(f);}
    function moveEnd(f) {return slotMotion(f).moveEnd || null;}
    function enter(f) {return listify(slotMotion(f).enter);}
    function exit(f) {return listify(slotMotion(f).exit);}
    function attack(f) {return listify(slotMotion(f).attack || slotMotion(f).touch || idle(f));}
    function combo(f) {return listify(slotMotion(f).combo || slotMotion(f).attack || idle(f));}
    function reaction(zone,f) {
      const m=slotMotion(f);
      if(zone==='rapid')return listify(m.rapid || m.panic || m.touch || idle(f));
      if(zone==='weapon' && m.weapon)return listify(m.weapon);
      return listify(m.touch || m.callsign || idle(f));
    }
    function micro(session,f,rng=Math.random) {
      const m=slotMotion(f);
      if(isDaily(f))return [];
      if(session.eventKind==='tool_error')return listify(m.panic);
      if(session.eventKind==='compact' || session.toolCategory==='edit') {
        const useRandom=m.reloadRandom && rng()<.35;
        return listify(useRandom?m.reloadRandom:m.reload);
      }
      if(session.toolCategory==='command')return listify(m.attack);
      return [];
    }
    function completionPlan(session,f) {
      const m=slotMotion(f);
      const hasTiming=session?.startedAt!=null;
      const elapsed=session?.elapsedMs ?? 0;
      const tools=session?.toolCount ?? 0;
      const heavy=!!(session?.heavy || session?.hadError || elapsed>=25000 || tools>=4);
      const light=!heavy && hasTiming && !session?.demo && !isLargeForm(f) && elapsed<8000 && tools<=1;
      if(light) {
        return {tier:'light',clips:listify(m.victoryLight || m.touch || m.victory),sticker:'note',lineKind:null};
      }
      const clips=listify(!heavy && rhythm.lowKeyVictory ? (m.victoryLight || m.touch || m.victory) : (m.victory || m.victoryLight || m.touch || idle(f)));
      return {tier:heavy?'heavy':'standard',clips,sticker:'sparkle',lineKind:heavy && session?.hadError?'comeback':'completed'};
    }
    function ambient(f,randomVariants=false,rng=Math.random) {
      const m=slotMotion(f);
      const pool=[...listify(m.ambient)];
      if(randomVariants)pool.push(...listify(m.ambientRandom));
      if(!pool.length)return idle(f);
      return pool[Math.floor(rng()*pool.length)%pool.length];
    }
    function activities(f) {return Array.isArray(slotMotion(f).activities)?slotMotion(f).activities:[];}
    function rareActivities(f) {return Array.isArray(slotMotion(f).rareActivities)?slotMotion(f).rareActivities:[];}
    function exCutinMeta(name) {return pack?.cinematics?.ex?.[name] || null;}
    function gazeAllowed(name) {return !gazeBlockedRe.test(name || '');}
    function strategyLabels() {
      return {
        smart:'智能换装',
        daily:bySlot('daily')?.strategyLabel || '纯日常',
        combat:bySlot('combat')?.strategyLabel || '战斗常驻',
        special:bySlot('special')?.strategyLabel || bySlot('combat')?.strategyLabel || '特殊形态',
      };
    }
    function strategyCycle() {
      const out=['smart'];
      for(const slot of ['combat','special','daily'])if(bySlot(slot))out.push(slot);
      return [...new Set(out)];
    }
    function strategyToForm(strategy,fallback='combat') {
      if(strategy==='smart')return resolveFormKey(fallback);
      return resolveFormKey(strategy);
    }
    function clipOverride(name) {return pack?.formRules?.clipOverrides?.[name] || null;}

    return {
      pack,lines,forms,dailyKey,combatKey,specialKey,rhythm,
      line,form,resolveFormKey,isDaily,isLargeForm,formSpec,clipForm,isAuxiliary,clipLabel,
      idle,working,callsign,panic,pickup,moveIng,moveEnd,enter,exit,attack,combo,reaction,
      micro,completionPlan,ambient,activities,rareActivities,exCutinMeta,gazeAllowed,blendDuration,exitLead,
      strategyLabels,strategyCycle,strategyToForm,clipOverride,
    };
  }

  // Default Toki adapter preserves legacy static module contract used by unit tests.
  const legacyPack={
    forms:[
      {key:'daily',slot:'daily',label:'日常',strategyLabel:'纯日常',model:'cafe'},
      {key:'maid',slot:'combat',label:'女仆',strategyLabel:'战斗女仆',model:'normal'},
      {key:'mecha',slot:'special',label:'机甲',strategyLabel:'阿比·埃舒',model:'normal',large:true,heavyTarget:true},
    ],
    formRules:{
      defaultForm:'maid',
      byModel:{cafe:'daily'},
      matchers:[
        {pattern:'^Cafe_',form:'daily'},
        {pattern:'Victory_.*_Random|Normal_Callsign_Random|02(?:_|$)|Exs0[12]|FormRelease',form:'mecha'},
      ],
    },
    motions:{
      daily:{idle:'Cafe_Idle',working:'Cafe_Idle',victory:['Cafe_Reaction'],victoryLight:['Cafe_Reaction'],attack:['Cafe_Reaction'],combo:['Cafe_Reaction'],moveIng:'Cafe_Walk',moveEnd:null,touch:['Cafe_Reaction'],ambient:['Cafe_Reaction']},
      maid:{idle:'Formation_Idle',working:'Normal_Idle01',callsign:'Normal_Callsign',victory:['Victory_Start','Victory_End'],victoryLight:['Public01'],panic:'Vital_Panic01',reload:['Normal_Reload01'],reloadRandom:['Normal_Reload01'],attack:['Normal_Attack_Start01','Normal_Attack_Ing01','Normal_Attack_End01'],combo:['Normal_Attack_Start01','Normal_Attack_Ing01','Normal_Attack_Delay01','Normal_Attack_End01'],moveIng:'Move_Ing01',moveEnd:'Move_End_Normal01',touch:['Public01'],ambient:['Public01','Normal_Reload01','Normal_Callsign']},
      mecha:{idle:'Normal_Idle02',working:'Normal_Idle02',callsign:'Normal_Callsign_Random',victory:['Victory_Start_Random','Victory_End_Random'],victoryLight:['Victory_Start_Random','Victory_End_Random'],panic:'Vital_Panic02',reload:['Normal_Reload02'],reloadRandom:['Normal_Reload02_Random'],attack:['Normal_Attack_Start02','Normal_Attack_Ing02','Normal_Attack_End02'],combo:['Normal_Attack_Start02','Normal_Attack_Ing02','Normal_Attack_Delay02','Normal_Attack_End02'],moveIng:'Move_Ing02',moveEnd:'Move_End_Normal02',enter:['Exs01'],exit:['FormRelease'],touch:['Victory_End_Random'],ambient:['Public02','Normal_Reload02','Normal_Callsign_Random']},
    },
    cinematics:{ex:{Exs01:{code:'EX SKILL',title:'阿比·埃舒，着装',zoom:0.89},Exs02:{code:'EX SKILL',title:'阿比·埃舒，全弹展开',zoom:0.87}}},
    dialogue:DEFAULT_LINES,
  };
  const fallback=forCharacter(legacyPack);
  return {
    ...fallback,
    large:name=>/02|_Random|Exs|Death|Retreat|FormRelease/.test(name),
    forCharacter,
    normalizeSlot,
    DEFAULT_LINES,
  };
});
