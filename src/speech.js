'use strict';
(() => {
  const SVG_NS='http://www.w3.org/2000/svg';
  const stage=document.getElementById('speech-stage');
  const svg=document.getElementById('cloud-svg');
  const textEl=document.getElementById('speech-text');
  const measureEl=document.getElementById('speech-measure');
  let side='right';
  let bubbleStyle='sharp';
  let stagePreset='sky';
  let stageTone='light';
  let stateKind='idle';
  let palette={accent:'#1ea8e0',accentBright:'#49cbf8',cta:'#ffe042',secondary:'#ff6fa4'};
  let currentText='';

  function el(tag,attrs={}) {
    const node=document.createElementNS(SVG_NS,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
    return node;
  }
  function starPath(cx,cy,r) {
    const inner=r*0.30;
    const pts=[
      [cx,cy-r],[cx+inner,cy-inner],[cx+r,cy],[cx+inner,cy+inner],
      [cx,cy+r],[cx-inner,cy+inner],[cx-r,cy],[cx-inner,cy-inner],
    ];
    return `M${pts.map(([x,y])=>`${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
  }
  function buildDefs(svgH,ox,oy,bw,bh) {
    const defs=el('defs');
    const isDark=stageTone==='dark';
    const isSpot=stagePreset==='spotlight';

    // Seamless opaque stops painted inside a slightly translucent <g opacity="0.95">.
    let topFill='#ffffff',botFill='#e5f4ff',rimTop=palette.accentBright,rimBot=palette.accent,sheen='#ffffff',sheenOp='0.72';
    if(isSpot && isDark) {
      topFill='#312c52';botFill='#191830';
      rimTop=palette.cta;rimBot=palette.accentBright;
      sheen='#ffeac0';sheenOp='0.18';
    } else if(stagePreset==='tactical' && isDark) {
      topFill='#11243f';botFill='#071122';
      rimTop=palette.accentBright;rimBot=palette.secondary;
      sheen=palette.accentBright;sheenOp='0.20';
    } else if(stagePreset==='magical' && isDark) {
      topFill='#352160';botFill='#191036';
      rimTop=palette.cta;rimBot=palette.accentBright;
      sheen='#ffeef8';sheenOp='0.22';
    } else if(stagePreset==='track' && isDark) {
      topFill='#1a335c';botFill='#0f1e3a';
      rimTop=palette.cta;rimBot=palette.accentBright;
      sheen='#fff2cc';sheenOp='0.18';
    } else if(stagePreset==='beach' && isDark) {
      topFill='#183f5e';botFill='#0f253b';
      rimTop=palette.cta;rimBot=palette.accentBright;
      sheen='#d4f9ff';sheenOp='0.20';
    } else if(isDark) {
      topFill='#213452';botFill='#132036';
      rimTop=palette.accentBright;rimBot=palette.accent;
      sheen='#b8ecff';sheenOp='0.18';
    } else if(isSpot) {
      topFill='#ffffff';botFill='#f0e6ff';
      rimTop=palette.accent;rimBot=palette.accentBright;
      sheen='#ffffff';sheenOp='0.78';
    } else if(stagePreset==='tactical') {
      topFill='#fcfeff';botFill='#e6f2fc';
      rimTop=palette.accentBright;rimBot=palette.accent;
      sheen='#ffffff';sheenOp='0.82';
    } else if(stagePreset==='magical') {
      topFill='#fffdff';botFill='#f7eaff';
      rimTop=palette.accentBright;rimBot=palette.secondary;
      sheen='#fff9e6';sheenOp='0.82';
    } else if(stagePreset==='track') {
      topFill='#fffefa';botFill='#f3f6fb';
      rimTop=palette.accentBright;rimBot=palette.secondary;
      sheen='#fff9e2';sheenOp='0.80';
    } else if(stagePreset==='beach') {
      topFill='#fffef8';botFill='#e1f9ff';
      rimTop=palette.accentBright;rimBot=palette.accent;
      sheen='#fff8de';sheenOp='0.80';
    } else if(stagePreset==='pastel') {
      topFill='#ffffff';botFill='#fff0f6';
      rimTop=palette.accentBright;rimBot=palette.accent;
      sheen='#ffffff';sheenOp='0.78';
    }
    if(stateKind==='waiting'){rimTop='#ffd466';rimBot='#e39a19';}
    else if(stateKind==='error'){rimTop='#ff8f9e';rimBot='#d9475c';}

    const fillGrad=el('linearGradient',{id:'sp-fill',x1:'0',y1:String(oy-14),x2:'0',y2:String(oy+bh+14),gradientUnits:'userSpaceOnUse'});
    fillGrad.append(el('stop',{offset:'0%','stop-color':topFill}),el('stop',{offset:'100%','stop-color':botFill}));

    const rimGrad=el('linearGradient',{id:'sp-rim',x1:String(ox),y1:String(oy-10),x2:String(ox+bw),y2:String(oy+bh+10),gradientUnits:'userSpaceOnUse'});
    rimGrad.append(el('stop',{offset:'0%','stop-color':rimTop}),el('stop',{offset:'100%','stop-color':rimBot}));

    const sheenGrad=el('linearGradient',{id:'sp-sheen',x1:'0',y1:String(oy-6),x2:'0',y2:String(oy+bh*0.58),gradientUnits:'userSpaceOnUse'});
    sheenGrad.append(el('stop',{offset:'0%','stop-color':sheen,'stop-opacity':sheenOp}),el('stop',{offset:'100%','stop-color':sheen,'stop-opacity':'0'}));

    const slashGrad=el('linearGradient',{id:'sp-slash',x1:'0',y1:String(oy+6),x2:'0',y2:String(oy+bh-6),gradientUnits:'userSpaceOnUse'});
    slashGrad.append(el('stop',{offset:'0%','stop-color':rimTop}),el('stop',{offset:'100%','stop-color':rimBot}));

    defs.append(fillGrad,rimGrad,sheenGrad,slashGrad);
    return {defs,rimTop,rimBot,isDark,isSpot};
  }
  function sharpOutlinePath(x,y,w,h,r,tailBaseX,tailTipX,tailTipY,tailW,flip) {
    // Clockwise rounded rect with a smooth curved angled pointer tail along the bottom edge.
    const x1=x+w,y1=y+h;
    const tL=flip?Math.max(x+r+2,tailBaseX-tailW):Math.max(x+r+2,tailBaseX);
    const tR=flip?Math.min(x1-r-2,tailBaseX):Math.min(x1-r-2,tailBaseX+tailW);
    const midOutX=flip?tR+(tailTipX-tR)*0.22:tL+(tailTipX-tL)*0.22;
    const midInX=flip?tL+(tailTipX-tL)*0.48:tR+(tailTipX-tR)*0.48;
    return [
      `M${(x+r).toFixed(1)} ${y.toFixed(1)}`,
      `H${(x1-r).toFixed(1)}`,
      `Q${x1.toFixed(1)} ${y.toFixed(1)} ${x1.toFixed(1)} ${(y+r).toFixed(1)}`,
      `V${(y1-r).toFixed(1)}`,
      `Q${x1.toFixed(1)} ${y1.toFixed(1)} ${(x1-r).toFixed(1)} ${y1.toFixed(1)}`,
      `H${tR.toFixed(1)}`,
      `Q${(flip?midOutX:midInX).toFixed(1)} ${(y1+(tailTipY-y1)*0.56).toFixed(1)} ${tailTipX.toFixed(1)} ${tailTipY.toFixed(1)}`,
      `Q${(flip?midInX:midOutX).toFixed(1)} ${(y1+(tailTipY-y1)*0.60).toFixed(1)} ${tL.toFixed(1)} ${y1.toFixed(1)}`,
      `H${(x+r).toFixed(1)}`,
      `Q${x.toFixed(1)} ${y1.toFixed(1)} ${x.toFixed(1)} ${(y1-r).toFixed(1)}`,
      `V${(y+r).toFixed(1)}`,
      `Q${x.toFixed(1)} ${y.toFixed(1)} ${(x+r).toFixed(1)} ${y.toFixed(1)}`,
      'Z',
    ].join(' ');
  }
  function buildSharp(tw,th) {
    const padL=18,padR=14,padY=10;
    const bw=Math.max(70,tw+padL+padR);
    const bh=Math.max(36,th+padY*2);
    const r=Math.min(14,bh*0.36);
    const marginX=20,marginT=18,tailDrop=12,marginB=22;
    const ox=marginX,oy=marginT;
    const svgW=Math.ceil(bw+marginX*2);
    const svgH=Math.ceil(bh+marginT+tailDrop+marginB);
    const flip=side==='left';

    const tailW=11.5;
    const tailBaseX=flip?ox+bw-18:ox+18;
    const tailTipX=flip?ox+bw-10:ox+10;
    const tailTipY=oy+bh+tailDrop;

    const {defs,rimTop}=buildDefs(svgH,ox,oy,bw,bh);
    const d=sharpOutlinePath(ox,oy,bw,bh,r,tailBaseX,tailTipX,tailTipY,tailW,flip);

    const bodyGroup=el('g',{class:'cloud-body-group'});
    bodyGroup.append(el('path',{class:'glass-aura',d,fill:'none',stroke:rimTop,'stroke-width':'4.2',opacity:stageTone==='dark'?'0.20':'0.14','stroke-linejoin':'round'}));
    bodyGroup.append(el('path',{d,fill:'url(#sp-fill)',opacity:'0.95'}));
    // Crisp top glossy inner sheen stripe.
    bodyGroup.append(el('rect',{x:(ox+2).toFixed(1),y:(oy+1.5).toFixed(1),width:(bw-4).toFixed(1),height:Math.max(12,bh*0.48).toFixed(1),rx:Math.max(6,r-2).toFixed(1),fill:'url(#sp-sheen)'}));
    // Signature subtle slanted accent slash tucked on inner left edge (mirrors session capsule).
    const sx=ox+5.5,sy0=oy+8,sy1=oy+bh-8;
    bodyGroup.append(el('polygon',{
      points:`${(sx+1.6).toFixed(1)},${sy0.toFixed(1)} ${(sx+4.3).toFixed(1)},${sy0.toFixed(1)} ${(sx+2.7).toFixed(1)},${sy1.toFixed(1)} ${sx.toFixed(1)},${sy1.toFixed(1)}`,
      fill:'url(#sp-slash)',opacity:'0.88',
    }));
    // Razor-sharp gradient outer rim stroke.
    bodyGroup.append(el('path',{d,fill:'none',stroke:'url(#sp-rim)','stroke-width':'1.65','stroke-linejoin':'round'}));
    // Single restrained 4-point tactical diamond glimmer at upper far corner.
    const gx=flip?ox+4:ox+bw-3;
    const gy=oy+2;
    bodyGroup.append(el('path',{class:'bubble-spark',d:starPath(gx,gy,4.6),fill:stageTone==='dark'?palette.cta:rimTop}));

    svg.setAttribute('width',String(svgW));
    svg.setAttribute('height',String(svgH));
    svg.setAttribute('viewBox',`0 0 ${svgW} ${svgH}`);
    svg.replaceChildren(defs,bodyGroup);

    textEl.style.left=`${ox+padL-3}px`;
    textEl.style.top=`${oy+padY-1.5}px`;
    textEl.style.width=`${tw+6}px`;
    textEl.style.height=`${th+3}px`;
    return {width:svgW,height:svgH};
  }
  function buildCloudGeometry(tw,th,isSoft) {
    const padX=isSoft?17:16,padY=isSoft?10:9.5;
    const bw=tw+padX*2;
    const bh=th+padY*2;
    const cy=bh/2;
    const shapes=[];
    const capR=isSoft?Math.max(17.5,Math.min(26,bh*0.54)):Math.max(16,Math.min(24.5,bh*0.50));
    shapes.push({cx:capR*(isSoft?0.36:0.28),cy:cy+0.3,r:capR});
    shapes.push({cx:bw-capR*(isSoft?0.36:0.28),cy:cy+0.3,r:capR});

    if(bh>44) {
      shapes.push({cx:capR*0.22,cy:bh*0.30,r:capR*0.79});
      shapes.push({cx:capR*0.22,cy:bh*0.70,r:capR*0.79});
      shapes.push({cx:bw-capR*0.22,cy:bh*0.30,r:capR*0.79});
      shapes.push({cx:bw-capR*0.22,cy:bh*0.70,r:capR*0.79});
    }

    const span=Math.max(20,bw-capR*1.05);
    const topCount=Math.max(1,Math.min(isSoft?3:4,Math.round(span/(isSoft?45:39))));
    const topStep=span/topCount;
    for(let i=0;i<=topCount;i++) {
      const t=i/topCount;
      const cx=capR*0.525+t*span;
      const arch=Math.sin(t*Math.PI)*(isSoft?1.9:3.0);
      const wave=topCount>=2 && i%2===1?(isSoft?1.04:1.09):0.99;
      const r=Math.max(15.5,Math.min(isSoft?28.5:24,topStep*(isSoft?0.84:0.65)*wave));
      shapes.push({cx,cy:(isSoft?10.5:4.8)-arch,r});
    }

    const botCount=Math.max(1,Math.min(isSoft?3:4,Math.round(span/(isSoft?47:42))));
    const botStep=span/botCount;
    for(let i=0;i<=botCount;i++) {
      const t=i/botCount;
      const cx=capR*0.525+t*span;
      const dip=Math.sin(t*Math.PI)*(isSoft?1.3:1.7);
      const wave=botCount>=2 && i%2===0?(isSoft?1.03:1.04):0.98;
      const r=Math.max(14.5,Math.min(isSoft?27.5:22,botStep*(isSoft?0.82:0.60)*wave));
      shapes.push({cx,cy:bh-(isSoft?10.5:4.2)+dip,r});
    }

    let anchorBottom=bh;
    for(const c of shapes)if(c.cx<=bw*0.38)anchorBottom=Math.max(anchorBottom,c.cy+c.r);
    const rawTailA={cx:capR*0.42+6,cy:anchorBottom+7.2,r:4.2};
    const rawTailB={cx:capR*0.42-5,cy:anchorBottom+15.6,r:2.4};

    const strokePad=3.4;
    let minX=0,minY=0,maxX=bw,maxY=bh;
    for(const c of [...shapes,rawTailA,rawTailB]) {
      minX=Math.min(minX,c.cx-c.r-strokePad);
      minY=Math.min(minY,c.cy-c.r-strokePad);
      maxX=Math.max(maxX,c.cx+c.r+strokePad);
      maxY=Math.max(maxY,c.cy+c.r+strokePad);
    }
    const padL=22,padR=22,padT=18,padB=24;
    const ox=padL-minX,oy=padT-minY;
    const svgW=Math.ceil((maxX-minX)+padL+padR);
    const svgH=Math.ceil((maxY-minY)+padT+padB);
    const flip=side==='left';
    const mx=x=>flip?svgW-(ox+x):ox+x;

    const {defs,rimTop,rimBot,isDark}=buildDefs(svgH,ox,oy,bw,bh);
    const coreAttrs={x:ox.toFixed(1),y:oy.toFixed(1),width:bw,height:bh,rx:Math.round(bh/2),ry:Math.round(bh/2)};
    const appendUnion=target=>{
      target.append(el('rect',coreAttrs));
      for(const c of shapes)target.append(el('circle',{cx:(ox+c.cx).toFixed(1),cy:(oy+c.cy).toFixed(1),r:c.r.toFixed(1)}));
    };
    const clipPath=el('clipPath',{id:'sp-clip'});
    appendUnion(clipPath);
    defs.append(clipPath);
    const sheenGrad=defs.querySelector('#sp-sheen');
    if(sheenGrad){
      sheenGrad.setAttribute('y1',String(minY+oy));
      sheenGrad.setAttribute('y2',String(oy+bh*0.54));
    }

    const bodyGroup=el('g',{class:'cloud-body-group'});
    // Delicate outer luminous double-rim glow halo.
    const aura=el('g',{fill:'none',stroke:rimTop,'stroke-width':'5.4','stroke-linejoin':'round',opacity:isDark?'0.20':'0.14'});
    appendUnion(aura);
    // Razor-thin outer gradient outline stroke (painted underneath the seamless fill union).
    const rim=el('g',{fill:'url(#sp-rim)',stroke:'url(#sp-rim)','stroke-width':'3.2','stroke-linejoin':'round'});
    appendUnion(rim);
    // Unified opaque-children group with group opacity so translucent fill shows zero internal rings.
    const fillGroup=el('g',{fill:'url(#sp-fill)',opacity:'0.95'});
    appendUnion(fillGroup);
    // Smooth edge-hugging upper glass sheen clipped to the exact cloud union silhouette.
    bodyGroup.append(aura,rim,fillGroup);
    bodyGroup.append(el('rect',{
      x:'0',y:'0',width:String(svgW),height:String(Math.ceil(oy+bh*0.62)),
      fill:'url(#sp-sheen)','clip-path':'url(#sp-clip)',
    }));

    // Glossy glass pearl thought-dots with subtle highlight speck on the larger orb.
    const taX=mx(rawTailA.cx),taY=oy+rawTailA.cy;
    const tbX=mx(rawTailB.cx),tbY=oy+rawTailB.cy;
    const tailAGroup=el('g',{class:'tail-a'});
    tailAGroup.append(
      el('circle',{cx:taX.toFixed(1),cy:taY.toFixed(1),r:String(rawTailA.r),fill:'url(#sp-fill)',stroke:'url(#sp-rim)','stroke-width':'1.55',opacity:'0.96'}),
      el('circle',{cx:(taX-1.1).toFixed(1),cy:(taY-1.1).toFixed(1),r:'1.05',fill:'#ffffff',opacity:isDark?'0.58':'0.92'})
    );
    const tailB=el('circle',{class:'tail-dot tail-b',cx:tbX.toFixed(1),cy:tbY.toFixed(1),r:String(rawTailB.r),fill:'url(#sp-fill)',stroke:'url(#sp-rim)','stroke-width':'1.4',opacity:'0.95'});

    // Twinkling micro 4-point star sparkles echoing the acrylic concert/sky stage.
    const spFarX=mx(bw+capR*0.26);
    const spFarY=oy-capR*0.32;
    const spNearX=mx(-capR*0.32);
    const spNearY=oy+bh+capR*0.10;
    const sparks=el('g',{class:'spark-group'});
    sparks.append(el('path',{class:'bubble-spark s-a',d:starPath(spFarX,spFarY,isSoft?5.4:4.6),fill:palette.cta}));
    if(isSoft) {
      sparks.append(el('path',{class:'bubble-spark s-b',d:starPath(spNearX,spNearY,3.6),fill:isDark?palette.accentBright:rimBot}));
    }
    bodyGroup.append(sparks);

    svg.setAttribute('width',String(svgW));
    svg.setAttribute('height',String(svgH));
    svg.setAttribute('viewBox',`0 0 ${svgW} ${svgH}`);
    svg.replaceChildren(defs,tailB,tailAGroup,bodyGroup);

    textEl.style.left=`${ox+padX-4}px`;
    textEl.style.top=`${oy+padY-1.5}px`;
    textEl.style.width=`${tw+8}px`;
    textEl.style.height=`${th+3}px`;
    return {width:svgW,height:svgH};
  }
  function buildCloud(text,targetSide) {
    side=targetSide || side || 'right';
    currentText=text;
    document.documentElement.dataset.side=side;
    measureEl.textContent=text;
    const measured=measureEl.getBoundingClientRect();
    const tw=Math.max(38,Math.ceil(measured.width));
    const th=Math.max(18,Math.ceil(measured.height));
    textEl.textContent=text;
    if(bubbleStyle==='sharp')return buildSharp(tw,th);
    return buildCloudGeometry(tw,th,bubbleStyle==='soft');
  }
  function show(payload) {
    const text=(payload?.text || '').trim();
    if(!text)return;
    stateKind=payload.state || 'idle';
    document.documentElement.dataset.state=stateKind;
    const size=buildCloud(text,payload.side);
    window.toki.command({type:'speech-size',width:size.width,height:size.height}).catch(()=>{});
    stage.classList.remove('leaving','enter');
    void stage.offsetWidth;
    stage.classList.add('enter');
  }
  function hide() {
    if(!stage.classList.contains('enter'))return;
    stage.classList.remove('enter');
    stage.classList.add('leaving');
  }
  function applyTheme(value) {
    const root=document.documentElement;
    const theme=value.character?.theme || {};
    const preset=['sky','spotlight','pastel','beach','track','tactical','magical'].includes(theme.stagePreset)?theme.stagePreset:'sky';
    const pref=value.settings?.theme || 'system';
    const tone=pref==='light'?'light':pref==='dark'?'dark':(['spotlight','tactical','magical'].includes(preset)?'dark':'light');
    const nextStyle=['cloud','soft','sharp'].includes(value.character?.meta?.bubbleStyle)?value.character.meta.bubbleStyle:'cloud';
    const nextPalette={
      accent:theme.accent || '#1ea8e0',
      accentBright:theme.accentBright || '#49cbf8',
      cta:theme.cta || '#ffe042',
      secondary:theme.secondary || '#ff6fa4',
    };
    const changed=preset!==stagePreset || tone!==stageTone || nextStyle!==bubbleStyle || JSON.stringify(nextPalette)!==JSON.stringify(palette);
    stagePreset=preset;stageTone=tone;bubbleStyle=nextStyle;palette=nextPalette;
    root.dataset.theme=value.theme || tone;
    root.dataset.stagePreset=preset;
    root.dataset.stageTone=tone;
    root.dataset.bubbleStyle=bubbleStyle;
    root.dataset.reducedMotion=String(!!value.settings?.reducedMotion);
    if(changed && currentText) {
      const size=buildCloud(currentText,side);
      window.toki.command({type:'speech-size',width:size.width,height:size.height}).catch(()=>{});
    }
  }
  window.toki.onStatus(value=>{
    applyTheme(value);
    if(value.speechSide && value.speechSide!==side && currentText)buildCloud(currentText,value.speechSide);
  });
  window.toki.onAction(action=>{
    if(action.type==='speech-show')show(action);
    if(action.type==='speech-hide')hide();
    if(action.type==='speech-side' && action.side && action.side!==side && currentText)buildCloud(currentText,action.side);
  });
  window.toki.get().then(value=>{
    applyTheme(value);
    if(value.speechSide)document.documentElement.dataset.side=value.speechSide;
    if(value.pendingSpeech)show({...value.pendingSpeech,side:value.speechSide || 'right'});
  });
})();
