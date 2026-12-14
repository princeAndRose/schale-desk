'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {StringDecoder}=require('node:string_decoder');
const {normalizeEvent} = require('./state.cjs');

function defaultSocket() { return `/tmp/toki-companion-${process.getuid()}/events.sock`; }
async function createBridge(onEvent, socketPath = defaultSocket()) {
  const directory = path.dirname(socketPath);
  fs.mkdirSync(directory, {recursive: true, mode: 0o700});
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid()) throw new Error('本机桥接目录不可用');
  fs.chmodSync(directory, 0o700);
  if (fs.existsSync(socketPath)) {
    const old = fs.lstatSync(socketPath);
    if (!old.isSocket() || old.uid !== process.getuid()) throw new Error('本机桥接路径被占用');
    // A second live instance must never detach the first instance's socket.
    const alive = await new Promise(resolve => {
      const req = http.get({socketPath, path:'/health', timeout:500}, res => {res.resume(); resolve(true);});
      req.on('error', () => resolve(false)); req.on('timeout', () => {req.destroy(); resolve(true);});
    });
    if (alive) throw new Error('已有桌宠正在接收事件');
    fs.unlinkSync(socketPath);
  }
  const server = http.createServer((req,res) => {
    res.setHeader('Content-Type','application/json');
    if (req.headers.origin) {res.writeHead(403); res.end('{}'); return;}
    if (req.method === 'GET' && req.url === '/health') {res.end('{"ok":true}'); return;}
    const match = /^\/event\/([a-z0-9-]{1,32})$/.exec(req.url || '');
    if (req.method !== 'POST' || !match) {res.writeHead(404); res.end('{}'); return;}
    let text = ''; let size = 0; const decoder=new StringDecoder('utf8');
    req.on('data', chunk => {size += chunk.length; if (size > 8192) req.destroy(); else text += decoder.write(chunk);});
    req.on('end', () => {
      try {
        const event = normalizeEvent(JSON.parse(text+decoder.end()), match[1]);
        if (!event) {res.writeHead(400); res.end('{"error":"invalid event"}'); return;}
        onEvent(event); res.end('{"ok":true}');
      } catch {res.writeHead(400); res.end('{"error":"invalid json"}');}
    });
  });
  server.requestTimeout = 2000;
  await new Promise((resolve,reject) => {server.once('error',reject); server.listen(socketPath,resolve);});
  fs.chmodSync(socketPath, 0o600);
  return {socketPath, close: () => new Promise(resolve => server.close(() => {
    try {if (fs.existsSync(socketPath)) fs.unlinkSync(socketPath);} catch {}
    resolve();
  }))};
}
module.exports = {createBridge, defaultSocket};
