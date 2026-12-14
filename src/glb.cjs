'use strict';
const fs = require('node:fs');

// Reject dangling geometry / clip references before a local pack is installed.
// Rendering and the final interpretation of skinning stay with Babylon.
function validateReferences(doc) {
  const index=(array,n)=>Number.isSafeInteger(n) && n>=0 && n<array.length && !!array[n];
  const views=doc.bufferViews, data=doc.accessors;
  if(!Array.isArray(views) || !Array.isArray(data) || !Array.isArray(doc.meshes) ||
      views.some(v=>v.buffer!==0 || !Number.isSafeInteger(v.byteLength) || v.byteLength<1 ||
        !Number.isSafeInteger(v.byteOffset??0) || v.byteOffset<0 || (v.byteOffset??0)+v.byteLength>doc.buffers[0].byteLength) ||
      data.some(a=>!Number.isSafeInteger(a.count) || a.count<1 || (a.bufferView!=null && !index(views,a.bufferView))) ||
      doc.images?.some(i=>!index(views,i.bufferView)) ||
      doc.meshes.some(m=>!Array.isArray(m.primitives) || !m.primitives.length ||
        m.primitives.some(p=>!index(data,p.attributes?.POSITION) || (p.indices!=null && !index(data,p.indices)))) ||
      doc.nodes.some(n=>n.mesh!=null && !index(doc.meshes,n.mesh)))throw new Error('模型中的网格或贴图数据不完整');
  for(const clip of doc.animations || []) {
    if(!Array.isArray(clip.channels) || !clip.channels.length || !Array.isArray(clip.samplers) ||
        clip.channels.some(c=>!index(clip.samplers,c.sampler) || !index(doc.nodes,c.target?.node)) ||
        clip.samplers.some(s=>!index(data,s.input) || data[s.input].type!=='SCALAR' || !index(data,s.output))) {
      throw new Error('模型中的动作轨道不完整');
    }
  }
}

// Read just the JSON chunk. Never resolve an external URI from a dropped file.
function readGlb(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size < 32 || stat.size > 128*1024*1024) throw new Error('需要不超过 128 MB 的独立 GLB 文件');
  const fd = fs.openSync(file,'r');
  try {
    const read = (offset,len) => {
      const buf = Buffer.alloc(len);
      if (fs.readSync(fd,buf,0,len,offset) !== len) throw new Error('模型文件不完整');
      return buf;
    };
    const h=read(0,20), size=h.readUInt32LE(12);
    if (h.toString('ascii',0,4)!=='glTF' || h.readUInt32LE(4)!==2 || h.readUInt32LE(8)!==stat.size ||
        h.toString('ascii',16)!=='JSON' || size%4 || size>16*1024*1024 || size+28>=stat.size) throw new Error('需要完整的 GLB 2.0 文件');
    const bin=read(20+size,8);
    const doc=JSON.parse(read(20,size).toString('utf8'));
    if (bin.readUInt32LE(4)!==0x004e4942 || bin.readUInt32LE(0)+28+size!==stat.size ||
        doc.asset?.version!=='2.0' || doc.buffers?.length!==1 || !Number.isSafeInteger(doc.buffers[0]?.byteLength) ||
        doc.buffers[0].byteLength<1 ||
        doc.buffers[0].byteLength>bin.readUInt32LE(0) || !doc.meshes?.length ||
        !Array.isArray(doc.nodes) || !doc.nodes.some(n=>doc.meshes[n.mesh]?.primitives?.length) ||
        [...doc.buffers,...(doc.images||[])].some(x=>x.uri!==undefined)) {
      throw new Error('模型需包含网格并内嵌所有资源');
    }
    validateReferences(doc);
    return doc;
  } finally { fs.closeSync(fd); }
}
module.exports={readGlb};
