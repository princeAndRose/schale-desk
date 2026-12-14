#!/usr/bin/env node
const http = require('node:http');
const {defaultSocket} = require('../src/bridge.cjs');
const state = process.argv[2] || 'working';
const agent = (process.argv[3] || 'generic').toLowerCase();
const sessionId = process.argv[4] || 'external-agent';
if (!/^[a-z0-9-]{1,32}$/.test(agent)) throw new Error('Invalid agent name');
const body = JSON.stringify({state,sessionId});
const req = http.request({socketPath:process.env.TOKI_BRIDGE_SOCKET || defaultSocket(),
  path:`/event/${agent}`,method:'POST',timeout:1000,
  headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res => {
    res.resume(); if (res.statusCode !== 200) {console.error(`事件被拒绝：${res.statusCode}`); process.exitCode=1;}
    else console.log(`${agent}: ${state}`);
  });
req.on('timeout',()=>req.destroy(new Error('Timeout')));
req.on('error',error=>{console.error(`请先启动 Toki Companion。${error.message}`);process.exitCode=1;});
req.end(body);
