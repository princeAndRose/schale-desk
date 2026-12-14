'use strict';
const fs = require('node:fs/promises');
const {cleanString} = require('./state.cjs');
const SAFE_ID = /^[A-Za-z0-9._:-]{1,160}$/;
function threadURL(sessionId) {
  if (typeof sessionId !== 'string' || !SAFE_ID.test(sessionId)) return null;
  return `codex://threads/${encodeURIComponent(sessionId)}`;
}
function displayTitle(session, index, strict=false) {
  if (strict) return `${session.agent} · ${session.sessionId.slice(0,8)}`;
  return (session.agent === 'codex' && index?.get(session.sessionId)?.title) ||
    session.titleHint || session.project || `${session.agent} · ${session.sessionId.slice(0,8)}`;
}
class TitleIndex {
  constructor(file) {
    this.file=file;
    this.entries=new Map();
    this.offset=0;
    this.signature='';
    this.lastChecked=0;
    this.pending=null;
    this.partial='';
  }
  clear() {
    this.entries.clear(); this.offset=0; this.signature=''; this.partial='';
  }
  async refresh(force=false) {
    if (!this.file || this.pending || (!force && Date.now()-this.lastChecked<5000)) return;
    this.lastChecked=Date.now();
    this.pending=this.read().catch(()=>{}).finally(()=>{this.pending=null;});
    await this.pending;
  }
  async read() {
    const stat=await fs.stat(this.file);
    const signature=`${stat.ino}:${stat.mtimeMs}:${stat.size}`;
    if (signature === this.signature) return;
    const reset = !this.signature || this.signature.split(':')[0] !== String(stat.ino) || stat.size<=this.offset;
    let start=reset ? Math.max(0,stat.size-8*1024*1024) : this.offset;
    if (reset) {this.entries.clear();this.partial='';}
    // Bound work even if a previously idle index grew unexpectedly large.
    if (stat.size-start>8*1024*1024) {start=stat.size-8*1024*1024;this.partial='';}
    const handle=await fs.open(this.file,'r');
    let bytes;
    try {
      const buffer=Buffer.alloc(stat.size-start);
      const result=await handle.read(buffer,0,buffer.length,start);
      bytes=buffer.subarray(0,result.bytesRead);
    } finally {await handle.close();}
    let text=this.partial+bytes.toString('utf8');
    if (reset && start>0) text=text.slice(text.indexOf('\n')+1);
    const lines=text.split('\n');
    this.partial=lines.pop().slice(-8192);
    for (const line of lines) {
      try {
        const record=JSON.parse(line);
        const id=cleanString(record.id);
        const title=cleanString(record.thread_name,60);
        if (!SAFE_ID.test(id) || !title) continue;
        this.entries.delete(id);
        this.entries.set(id,{sessionId:id,agent:'codex',title,updatedAt:Date.parse(record.updated_at)||0,recent:true});
        if (this.entries.size>512) this.entries.delete(this.entries.keys().next().value);
      } catch {}
    }
    this.offset=stat.size;this.signature=signature;
  }
  recent() {return [...this.entries.values()].sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,3);}
}
module.exports={TitleIndex,displayTitle,threadURL};
