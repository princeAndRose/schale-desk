'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {readGlb}=require('./glb.cjs');
const {validateCharacterPack}=require('./characters.cjs');

// Presets only supply text and styling. Nothing is registered without an
// actual local model, and motion references always come from that file.
const profiles={
  hikari:{
    name:'橘光',nativeName:'橘 ヒカリ',school:'海兰德',club:'CCC',bubbleStyle:'sharp',
    stagePreset:'sky',colors:['#158c91','#56ddd4','#11616b','#ffdb56','#ff8155'],
    portrait:[.9,.124,0],exTitle:'出发信号',gesture:'旗语确认',
    halo:[{tag:'circle',attrs:{cx:60,cy:60,r:37}},{tag:'circle',attrs:{cx:60,cy:60,r:13}},
      {tag:'path',attrs:{d:'M 2 60 L 24 53 L 24 67 Z M 72 60 L 94 50 L 118 60 L 94 70 Z'}}],
    activity:['信号确认，前方畅通','老师，帽子戴正了吗','下一班列车快到啦'],
    rare:['特别列车，今天只停老师这一站','检票完毕，老师请上车'],
    piano:['听，像不像到站的铃声','这一站叫作休息时间'],
    error:['前方临时停车，请老师检查一下','信号不对，我先停在这里'],
    companionNote:'下一站是老师的桌面，发车时间由你决定',
    touch:['嗯？到站了吗','检票完毕，老师可以上车啦'],
    working:['出发，按时刻表前进','信号正常，正在运行'],
    waiting:['老师，等你给通行信号','先在这里停靠一下，好吗'],
    completed:['准点到站，辛苦啦','到终点了，老师别忘了拿行李'],
    tea:['餐车来了，老师想吃哪一个','先停靠五分钟，喝杯茶吧'],
  },
  mika:{
    name:'圣园未花',nativeName:'聖園 ミカ',school:'三一',club:'茶话会',bubbleStyle:'cloud',
    stagePreset:'pastel',colors:['#bf5083','#ff9ec5','#914577','#ffe293','#8973ce'],
    portrait:[.84,.161,3],exTitle:'星光约定',gesture:'轻盈转身',
    halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:51,ry:36}},{tag:'ellipse',attrs:{cx:60,cy:65,rx:32,ry:26}},
      {tag:'path',attrs:{d:'M 60 6 L 68 44 L 85 56 L 68 68 L 60 105 L 52 68 L 35 56 L 52 44 Z'}}],
    activity:['老师，窗边的风很舒服哦','今天的蝴蝶结怎么样','猜猜我在想什么呀'],
    rare:['老师，刚才有看到吗☆','这个笑容，只给老师看哦'],
    piano:['老师，下一首选什么好呢','好像回到了茶话会的午后呢'],
    error:['哎呀，好像有点不顺利','老师，陪我一起想想办法吧'],
    companionNote:'给老师留了靠窗的位置，茶也刚刚好',
    touch:['老师，发夹都要歪啦','再靠近一点点，好不好'],
    working:['交给我吧，老师去喝点茶','这次想让老师大吃一惊呢'],
    waiting:['这里想听听老师的意见','选哪一个呢？我等你呀'],
    completed:['完成啦，今天的点心归我选吧','老师快看，全部做完了'],
    tea:['今天有草莓蛋糕哦','这块留给老师，一起吃吧'],
  },
  ako:{
    name:'天雨亚子',nativeName:'天雨 アコ',school:'格黑娜',club:'风纪委员会',bubbleStyle:'soft',
    stagePreset:'sky',colors:['#516cd8','#95ccff','#394598','#ffd196','#b3a5ff'],
    portrait:[.84,.157,3],exTitle:'执勤指令',gesture:'核对日程',
    halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:22,ry:15}},
      {tag:'path',attrs:{d:'M 9 61 A 51 37 0 1 1 33 92 M 91 32 L 116 19 L 102 44'}}],
    activity:['我再核对一下今天的安排','文件都放在右边了，老师','下一个时间段还空着'],
    rare:['难得提前完成了，喝杯咖啡吧','老师，今天可以准时下班了'],
    piano:['乐谱已经按顺序整理好了','这首曲子，倒是很适合休息时听'],
    error:['有一项执行异常，请老师过目','记录已整理好，等您确认'],
    companionNote:'日程核对完毕，有需要确认的事我会提醒老师',
    touch:['老师，工作时间请专心一点','……就这一次哦'],
    working:['收到，正在逐项核对','日程已经排好，请稍等'],
    waiting:['请老师确认这项安排','这里需要您的决定'],
    completed:['事项已办妥，请过目','本轮核对结束，辛苦了'],
    tea:['休息也列在日程里了','趁茶还热，放下手头的事吧'],
  }
};

profiles['mika-swimsuit']={
  ...profiles.mika,name:'泳装未花',nativeName:'聖園 ミカ（水着）',file:'Mika (Swimsuit).glb',badge:'MIKA',
  stagePreset:'beach',colors:['#1089ac','#74e5f4','#285886','#ffe273','#fa86ad'],
  exTitle:'海边的约定',gesture:'听海螺',companionNote:'老师，等这阵忙完，一起去听海吧',
  activity:['嘘，海螺里还有浪花的声音','老师，猜猜我捡到了什么☆','风把云吹成了蛋糕的形状呢'],
  rare:['今天的海风，分一半给老师','这枚贝壳先替我保管吧☆'],
  tea:['冰茶加一片柠檬，怎么样','老师，西瓜已经切好啦'],
  piano:['能弹出海浪的声音吗','下一首就选夏天的曲子吧'],
  completed:['完成啦，去海边吧☆','老师，今天的任务都做完了哦'],
};
profiles['ako-dress']={
  ...profiles.ako,name:'礼服亚子',nativeName:'天雨 アコ（ドレス）',file:'Ako (Dress).glb',badge:'AKO',
  stagePreset:'spotlight',colors:['#786ac7','#bcbfff','#493880','#f6d79a','#ec95ba'],portrait:[.86,.177,3],
  exTitle:'晚宴序曲',gesture:'晚宴致意',companionNote:'今晚的日程已经核对好，老师的座位也留好了',
  activity:['请柬和席位表都在这里','老师，离开场还有一会儿','稍等，我再确认一下时间'],
  rare:['舞会之前，倒是可以休息一小会儿','今天的安排比预想中还顺利'],
  working:['请稍等，我正在核对流程','已经在处理了，老师先入座吧'],
  piano:['这一曲很适合开场','听完这首再去会场也来得及'],
  completed:['都安排妥当了，老师请入席','任务已经完成，辛苦了'],
};

profiles.saori={
  name:'锭前纱织',aliases:['纱织'],nativeName:'錠前 サオリ',school:'阿里乌斯',club:'阿里乌斯小队',bubbleStyle:'sharp',
  stagePreset:'tactical',colors:['#40769c','#74def0','#20304d','#ffda94','#a1a8e3'],
  portrait:[.9,.158,-27],exTitle:'行动代号',gesture:'确认方位',
  halo:[{tag:'circle',attrs:{cx:60,cy:60,r:39}},{tag:'path',attrs:{d:'M60 5 V32 M60 88 V115 M5 60 H32 M88 60 H115'}}],
  companionNote:'我会守在这里。老师，安心做你的事吧',
  activity:['出口已经确认了','这份委托的地点离这里不远','今天的兼职是整理货架'],
  rare:['第一次领到工钱的时候，我也这样数了两遍','下次休息，想带大家一起去吃饭'],
  touch:['我在。有什么吩咐？','老师，脚步声我认得出来'],
  working:['收到，我来处理','行动开始，等我回报'],
  waiting:['路线有两条，听你的','需要你确认，老师'],
  completed:['委托完成，一切顺利','结束了。大家都平安'],
  error:['情况有变，我先停下了','有个地方不对，老师，过来看一下'],
  tea:['茶我来倒。这次不会洒了','这份点心，可以带回去吗？'],
  piano:['听见了，很安静的曲子','弹完这一段再走吧'],
};
profiles['saori-dress']={
  ...profiles.saori,name:'礼服纱织',aliases:['纱织(礼服)','锭前纱织(礼服)'],file:'Saori (Dress).glb',badge:'SAORI',
  stagePreset:'spotlight',nativeName:'錠前 サオリ（ドレス）',colors:['#65549e','#baaafa','#312347','#ffcf91','#dc83ad'],
  portrait:[.9,.166,30],exTitle:'夜幕邀约',gesture:'晚宴问候',companionNote:'老师，今晚我可以陪你多留一会儿',
  activity:['裙摆好像又勾住椅子了','这双鞋走起路来声音有点大','领班说，今晚可以提前下班'],
  rare:['这一曲……可以请老师教我吗？','原来我也能坐在宾客席上'],
  touch:['胸花歪了吗？','别担心，我已经习惯这双鞋了'],
  working:['我去确认一下会场','请稍候，我马上回来'],
  completed:['准备好了，老师，请进','工作结束了。现在，一起听一曲吧'],
  piano:['就是这段旋律，刚才在门外也听见了','下一拍，该迈左脚吗？'],
};
profiles.reisa={
  name:'宇泽玲纱',aliases:['玲纱','宇泽玲莎','玲莎'],nativeName:'宇沢 レイサ',school:'三一',club:'三一自警团',bubbleStyle:'cloud',
  stagePreset:'pastel',colors:['#536bc0','#8be0ff','#403e87','#ffe26b','#ff97b8'],
  portrait:[.86,.15,0],exTitle:'正义登场',gesture:'自我介绍',
  halo:[{tag:'circle',attrs:{cx:60,cy:60,r:46}},{tag:'path',attrs:{d:'M60 21 L71 47 L99 50 L77 68 L84 96 L60 80 L36 96 L43 68 L21 50 L49 47 Z'}}],
  companionNote:'自警团的宇泽玲纱，今天也来老师的桌面巡逻啦！',
  activity:['从桌角到键盘，巡逻完毕！','下一次登场的台词已经想好了','老师，有没有人需要帮忙？'],
  rare:['今天做好事的时候，被人记住名字了！','秘密特训的成果，要看吗？'],
  touch:['叫我吗？宇泽玲纱在此！','要向我发起挑战吗，老师？'],
  working:['正义的自警团，出动！','这里就放心交给我吧！'],
  waiting:['老师，请下达下一道指令！','等一下，走哪边来着？'],
  completed:['事件解决！来击个掌吧！','桌面和平，巡逻结束！'],
  error:['发现异常！请求老师支援！','哇，先暂停一下！'],
  tea:['巡逻途中也要补充能量！','猜猜哪块饼干是星形的？'],
  piano:['这段很适合当我的登场曲！','再来一次！我来打拍子！'],
};
profiles.rio={
  name:'调月莉音',aliases:['莉音'],nativeName:'調月 リオ',school:'千年',club:'研讨会',bubbleStyle:'soft',
  stagePreset:'tactical',colors:['#aa4664','#ff91a9','#432439','#f8d39c','#989bea'],
  portrait:[.84,.145,0],exTitle:'最优解',gesture:'复核数据',
  halo:[{tag:'rect',attrs:{x:23,y:23,width:74,height:74,rx:9}},{tag:'path',attrs:{d:'M60 8 L112 60 L60 112 L8 60 Z'}}],
  companionNote:'我留出了一段空白时间，想听听老师的想法',
  activity:['再检查一遍演算结果','这个小机器人……很可爱吧？','今天的日程里还有一点余量'],
  rare:['有些答案，和你谈过以后才想得到','老师，你会怎么给它取名？'],
  touch:['有新的变量吗？','嗯，我在听，老师'],
  working:['开始计算，请稍等','我会逐项验证假设'],
  waiting:['你更看重哪一个条件？','接下来的选择，想听听你的意见'],
  completed:['验证通过，结果在这里','比预计时间早，去散步吗？'],
  error:['结果有偏差，需要重新检查','有个假设不成立，先停一下'],
  tea:['我记得你上次选的是这一款','今天的休息时间也算进去了'],
  piano:['同一段旋律，每次听都不太一样','这个和弦出乎我的预料'],
};
profiles['rio-battle']={
  ...profiles.rio,name:'作战服莉音',aliases:['作战服调月莉音','莉音(作战服)','Rio (Armed)'],file:'Rio (Battle).glb',badge:'RIO',
  stagePreset:'tactical',nativeName:'調月 リオ（臨戦）',colors:['#396994','#73efff','#1d334f','#ffdc90','#ff7299'],
  portrait:[.97,.188,0],exTitle:'前线演算',gesture:'校准终端',companionNote:'通信正常，老师，这次我和你一起去',
  activity:['备用电源已经接通','终端已同步，视野正常','我在更新现场地图'],
  rare:['从这里看见的景色，和屏幕上很不一样','这次我想亲自确认答案'],
  touch:['通信清晰，老师','这边的信号也接到了'],
  working:['正在同步现场数据','我来计算下一段路线'],
  waiting:['请确认坐标，老师','要切换到备用方案吗？'],
  completed:['目标达成，准备返航','记录已保存，解除警戒'],
  error:['数据中断，等待检查','坐标有偏差，请老师确认'],
};
profiles.hiyori={
  name:'槌永日和',aliases:['日和','锤永日和'],nativeName:'槌永 ヒヨリ',school:'阿里乌斯',club:'阿里乌斯小队',bubbleStyle:'soft',
  stagePreset:'pastel',colors:['#7265a0','#c8b6f5','#514673','#ffe49a','#83cabc'],
  portrait:[.86,.15,0],exTitle:'远方来信',gesture:'翻阅杂志',
  halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:46,ry:34}},{tag:'path',attrs:{d:'M60 9 V43 M60 77 V111 M31 60 H89'}}],
  companionNote:'老师，等你有空了，可以一起看这本杂志吗？',
  activity:['书签……啊，在这一页','这期杂志的附录好漂亮','背包靠在这里，应该不会倒吧？'],
  rare:['抽奖明信片寄出去了，希望这次能中','这一页的风景，真想和大家一起去看'],
  touch:['呜哇，原来是老师呀','我、我没有在偷看下一页哦'],
  working:['我会仔细看的……','这里交给我试试看吧'],
  waiting:['老师，可以过来看一下吗？','这两项……我有点拿不准'],
  completed:['做、做到了！老师快看','呼，这下可以安心看杂志了'],
  error:['好像有哪里不对……能帮我看看吗？','呜，先停一下，我再核对一遍'],
  tea:['这块饼干真的可以给我吗？','热茶捧在手里，好暖和'],
  piano:['小声一点听，也很好听呢','杂志里介绍过这首曲子！'],
};
profiles['toki-battle']={
  name:'作战服小时',aliases:['作战服时','作战服飞鸟马时','时(作战服)','Toki (Armed)'],file:'Toki (Battle).glb',badge:'TOKI',
  nativeName:'飛鳥馬 トキ（臨戦）',school:'千年',club:'C&C',bubbleStyle:'sharp',
  stagePreset:'tactical',colors:['#2379ae','#74e6ff','#244773','#ffe052','#819aff'],
  portrait:[.86,.15,0],exTitle:'即刻响应',gesture:'装备确认',
  halo:[{tag:'circle',attrs:{cx:60,cy:60,r:43}},{tag:'path',attrs:{d:'M15 60 H40 L60 36 L80 60 H105 M60 36 V95'}}],
  companionNote:'装备检查完毕。老师，今天由我担任近身护卫',
  activity:['通讯器正常，听得很清楚','轻装行动，脚步也更安静了','老师，您的右侧由我负责'],
  rare:['任务之外的时间，我申请和老师一起度过','胜利手势练习完毕。耶'],
  touch:['收到。距离已经足够近了','老师，这是临时指令吗？'],
  working:['指令确认，开始执行','正在处理，请保持联络'],
  waiting:['原地待命，等您的信号','下一步请老师决定'],
  completed:['任务完成。耶','已返回老师身边，申请表扬'],
  error:['发现异常，暂停执行','老师，请复核这条指令'],
  tea:['即使轻装出勤，茶包也带齐了','您的茶。温度刚好'],
  piano:['节拍稳定，适合练习步伐','这一曲结束后，再继续任务吧'],
};

profiles['hasumi-sportswear']={
  name:'运动服莲见',nativeName:'羽川 ハスミ（体操服）',school:'三一',club:'正义实现委员会',bubbleStyle:'soft',
  file:'Hasumi (Sportswear).glb',aliases:['体操服莲见','莲见(运动服)','羽川莲见(运动服)'],badge:'HASUMI',
  stagePreset:'track',colors:['#397699','#8ed6ff','#24425e','#ffe293','#ef8796'],
  portrait:[.92,.186,8],exTitle:'终点在望',gesture:'赛前热身',
  halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:40,ry:30}},
    {tag:'path',attrs:{d:'M4 46 L32 57 L16 64 L40 72 M116 46 L88 57 L104 64 L80 72 M60 15 V41 M60 79 V105'}}],
  companionNote:'老师，下一场比赛开始前，陪我沿着跑道走一圈吧',
  activity:['号码布、记录板……都带齐了','热身的时候也别忘了喝水','这阵风，正适合接力赛'],
  rare:['刚才那块蛋糕……一人一半的话，应该没关系吧？','加油声里，我听见老师的声音了'],
  touch:['老师，帮我看一下计时好吗？','羽毛碰到您了吗？抱歉'],
  working:['我来负责记录成绩','正在核对名单，请稍候'],
  waiting:['这一项还需要您的签字','接下来怎么安排，老师？'],
  completed:['顺利冲线，辛苦了','成绩已经登记完毕，老师也休息一下吧'],
  error:['记录有出入，先核对一下吧','请稍等，这一项需要重新计时'],
  tea:['运动过后，来一杯凉茶吧','那块小蛋糕，能麻烦您替我留着吗？'],
  piano:['这个节奏和慢跑的步子很合拍','听完这首，我们再回操场吧'],
};
profiles['reisa-magical']={
  ...profiles.reisa,name:'魔法少女玲纱',nativeName:'宇沢 レイサ（マジカル）',badge:'REISA',
  file:'Reisa (Magical).glb',aliases:['玲纱(魔法少女)','宇泽玲纱(魔法少女)','魔法少女玲莎'],
  stagePreset:'magical',colors:['#c14d8d','#ffaddb','#824574','#fff195','#8e86ec'],
  portrait:[.88,.14,0],exTitle:'闪耀登场',gesture:'魔法支援',
  companionNote:'老师看这边！魔法少女玲纱，闪亮登场！',
  activity:['变身台词已经背熟了！','披风、缎带……还有最重要的笑容！','铃美前辈，下一站去哪儿？'],
  rare:['这次的登场，我和前辈练习了好久！','老师刚刚有拍到那颗星星吗？'],
  touch:['啊，老师！要一起摆个姿势吗？','收到来自老师的魔力补给！'],
  working:['魔法少女，前来支援！','正义的光芒会照亮整张桌子！'],
  waiting:['老师，该念下一句咒语啦！','准备完毕，就等您的信号！'],
  completed:['大成功！这次的谢幕要一起哦！','守护桌面的任务，圆满完成！'],
  tea:['魔力补给时间到！','这块星星饼干，留给老师！'],
  piano:['登场音乐，拜托啦！','就是这个节拍，三、二、一！'],
};
profiles['suzumi-magical']={
  name:'魔法少女铃美',nativeName:'守月 スズミ（マジカル）',school:'三一',club:'三一自警团',bubbleStyle:'soft',
  file:'Suzumi (Magical).glb',aliases:['铃美(魔法少女)','守月铃美(魔法少女)'],badge:'SUZUMI',
  stagePreset:'magical',colors:['#6962bc','#acaeff','#3d3678','#ffe6a4','#eaa0cd'],
  portrait:[.91,.17,-18],exTitle:'星夜巡逻',gesture:'点亮魔杖',
  halo:[{tag:'circle',attrs:{cx:60,cy:60,r:39}},
    {tag:'path',attrs:{d:'M60 5 L68 48 L110 60 L68 72 L60 115 L52 72 L10 60 L52 48 Z'}}],
  companionNote:'这条路有些暗。老师，我来替您照亮前面',
  activity:['巡逻路线已经记下了','玲纱说，出场时要再笑一点','这身装扮……稍微有些不习惯'],
  rare:['今晚的星光很亮，连魔杖都能休息了','那句登场白，我只念给老师听一次哦'],
  touch:['是我，老师。不用紧张','嗯？缎带松了吗？'],
  working:['我去前面看看，请跟紧我','巡逻开始，我会留意四周'],
  waiting:['老师，要在这里等玲纱吗？','前面是岔路，请您决定方向'],
  completed:['巡逻完毕，今晚也很平静','结束了，一起走回去吧'],
  error:['前方有异常，请先停一下','老师，这里需要您帮忙确认'],
  tea:['茶还有些烫，请慢用','我也可以坐在这里吗？'],
  piano:['街角传来的，也是这首曲子','听着这个旋律，心情平静了不少'],
};

// Only exact filenames select outfits. Ignore case and normalize full-width parentheses.
const fileIds=new Map();
const normalize=name=>name.normalize('NFKC').toLowerCase().replace(/ +\(/g,'(');
for(const [id,p] of Object.entries(profiles)) {
  for(const stem of [id,p.name,...(p.aliases||[])])fileIds.set(normalize(stem+'.glb'),id);
  if(p.file)fileIds.set(normalize(p.file),id);
}
const supportedNames=Object.values(profiles).map(p=>p.name).join('、');
function presetId(file) {
  return fileIds.get(normalize(path.basename(file)));
}

function dialogueFor(p) {
  return {
    touch:p.touch,working:p.working,waiting:p.waiting,completed:p.completed,tea:p.tea,
    cheek:['老师，脸颊有点痒','诶，在叫我吗'],halo:['光环也想摸摸看吗','老师，看这边'],
    weapon:['收到，马上就好','我在这里呢'],rapid:['慢一点，老师','听到了，不用这么急'],
    transform:['集中精神，开始吧','准备好了'],compact:['整理一下记录','我来记下重点'],
    error:p.error,night:['很晚了，记得休息','今天就到这里吧'],piano:p.piano,
    activity:p.activity,rare:p.rare,comeback:p.completed,rub:p.touch,shy:p.touch,bondWarm:p.touch,
    morning:['老师，早安','今天也请多关照'],welcomeBack:['欢迎回来，老师','休息好了吗'],
    nap:['稍微眯一下','困了呢……'],battery:['记得看一下电量','我会安静一点'],
  };
}

function buildSinglePack(id,doc) {
  if(!Object.hasOwn(profiles,id))throw new Error('暂不支持这个预设');
  const p=profiles[id];
  const nodes=doc.nodes.filter(n=>typeof n.name==='string' && n.name.length);
  const bone=re=>nodes.find(n=>n.mesh===undefined && re.test(n.name))?.name;
  const meshes=nodes.filter(n=>doc.meshes[n.mesh]);
  const names=meshes.map(n=>n.name);
  const head=bone(/^(Bip001[ _])?Head$/i);
  const feet=nodes.filter(n=>n.mesh===undefined && /[LR][ _]Foot$/i.test(n.name)).map(n=>n.name);
  const body=names.find(n=>/_Body(?:_Mesh)?$/i.test(n))||names.find(n=>/Body/i.test(n));
  if(names.some(n=>/^CH0187_(?:[ABC]_)?Body$/i.test(n)))
    throw new Error('检测到原版飞鸟马时，请选择对应换装的独立模型');
  const recognized={CH0242_Body:'hikari',CH0069_Body:'mika',Ako_Original_Body:'ako',
    CH0294_Body:'mika-swimsuit',CH0231_Body:'ako-dress',
    Saori_Original_Body:'saori',CH0259_Body_Mesh:'saori-dress',CH0167_Body:'reisa',
    CH0158_Body:'rio',Hiyori_Original_Body:'hiyori',CH0331_Body:'rio-battle',CH0333_Body:'toki-battle',
    CH0190_Body:'hasumi-sportswear',CH0326_Body:'reisa-magical',CH0325_Body:'suzumi-magical'};
  if(Object.hasOwn(recognized,body) && recognized[body]!==id)
    throw new Error('文件名与模型不符，检测到'+profiles[recognized[body]].name);
  const clips=(doc.animations||[]).filter(a=>a.channels?.length && a.samplers?.length)
    .map(a=>a.name).filter(n=>typeof n==='string' && n.length<=160 && !/Rootmotion|_Machine$|Take 001/i.test(n));
  const find=(...re)=>re.map(r=>clips.find(n=>r.test(n))).find(Boolean);
  const stand=find(/^Cafe_Idle\d*$/i,/^Formation_Idle\d*$/i,/^Normal_Idle\d*$/i,/^Idle$/i);
  if(!head || !feet.length || !body || !stand)throw new Error('缺少头部、脚部、身体网格或待机动作，请使用带骨骼动作的 GLB');
  const reaction=find(/^Cafe_Reaction\d*$/i,/^Public01$/i,/^Normal_Callsign\d*$/i)||stand;
  const formation=find(/^Formation_Idle\d*$/i);
  const work=find(/^Normal_Idle\d*$/i)||formation;
  const pickup=find(/^Formation_Pickup\d*$/i)||reaction;
  const walk=find(/^Cafe_Walk\d*$/i,/^Move_Ing\d*$/i);
  const publicClip=find(/^Public01$/i), tactical=find(/^Tactical_Start$/i);
  const panic=find(/^Vital_Panic\d*$/i)||reaction;
  const callsign=find(/^Normal_Callsign\d*$/i)||tactical||reaction;
  const flourish=publicClip||tactical||reaction;
  // Never substitute an incomplete multi-part sequence from a variant export.
  const sequence=(...names)=>names.every(n=>clips.includes(n))?names:[];
  const victory=sequence('Victory_Start','Victory_End');
  const alternate=sequence('Victory_Start_Random','Victory_End_Random');
  const skill=sequence('Exs');
  const unique=arr=>[...new Set(arr.filter(Boolean))];
  const ambient=unique([reaction,publicClip,tactical,find(/^Formation_Idle_Random$/i)]);
  const dailyCombo=alternate.length?alternate:tactical && skill.length?[tactical,...skill]:unique([flourish,reaction]);
  const daily={
    idle:stand,working:stand,pickup,moveIng:walk||stand,callsign:tactical||reaction,panic:reaction,
    touch:[reaction],rapid:[flourish],combo:dailyCombo,
    victory:alternate.length?alternate:[flourish],victoryLight:[flourish],ambient,
    activities:ambient.map((clip,i)=>({id:'daily-'+i,clips:[clip],sticker:i?'sparkle':'note',lineKind:'activity'})),
    rareActivities:dailyCombo.length>1?[{id:'daily-finale',clips:dailyCombo,sticker:'sparkle',lineKind:'rare',noCutin:true}]:[],
  };
  const forms=[{key:'daily',slot:'daily',label:'日常',strategyLabel:'纯日常',model:id}];
  const motions={daily};
  if(work && work!==stand){
    forms.push({key:'combat',slot:'combat',label:'执勤',strategyLabel:'执勤常驻',model:id});
    const combo=sequence('Normal_Attack_Start','Normal_Attack_Ing','Normal_Attack_Delay','Normal_Attack_End');
    const attack=sequence('Normal_Attack_Start','Normal_Attack_Ing','Normal_Attack_End');
    const reload=find(/^Normal_Reload\d*$/i),randomReload=find(/^Normal_Reload_Random$/i);
    const gestures=unique([callsign,publicClip,reload]);
    motions.combat={...daily,idle:formation||work,working:work,callsign,panic,rapid:[panic],
      victory:victory.length?victory:skill.length?skill:[reaction],victoryLight:[flourish],
      ...(tactical?{enter:[tactical]}:{}),ambient:gestures,
      activities:gestures.map((clip,i)=>({id:'duty-'+i,clips:[clip],sticker:i?'sparkle':'note',lineKind:'activity'})),
      moveIng:find(/^Move_Ing\d*$/i)||walk||work,moveEnd:find(/^Move_End_Normal\d*$/i),
      reload:reload?[reload]:[],...(randomReload?{reloadRandom:[randomReload]}:{}),
      attack,combo:combo.length?combo:attack.length?attack:tactical?dailyCombo:[work]};
  }
  const [accent,accentBright,accentDeep,cta,secondary]=p.colors;
  const badge=p.badge||id.toUpperCase(), code=body.match(/CH\d+/i)?.[0]||badge;
  const weaponMeshes=names.filter(n=>/_(?:Weapon\d*|Handgun)$/i.test(n));
  const weaponNode=bone(/^Bip001[ _]Weapon$/i);
  const overrides={};
  if(weaponMeshes.length)for(const clip of unique([stand,walk,pickup,...ambient,...alternate])) {
    overrides[clip]={hideMeshesWhenForm:{daily:weaponMeshes}};
  }
  // Track the performer, not the offstage weapons or the wand’s entrance path.
  if(id==='suzumi-magical')for(const clip of clips) {
    if(clip.startsWith('Exs_Cutin_'))overrides[clip]={
      hideMeshes:weaponMeshes,excludeFromFraming:['CH0325_Skillprops_Outline'],
    };
  }
  const scaleSwitches=[];
  for(const mesh of weaponMeshes) {
    if(mesh==='Saori_Original_Handgun')continue;
    const node=/_Weapon001$/i.test(mesh)?(bone(/^bone_magazine_02$/i)||weaponNode):weaponNode;
    if(node)scaleSwitches.push({mesh,node,threshold:.03});
  }
  // These props have separate visibility tracks. Match both mesh and bone
  // so partial exports never inherit rules for nodes they do not contain.
  for(const [mesh,node] of [
    ['CH0190_Candy_Outline','bone_clearnote'],['CH0326_Prop_Outline','Bip001_RPG'],
    ['Saori_Original_Handgun','bone_Weapon'],
    ['CH0259_HandGrenade_Mesh','bone_handgrenade'],['CH0259_Mask_Mesh','bone_mask'],
    ['CH0167_Letter_Outline','bone_letter_main'],['Hiyori_Original_Backpack_Outline','bone_bag_main'],
    ['CH0331_Prop_Outline','bone_goggles'],['CH0333_Prop_Mesh','bone_Prop'],
    ['CH0333_Weapon','Bip001_Weapon_01'],
  ]) {
    if(names.includes(mesh) && nodes.some(n=>n.name===node && n.mesh===undefined))
      scaleSwitches.push({mesh,node,threshold:.02});
  }
  const ticket=names.find(n=>/_Ticket_Outline$/i.test(n));
  const ticketBone=bone(/^bone_ticket_main$/i);
  if(ticket && ticketBone)scaleSwitches.push({mesh:ticket,node:ticketBone,threshold:.02});
  const conch=names.find(n=>n==='CH0294_Prop_Outline');
  const conchBone=bone(/^bone_conch$/i);
  if(conch && conchBone)scaleSwitches.push({mesh:conch,node:conchBone,threshold:.02});
  // This export contains an extra mesh for a separate cut-in, without its animation.
  const cutinProp=names.find(n=>n==='CH0294_Cutin_Prop_Outline');
  if(cutinProp)for(const clip of clips) {
    if(!/Cutin/i.test(clip))(overrides[clip]??={}).hideMeshes=[cutinProp];
  }
  // The flag and ticket punch share geometry. Only the standalone flag
  // action and ticket scenes carry this prop. Some cut-ins lack their partner.
  const punch=names.find(n=>/_Punch_Outline$/i.test(n));
  if(punch)for(const clip of clips){
    if(!/^(Public01|Exs|Exs_Cutin_0[125])$/.test(clip)) {
      (overrides[clip]??={}).hideMeshes=[punch];
    }
  }
  const model={
    key:id,file:'models/'+id+'.glb',standClip:stand,referenceHeight:true,
    headBone:head,footBones:feet,spineBone:bone(/Spine1$/i)||bone(/Spine$/i),haloNode:bone(/_Halo$/i),
    haloMesh:names.find(n=>/_Halo$/i.test(n))||names.find(n=>/Halo/i.test(n)),bodyMeshPattern:'[Bb]ody|BODY',topMeshPattern:'[Bb]ody|BODY',
    outlineExcludePattern:'Eye|Mouth|Eyebrow|Halo|Frill|Ribbon|Veil|Ticket',
    morphSwitches:meshes.filter(n=>/Mouth|CH0167_Body_Face|CH0326_Face/i.test(n.name) && doc.meshes[n.mesh].primitives?.[0]?.targets?.length===1).map(n=>n.name),
    weaponMeshes,scaleSwitches,
  };
  const [avatarHeight,avatarLift,avatarYaw]=p.portrait;
  const labels={Cafe_Walk:'漫步',Formation_Idle:'执勤待机',Normal_Callsign:'回应呼叫',Tactical_Start:'确认指令',
    Public01:p.gesture,Kneel_Idle:'蹲姿待机',Kneel_Reload:'蹲姿整理',Move_Jump:'跃起',
    Move_End_Kneel:'移动 · 蹲下',Move_End_Normal:'移动 · 站定',Formation_Pickup:'提起',Cafe_Reaction:'互动回应'};
  labels[stand]='待机';
  // Exclude camera-dependent scene fragments that leave the solo model
  // off screen or too small to see. Keep the complete GLB intact.
  const sceneOnly={
    'saori-dress':'^Exs_CutIn$',rio:'^Exs_Cutin_0[13]$',hiyori:'^Exs_Cutin$',
    'toki-battle':'^Exs_Cutin_0[23]$',
    'hasumi-sportswear':'^Exs_Cutin$',
    'reisa-magical':'^Recorded_1$|^Vital_Retreat$',
    'suzumi-magical':'^Recorded$',
  }[id];
  const auxiliaryPattern=['Rootmotion|_Machine$|Take 001|^Mesh$|^Exs_(Root|Drone)$',sceneOnly].filter(Boolean).join('|');
  const auxiliary=new RegExp(auxiliaryPattern);
  const ex={};
  for(const name of clips) {
    if(auxiliary.test(name))continue;
    if(/^(?:Exs(?:\d+|_Cut[iI]n(?:_\d+)?)?|Cutin)$/.test(name)){
      const part=name.match(/(\d+)$/)?.[1];
      const cut=/Cutin/i.test(name);
      const title=p.exTitle+(part?' · '+part:'');
      labels[name]=(cut?'演出 · ':'EX · ')+title;
      ex[name]={code:cut?'EX CUT-IN':'EX SKILL',title,zoom:.92};
    }
    if(name.startsWith('Kneel_Attack_'))labels[name]='蹲姿 · '+({Start:'开始',Ing:'持续',Delay:'间隔',End:'结束'}[name.slice(13)] || name);
  }
  const manifest={
    schemaVersion:1,
    meta:{id,name:p.name,displayName:p.name,nativeName:p.nativeName,code,badge,school:p.school,club:p.club,
      companionNote:p.companionNote,bubbleStyle:p.bubbleStyle,dialogueFile:'dialogue.json',avatar:'assets/avatar.png',
      avatarClip:id==='rio' && clips.includes('Formation_Idle_Random')?'Formation_Idle_Random':stand,avatarHeight,avatarLift,avatarYaw,avatarFraction:.25},
    theme:{stagePreset:p.stagePreset,accent,accentBright,accentDeep,secondary,cta,ctaInk:'#22213c',haloColor:accentBright,
      watermarkText:badge,sparkColors:[accentBright,cta,secondary,'#ffffff'],cutinBg:[accentDeep,accent,accentBright],
      haloShapes:p.halo.map(({tag,attrs})=>({tag,attrs:{...attrs,fill:'none',stroke:'currentColor','stroke-width':3}}))},
    toon:{faceMaterialPattern:'Face|Eye|Mouth|Eyebrow',outlineColor:'#25273e',
      rimStrength:badge==='MIKA' ? .21 : .32,
      haloGlowInner:badge==='MIKA'?[1,.75,.88]:badge==='AKO'?[.62,.8,1]:
        id==='hikari'?[.49,.98,.89]:accentBright.slice(1).match(/../g).map(hex=>Number((parseInt(hex,16)/255).toFixed(3)))},
    models:[model],forms,motions,formRules:{defaultForm:motions.combat?'combat':'daily',
      matchers:[{pattern:'^Cafe_',form:'daily'}],stableFraming:unique([stand,formation,work]),
      auxiliaryPattern,
      // The support skills launch distant props. Keep their operator in frame.
      humanOutlierPattern:(id==='rio'||id==='hiyori'?'^Exs_':'^Exs')+'|^Cutin$|^Vital_(Death|Retreat|Dying)|^Move_Jump',
      clipOverrides:overrides,
      labels:Object.fromEntries(Object.entries(labels).filter(([name])=>clips.includes(name)))},
    cinematics:{ex},
    props:[
      {id:'tea-cart',label:'午后茶点车',status:'ready',mode:'idle-long',builtin:'tea-cart',characterClip:reaction},
      {id:'grand-piano',label:'暮光三角钢琴',status:'ready',mode:'idle-long',builtin:'piano',characterClip:alternate[1]||tactical||reaction}
    ],
  };
  // Leave clearance for the wings on either side of the character.
  if(badge==='MIKA' || badge==='HASUMI')for(const prop of manifest.props)prop.anchorOffset=[.13,0,0];
  return {manifest,dialogue:dialogueFor(p)};
}

const specialReisaFiles=new Set(['Reisa (Magical) (Special).glb','reisa-magical-special.glb','魔法少女玲纱(特殊).glb'].map(normalize));
const isSpecialReisa=file=>specialReisaFiles.has(normalize(path.basename(file)));

function createPack(id,doc,specialDoc) {
  const pack=buildSinglePack(id,doc);
  if(id!=='reisa-magical')return pack;
  const m=pack.manifest;
  if(!doc.animations?.some(a=>a.name==='Cafe_Idle'))
    throw new Error('请使用魔法少女玲纱主模型，可同时选择 Special 文件');
  if(!specialDoc)return pack;

  // The two exports have distinct skeletons, face switches and clip sets.
  const special=buildSinglePack(id,specialDoc).manifest.models[0];
  const clips=new Set(specialDoc.animations?.map(a=>a.name));
  if(m.meta.code!=='CH0326' || !specialDoc.nodes.some(n=>n.name==='CH0326_Body' && n.mesh!=null) ||
     !['Appear','Normal_Idle','Vital_Panic','Public01'].every(n=>clips.has(n)) ||
     doc.animations.some(a=>clips.has(a.name)))
    throw new Error('玲纱的 Special 模型与主模型不匹配');
  m.models.push({...special,key:'support',file:'models/reisa-magical-special.glb',referenceHeight:false});
  m.forms.push({key:'support',slot:'special',label:'支援',strategyLabel:'魔法支援',model:'support',heavyTarget:true});
  m.formRules.byModel={support:'support'};
  m.formRules.stableFraming.push('Normal_Idle');
  Object.assign(m.formRules.labels,{Appear:'闪耀登场',Normal_Idle:'支援待机',Public01:'魔法支援'});
  m.motions.support={
    idle:'Normal_Idle',working:'Normal_Idle',enter:['Appear'],callsign:'Public01',panic:'Vital_Panic',
    touch:['Public01'],rapid:['Vital_Panic'],combo:['Appear','Public01'],
    pickup:'Formation_Pickup',moveIng:'Cafe_Walk',victory:['Public01'],victoryLight:['Public01'],
    ambient:['Public01'],activities:[{id:'support-magic',clips:['Public01'],sticker:'sparkle',lineKind:'activity'}],
  };
  return pack;
}

async function copyModel(file,stage,name) {
  const info=await fs.promises.lstat(file);
  if(!info.isFile() || info.size>128*1024*1024)throw new Error('请选择 128 MB 以内的本机文件');
  const copy=path.join(stage,'models',name+'.glb');
  await fs.promises.copyFile(file,copy,fs.constants.COPYFILE_EXCL);
  return readGlb(copy);
}

// Called only after a native file selection. The renderer cannot pass paths.
// Validate and write into a hidden staging directory before registering a pack.
async function installStudents(files,dir,installed=[]) {
  const result={added:[],errors:[]};
  await fs.promises.mkdir(dir,{recursive:true});
  const special=files.find(isSpecialReisa);
  if(special && !files.some(file=>presetId(file)==='reisa-magical'))
    result.errors.push('请同时选择魔法少女玲纱主模型和 Special 文件');
  for(const file of files) {
    if(isSpecialReisa(file))continue;
    const id=presetId(file);
    if(!id){result.errors.push(path.basename(file)+' · 文件名未识别，请用角色中文名或对应的英文名加 .glb');continue;}
    const dest=path.join(dir,id);
    let stage;
    try {
      if(installed.includes(id) || fs.existsSync(dest))throw new Error('已存在，保留原角色包');
      stage=await fs.promises.mkdtemp(path.join(dir,'.import-'));
      await fs.promises.mkdir(path.join(stage,'models'));
      const main=await copyModel(file,stage,id);
      const support=id==='reisa-magical' && special?await copyModel(special,stage,'reisa-magical-special'):null;
      const {manifest,dialogue}=createPack(id,main,support);
      const check=validateCharacterPack(manifest,{packDir:stage,dialogue});
      if(!check.ok)throw new Error('角色配置校验未通过');
      for(const [name,obj] of [['character',manifest],['dialogue',dialogue]]) {
        await fs.promises.writeFile(path.join(stage,name+'.json'),JSON.stringify(obj,null,2)+'\n',{mode:0o600});
      }
      if(fs.existsSync(dest))throw new Error('已存在，保留原角色包');
      await fs.promises.rename(stage,dest);
      stage=null;result.added.push(profiles[id].name);
    } catch(e) {
      const message=e.code || e instanceof SyntaxError || e instanceof TypeError?'文件无效或无法读写':e.message;
      result.errors.push(profiles[id].name+' · '+message);
    } finally {
      if(stage)await fs.promises.rm(stage,{recursive:true,force:true});
    }
  }
  return result;
}

module.exports={presetId,createPack,installStudents,supportedNames};
