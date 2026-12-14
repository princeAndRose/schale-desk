'use strict';

// Original triangular flag and one rotation track, no extracted assets.
function fixtureGlb(edit=()=>{}) {
  const data=new Float32Array([-.28,0,0,.28,.1,0,0,.94,0, 0,1, 0,0,0,1, 0,.6,0,.8,
    0,0,1, 0,0,1, 0,0,1, 0,0,0]);
  new Uint32Array(data.buffer,112,3).set([0,1,2]);
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:'root',children:[1,2,3,4]},{name:'Test_Body',mesh:0},
      {name:'Bip001 Head',translation:[0,.75,0]},{name:'Bip001 R Foot'},{name:'Bip001 L Foot'}],
    meshes:[{name:'Test_Body',primitives:[{attributes:{POSITION:0,NORMAL:3},indices:4,material:0}]}],
    materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,.45,.2,1]}}],
    buffers:[{byteLength:data.byteLength}],
    bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:8},{buffer:0,byteOffset:44,byteLength:32},
      {buffer:0,byteOffset:76,byteLength:36},{buffer:0,byteOffset:112,byteLength:12}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-.28,0,0],max:[.28,.94,0]},
      {bufferView:1,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1]},
      {bufferView:2,componentType:5126,count:2,type:'VEC4'},
      {bufferView:3,componentType:5126,count:3,type:'VEC3'},
      {bufferView:4,componentType:5125,count:3,type:'SCALAR'}],
    animations:['Cafe_Idle','Cafe_Reaction','Normal_Idle01','Formation_Pickup'].map(name=>({
      name,channels:[{sampler:0,target:{node:1,path:'rotation'}}],samplers:[{input:1,output:2,interpolation:'LINEAR'}],
    })),
  };
  edit(doc);
  const json=Buffer.from(JSON.stringify(doc));
  const n=(json.length+3)&~3;
  const bytes=Buffer.alloc(28+n+data.byteLength,32);
  [0x46546c67,2,bytes.length,n,0x4e4f534a].forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
  json.copy(bytes,20);bytes.writeUInt32LE(data.byteLength,20+n);bytes.writeUInt32LE(0x004e4942,24+n);
  Buffer.from(data.buffer).copy(bytes,28+n);
  return bytes;
}
module.exports=fixtureGlb;
