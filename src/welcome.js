'use strict';
const feedback=document.getElementById('feedback');
function update(status,scanned=false) {
  document.documentElement.dataset.theme=status.theme;
  if(status.characterErrors?.length) {
    feedback.textContent='请检查角色包文件。'+status.characterErrors.join('\n');
  } else if(scanned && !status.character) {
    feedback.textContent='还没找到可用角色包。请检查目录层级和模型文件，再刷新。';
  }
}
function showError(error) { feedback.textContent=error.message; }
document.getElementById('import-students').addEventListener('click',async e=>{
  const button=e.currentTarget;button.disabled=true;
  try {
    const result=await window.toki.command({type:'import-students'});
    if(result)feedback.textContent=result.errors.join('\n');
  }catch(error){showError(error);}
  finally{button.disabled=false;}
});
document.getElementById('open-chars-dir').addEventListener('click',()=>{
  window.toki.command({type:'open-characters-dir'}).catch(showError);
});
document.getElementById('reload-chars').addEventListener('click',()=>{
  window.toki.command({type:'reload-characters'}).then(status=>update(status,true)).catch(showError);
});
window.toki.get().then(status=>update(status)).catch(showError);
