'use strict';
(() => {
  const SVG_NS='http://www.w3.org/2000/svg';
  const ribbon=document.getElementById('ribbon');
  const band=document.querySelector('.band');
  const accentBar=document.querySelector('.accent-bar');
  const haloMark=document.querySelector('.halo-mark');
  const codeEl=document.getElementById('code');
  const titleEl=document.getElementById('title');

  function applyTheme(theme) {
    if(!theme)return;
    if(Array.isArray(theme.cutinBg) && theme.cutinBg.length===3) {
      band.style.background=`linear-gradient(92deg,transparent 0%,${theme.cutinBg[0]} 14%,${theme.cutinBg[1]} 56%,${theme.cutinBg[2]} 86%,transparent 100%)`;
    }
    if(theme.cta) {
      accentBar.style.background=`linear-gradient(90deg,transparent,${theme.cta} 18%,${theme.cta} 82%,transparent)`;
      codeEl.style.background=theme.cta;
    }
    if(theme.ctaInk)codeEl.style.color=theme.ctaInk;
    if(theme.haloColor)haloMark.style.color=theme.haloColor;
    if(Array.isArray(theme.haloShapes) && theme.haloShapes.length) {
      haloMark.replaceChildren();
      for(const shape of theme.haloShapes) {
        const node=document.createElementNS(SVG_NS,shape.tag);
        for(const [k,v] of Object.entries(shape.attrs || {}))node.setAttribute(k,String(v));
        haloMark.append(node);
      }
    }
  }
  function play(payload) {
    if(!payload?.title)return;
    applyTheme(payload.theme);
    codeEl.textContent=payload.code || 'EX SKILL';
    titleEl.textContent=payload.title;
    ribbon.classList.remove('play');
    void ribbon.offsetWidth;
    ribbon.classList.add('play');
  }
  window.toki.onAction(action=>{if(action.type==='cutin-play')play(action);});
  window.toki.onStatus(value=>{if(value.character?.theme)applyTheme(value.character.theme);});
  window.toki.get().then(value=>{
    if(value.character?.theme)applyTheme(value.character.theme);
    if(value.pendingCutin)play(value.pendingCutin);
  });
})();
