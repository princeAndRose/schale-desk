'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {after}=require('node:test');

// Registry tests only exercise paths and manifest data. Never put placeholders
// into the application. The real GLB checks live in scripts/verify-character.cjs.
const root=path.resolve(__dirname,'..');
const ids=['toki','hina-dress'];
const hasModels=id=>fs.existsSync(path.join(root,'characters',id,'models'));
function packFixture() {
  // Keep two-pack tests deterministic even in a checkout with other local students.
  const packs=fs.readdirSync(path.join(root,'characters'),{withFileTypes:true}).filter(entry=>entry.isDirectory());
  if(ids.every(hasModels) && packs.every(entry=>ids.includes(entry.name)))return root;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'schale-manifests-'));
  after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  for(const id of ids) {
    const src=path.join(root,'characters',id),dir=path.join(tmp,'characters',id);
    fs.mkdirSync(dir,{recursive:true});
    for(const file of ['character.json','dialogue.json'])fs.copyFileSync(path.join(src,file),path.join(dir,file));
    if(hasModels(id))fs.cpSync(path.join(src,'models'),path.join(dir,'models'),{recursive:true});
    else {
      fs.mkdirSync(path.join(dir,'models'));
      const files=id==='toki'?['toki.glb','toki-cafe.glb']:['hina-dress.glb'];
      for(const file of files)fs.writeFileSync(path.join(dir,'models',file),'');
    }
  }
  return tmp;
}
module.exports=packFixture();
