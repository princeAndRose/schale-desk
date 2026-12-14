'use strict';
// Model coordinates use a standing character height of one. All geometry here
// is original. Bake each rigid part into a single vertex-coloured draw call.
window.SchaleFurnitureView = (() => {
  const B=BABYLON, V=B.Vector3, M=B.MeshBuilder;
  const pi=Math.PI, gold='#ecb960', lightGold='#ffe4a0', ivory='#fff6e7', ink='#211c39', plum='#4b345b';
  function workshop(scene,root) {
    const mat=new B.StandardMaterial('furniture-porcelain',scene);
    mat.specularColor=new B.Color3(.13,.1,.14);
    mat.emissiveColor=new B.Color3(.075,.06,.085);
    const batch=[];
    function add(mesh,c,x,y,z) {
      mesh.position.set(x,y,z);
      const rgb=B.Color3.FromHexString(c);
      const color=new Float32Array(mesh.getTotalVertices()*4);
      for(let i=0;i<color.length;i+=4)color.set([rgb.r,rgb.g,rgb.b,1],i);
      mesh.setVerticesData(B.VertexBuffer.ColorKind,color);
      batch.push(mesh);return mesh;
    }
    const box=(c,x,y,z,w,h,d)=>add(M.CreateBox('inlay',{width:w,height:h,depth:d},scene),c,x,y,z);
    const bead=(c,x,y,z,w,h=w,d=w)=>add(M.CreateSphere('bead',{diameterX:w,diameterY:h,diameterZ:d,segments:8},scene),c,x,y,z);
    const post=(c,x,y,z,h,top,bottom=top)=>add(M.CreateCylinder('post',{height:h,diameterTop:top,diameterBottom:bottom,tessellation:20},scene),c,x,y,z);
    const ring=(c,x,y,z,d,t)=>add(M.CreateTorus('ring',{diameter:d,thickness:t,tessellation:24},scene),c,x,y,z);
    function wire(c,path,r) {
      return add(M.CreateTube('fillet',{path:path.map(v=>new V(...v)),radius:r,tessellation:8,cap:B.Mesh.CAP_ALL},scene),c,0,0,0);
    }
    function join(name) {
      const mesh=B.Mesh.MergeMeshes(batch.splice(0),true,true);
      mesh.name=name; mesh.material=mat;mesh.parent=root;mesh.isPickable=true;
      return mesh;
    }
    return {box,bead,post,ring,wire,join,mat,
      ribbon:(c,pathArray)=>add(M.CreateRibbon('veneer',{pathArray,sideOrientation:B.Mesh.DOUBLESIDE},scene),c,0,0,0)};
  }
  function piano(w) {
    const {box,post,bead,wire,join,ribbon}=w;
    // Bent rim, hinged lid, harp and strings.
    const shape=[[.148,-.336,.336],[.02,-.297,.336],[-.09,-.175,.333],[-.21,-.138,.325],
      [-.31,-.12,.287],[-.37,-.075,.228],[-.4,.004,.153],[-.404,.06,.1]];
    const strip=(y,tilt=0)=>[1,2].map(i=>shape.map(row=>new V(row[i],y+(.336-row[i])*tilt,row[0])));
    const bottom=strip(.326),rim=strip(.437),lid=strip(.462,.37),cap=strip(.481,.37);
    for(const edge of [...lid,...cap])edge[0].z=.056;
    ribbon(ink,bottom); ribbon('#b26947',strip(.41));ribbon(ink,lid);ribbon('#403554',cap);
    for(const i of [0,1]) {
      ribbon(plum,[bottom[i],rim[i]]);ribbon(ink,[lid[i],cap[i]]);
      for(const part of [rim,bottom,lid])wire(gold,part[i].map(v=>v.asArray()),.006);
    }
    for(const [a,b,c] of [[bottom,rim,ink],[lid,cap,plum]]) {
      ribbon(c,[[a[0][0],a[1][0]],[b[0][0],b[1][0]]]);
      wire(lightGold,[b[0][0].asArray(),b[1][0].asArray()],.005);
    }
    for(let i=0;i<19;i++) {
      const x=-.238+i*.028;
      wire(lightGold,[[x,.415,.115],[x*.47+.054,.415,-.3]],.0019);
    }
    wire(gold,[[-.11,.412,.02],[-.29,.69,.02]],.009);
    for(const [x,z] of [[-.275,.19],[.275,.19],[.105,-.31]]) {
      post(ink,x,.202,z,.29,.068,.038);
      post(gold,x,.064,z,.058,.043,.032);
      bead(ink,x,.026,z,.048);post(lightGold,x,.303,z,.02,.075);
    }
    for(const x of [-.027,.027])post(plum,x,.19,.102,.24,.018);
    box(ink,0,.067,.111,.127,.026,.043);
    for(const x of [-.037,0,.037])box(gold,x,.052,.151,.023,.011,.082);
    box(ink,0,.359,.216,.671,.058,.15);
    box(gold,0,.358,.293,.671,.007,.004);
    for(const x of [-.314,.314])box(plum,x,.409,.206,.044,.075,.16);
    box(plum,0,.452,.14,.585,.068,.032);
    box(gold,0,.477,.159,.577,.005,.006);
    // A folded open score with staves and printed notes.
    for(const side of [-1,1]) {
      box(ink,side*.074,.537,.133,.156,.107,.015).rotation.x=-.16;
      box(ivory,side*.073,.54,.147,.139,.102,.008).rotation.x=-.16;
      for(let k=0;k<6;k++) {
        const y=.512+Math.floor(k/3)*.042+(k%3)*.008;
        box('#937488',side*.073,y,.154-(y-.54)*.16,.117,.002,.002);
        bead(ink,side*(.029+((k*7)%6)*.016),y,.155-(y-.54)*.16,.009,.006,.004);
      }
    }
    for(let i=0;i<28;i++) {
      const x=(i-13.5)*.0205;
      if(![5,11,16,20,24].includes(i))box(ivory,x,.396,.223,.0196,.021,.12);
      if([0,1,3,4,5].includes(i%7))box(ink,x+.01025,.412,.2,.012,.025,.075);
    }
    join('piano-case');
    const keys=[5,11,16,20,24].map(i=>{box(ivory,(i-13.5)*.0205,.396,.223,.0196,.021,.12);return join('key');});
    const notes=[0,1,2].map(()=>{
      for(const x of [-.026,.026]){
        bead(lightGold,x,0,0,.039,.026,.015).rotation.z=.32;
        box(gold,x-.015,.036,0,.007,.074,.009);
      }
      box(lightGold,-.015,.071,0,.058,.014,.01);return join('eighth-notes');
    });
    return t=>{
      for(const [i,key] of keys.entries()){
        const pulse=t>=0 && t<3.8?Math.max(0,Math.sin(t*9-i*1.45)):0;
        key.position.y=-.013*pulse;
      }
      notes.forEach((n,i)=>{
        const p=(t-i*.46)/2.4;
        n.setEnabled(p>0 && p<1);
        if(n.isEnabled()){
          n.position.set(-.22+i*.17+.04*Math.sin(p*6),.56+p*.38,.22);
          n.rotation.z=Math.sin(p*4+i)*.3;n.scaling.setAll(Math.sin(pi*p)**.6);
        }
      });
    };
  }
  function cart(w) {
    const {post,box,bead,ring,wire,join}=w;
    const blue='#3183a6',teal='#77d5de',berry='#e65172';
    for(const x of [-.225,.225])for(const z of [-.115,.115]) {
      post(gold,x,.316,z,.437,.016);
      bead(lightGold,x,.54,z,.038);
      ring(ink,x,.056,z,.088,.022).rotation.x=pi/2;
      post(gold,x,.056,z,.029,.065).rotation.x=pi/2;
      bead(ivory,x,.056,z,.027);
    }
    for(const y of [.146,.475]) {
      box(blue,0,y,0,.499,.051,.276);
      box(gold,0,y+.014,0,.502,.008,.279);
      box(ivory,0,y+.03,0,.49,.012,.265);
      for(const z of [-.116,.116])box(gold,0,y+.051,z,.458,.009,.01);
    }
    wire(gold,[[.225,.46,-.116],[.302,.554,-.116],[.302,.554,.116],[.225,.46,.116]],.011);
    wire(teal,[[.302,.554,-.092],[.302,.554,.092]],.016);
    // Cake stand, cherry sponge and stacked macarons.
    post(teal,.09,.202,0,.04,.043,.107);post(ivory,.09,.226,0,.014,.20);
    for(let j=0;j<5;j++)post([gold,ivory,berry,ivory,'#f3be80'][j],.09,.244+.016*j,0,.016,.156);
    bead(ivory,.09,.32,0,.16,.033,.16);
    for(let j=0;j<3;j++)bead(berry,.09+.04*Math.sin(j*2.1),.34,.04*Math.cos(j*2.1),.041,.05,.041);
    for(let j=0;j<3;j++){
      const y=.204+.049*j,c=[teal,'#f5a6c0','#b89bdd'][j];
      bead(c,-.118,y,0,.112,.054,.106);post(ivory,-.118,y,0,.01,.112);
    }
    post(ivory,-.115,.52,.02,.017,.165);ring(gold,-.115,.53,.02,.132,.004);
    post(blue,-.115,.563,.02,.068,.101,.06);
    ring(lightGold,-.115,.597,.02,.101,.006);
    ring(gold,-.17,.569,.02,.045,.011).rotation.x=pi/2;
    post('#a04d23',-.115,.595,.02,.003,.091);
    join('trolley');
    // Kettle pivot at the centre of the pot.
    bead(ivory,0,0,0,.176,.147,.168);
    ring(gold,0,.01,0,.172,.009);
    post(teal,0,.064,0,.026,.094,.128);bead(gold,0,.088,0,.032);
    ring(blue,.092,.01,0,.11,.021).rotation.x=pi/2;
    wire(ivory,[[-.058,-.018,0],[-.104,.01,0],[-.133,.059,0],[-.155,.06,0]],.017);
    bead(gold,-.155,.06,0,.022,.032,.038);
    const pot=join('porcelain');
    post('#e6a14a',0,-.5,0,1,.007);const pour=join('tea');
    const steam=[-1,0,1].map(i=>{
      wire('#fff4da',[[0,0,0],[.013,.022,.002],[-.005,.051,0],[.008,.074,0]],.004);
      return join('steam');
    });
    return t=>{
      const lift=t<0?0:Math.max(0,Math.min(1,t/.75,(3.4-t)/.8));
      const tilt=t<0?0:Math.max(0,Math.min(1,(t-.62)/.41,(2.66-t)/.42));
      pot.position.set(.091-.07*lift,.586+.174*lift,.02);
      pot.rotation.z=tilt*.76;
      const tipX=pot.position.x-.155*Math.cos(pot.rotation.z)-.06*Math.sin(pot.rotation.z);
      const tipY=pot.position.y-.155*Math.sin(pot.rotation.z)+.06*Math.cos(pot.rotation.z);
      pour.setEnabled(tilt>.76);
      pour.position.set(tipX,tipY,.02);pour.scaling.y=Math.max(.001,tipY-.595);
      steam.forEach((s,i)=>{
        const p=(t-1.85-i*.22)/1.72;
        s.setEnabled(p>0 && p<1);
        if(s.isEnabled()){
          s.position.set(-.12+(i-1)*.028,.603+p*.132,.022);
          s.scaling.setAll(Math.sin(pi*p)*.96);
        }
      });
    };
  }

  // Only one instance can own scene objects. A late GLB cannot reattach
  // itself after a switch, registry reload, or dismissal.
  class FurnitureView {
    constructor(scene,shadow,changed,failed) {
      this.scene=scene;this.shadow=shadow;this.changed=changed;this.failed=failed;
      this.generation=0;this.key='';this.entry=null;this.pending=null;
    }
    clear() {
      this.generation++;this.key='';this.pending=null;
      const e=this.entry;this.entry=null;
      if(!e)return;
      if(e.container){
        // Babylon checks the asset hierarchy on entry and exit. Keep our
        // scene-only placement node outside that hierarchy during both.
        for(const node of e.container.rootNodes)if(node.parent===e.root)node.parent=null;
        e.container.removeAllFromScene();e.container.dispose();
      }
      e.root.dispose();e.mat?.dispose();
    }
    show(pack,pref) {
      const p=pref.prop, key=pack.meta.id+'/'+p.id+'/'+pref.side;
      if(this.key===key)return;
      this.clear();this.key=key;
      const gen=this.generation;
      const attach=container=>{
        if(gen!==this.generation){container?.dispose();return;}
        const root=new B.TransformNode('furniture-'+p.id,this.scene);
        const e=this.entry={root,container,prop:p,side:pref.side,elapsed:-1,progress:0};
        if(container) {
          for(const group of container.animationGroups)group.stop(true);
          for(const light of container.lights)light.setEnabled(false);
          for(const mesh of container.meshes)mesh.isPickable=true;
          e.clip=container.animationGroups.find(a=>a.name===p.propClip);
          container.addAllToScene();
          for(const node of container.rootNodes)node.parent=root;
        } else {
          const w=workshop(this.scene,root);e.mat=w.mat;
          e.animate=(p.builtin==='piano'?piano:cart)(w);
          e.animate(-1);
        }
        const box=root.getHierarchyBoundingVectors(true);
        const size=box.max.subtract(box.min);
        e.scale=(p.scale ?? 1)*(container?.meshes?.length ? .75/Math.max(.001,size.x,size.y,size.z) : 1);
        e.offset=container ? new V(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2).scaleInPlace(e.scale) : V.Zero();
        e.width=container?Math.max(size.x,size.z)*e.scale:.8*e.scale;
        e.height=container?size.y*e.scale:e.scale;
        if(!Number.isFinite(size.length()) || size.length()<.001)throw new Error('Invalid furniture bounds');
        if(!container){
          e.shadow=this.shadow.clone('furniture-shadow',root);
          e.shadow.position.set(0,.002,0);e.shadow.scaling.set(.93,1,.9);
        }
        this.changed();
        if(this.pending)this.trigger(this.pending);
      };
      const fail=()=>{
        if(gen!==this.generation)return;
        this.clear();this.key=key;this.failed(p.label);
      };
      if(!p.file) {
        try {attach(null);}catch(error){fail();console.warn('Furniture',error);}
      } else {
        const split=p.file.lastIndexOf('/')+1;
        B.SceneLoader.LoadAssetContainerAsync('toki-char://'+pack.meta.id+'/'+p.file.slice(0,split),
          p.file.slice(split),this.scene).then(attach).catch(fail);
      }
    }
    trigger(onStart) {
      const e=this.entry;
      if(!e){this.pending=onStart;return;}
      this.pending=null;
      e.elapsed=0;
      if(e.clip){e.clip.stop(true);e.clip.start(false);}
      onStart();
    }
    layout(x,y,z,h,instant) {
      const e=this.entry;if(!e)return null;
      const side=e.side==='left'?1:-1;
      const [dx,dy,dz]=e.prop.anchorOffset || [0,0,0];
      const cx=x+side*h*(.26+e.width/2+dx),cz=z+h*(dz-.055);
      e.h=h;e.root.rotation.y=e.container?0:-side*.34;
      e.root.position.set(cx+h*e.offset.x,y+h*(dy+e.offset.y),cz+h*e.offset.z);
      if(instant)e.progress=1;
      this.scale();
      return {x:cx,z:cz,r:h*e.width*.57,top:y+h*(dy+e.height),bottom:y+h*dy};
    }
    scale() {
      const e=this.entry;
      e.root.scaling.setAll(e.h*e.scale*Math.max(.001,1-(1-e.progress)**3));
    }
    tick(dt,paused,reduced) {
      const e=this.entry;if(!e)return false;
      const freeze=paused||reduced;
      if(e.shadow)e.shadow.setEnabled(this.shadow.isEnabled());
      if(reduced && e.elapsed>=0){e.elapsed=-1;e.animate?.(-1);e.clip?.reset();}
      if(e.clip?.isStarted && e.frozen!==freeze){
        if(freeze)e.clip.pause();else if(e.frozen)e.clip.play(false);
        e.frozen=freeze;
      }
      if(e.progress<1){e.progress=freeze?1:Math.min(1,e.progress+dt/.32);this.scale();return true;}
      if(e.elapsed<0 || freeze)return false;
      e.elapsed+=dt;
      if(e.elapsed>4.2)e.elapsed=-1;
      e.animate?.(e.elapsed);return true;
    }
    hit(point) {
      const root=this.entry?.root;
      return !!(root && point && this.scene.pick(point.x,point.y,
        m=>m.isPickable && m.isEnabled() && m.isVisible && m.isDescendantOf(root),true)?.hit);
    }
  }
  return FurnitureView;
})();
