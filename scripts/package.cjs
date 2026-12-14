const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {packager}=require('@electron/packager');
const root=path.resolve(__dirname,'..');
const pkg=require('../package.json');
async function packageApp({localPacks=false,version=pkg.version,outDir}={}) {
  if(process.platform==='darwin') {
    const helper=path.join(root,'assets','foreground-monitor');
    execFileSync('/usr/bin/xcrun',['swiftc',path.join(root,'scripts','foreground.swift'),'-O','-framework','AppKit','-o',helper]);
    execFileSync('/usr/bin/codesign',['--force','--sign','-',helper]);
  }
  const stage=fs.mkdtempSync(path.join(os.tmpdir(),'toki-package-'));
  try {
    // Never ship ignored character files just because this checkout has private packs.
    for(const name of ['src','assets','scripts','characters']) {
      fs.cpSync(path.join(root,name),path.join(stage,name),{recursive:true,filter:file=>{
        const rel=path.relative(root,file).split(path.sep).join('/');
        if(path.basename(file).startsWith('.') || fs.lstatSync(file).isSymbolicLink())return false;
        if(!rel.includes('/'))return true;
        if(name==='characters')return localPacks || rel==='characters/character.schema.json' ||
          /^characters\/(toki|hina-dress)(\/(character|dialogue)\.json)?$/.test(rel);
        if(name==='assets')return /^assets\/(app-icon\.(svg|png)|app\.icns|tray\.png|foreground-monitor)$/.test(rel);
        if(name==='scripts')return rel==='scripts/hook-relay.py';
        return /^src\/[\w-]+\.(cjs|js|html|css)$/.test(rel);
      }});
    }
    const runtimePackage={...pkg,version};delete runtimePackage.dependencies;delete runtimePackage.devDependencies;
    fs.writeFileSync(path.join(stage,'package.json'),JSON.stringify(runtimePackage,null,2));
    for(const [name,file] of [['babylonjs','babylon.js'],['babylonjs-loaders','babylonjs.loaders.js']]) {
      const target=path.join(stage,'node_modules',name);fs.mkdirSync(target,{recursive:true});
      fs.copyFileSync(path.join(root,'node_modules',name,file),path.join(target,file));
      for(const extra of ['license.md','LICENSE','package.json'])if(fs.existsSync(path.join(root,'node_modules',name,extra)))fs.copyFileSync(path.join(root,'node_modules',name,extra),path.join(target,extra));
    }
    for(const name of ['THIRD_PARTY.md','LICENSE','README.md'])fs.copyFileSync(path.join(root,name),path.join(stage,name));
    const output=await packager({dir:stage,out:outDir || path.resolve(root,'..',localPacks?'macOS-local':'macOS'),
      name:'SCHALE Desk',platform:'darwin',arch:'arm64',electronVersion:pkg.devDependencies.electron,
      appBundleId:'local.schale.desk',appCategoryType:'public.app-category.entertainment',
      icon:path.join(root,'assets','app.icns'),asar:{unpack:'**/assets/foreground-monitor'},prune:false,overwrite:true,
      extendInfo:{NSHumanReadableCopyright:'SCHALE Desk · Local desktop companion'}});
    if(process.platform==='darwin')for(const directory of output) {
      const bundle=path.join(directory,'SCHALE Desk.app');
      if(!fs.existsSync(path.join(bundle,'Contents','Resources','app.asar.unpacked','assets','foreground-monitor')))
        throw new Error('Foreground helper must be executable outside app.asar');
      execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',bundle],{stdio:'inherit'});
      execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',bundle],{stdio:'inherit'});
    }
    return output;
  } finally {fs.rmSync(stage,{recursive:true,force:true});}
}
module.exports={packageApp};
if(require.main===module) {
  const outDir=process.env.SCHALE_PACKAGE_OUT?path.resolve(process.env.SCHALE_PACKAGE_OUT):undefined;
  packageApp({localPacks:process.argv.includes('--local-packs'),outDir})
    .then(output=>console.log(output.join('\n')))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
