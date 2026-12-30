// Run with node test.mjs. The page itself works offline without Node.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html = readFileSync(new URL('./index.html', import.meta.url),'utf8');
const start = html.indexOf('function calculate(');
const end = html.indexOf('const describe=', start);
assert.ok(start>0 && end>start);
const K=1024, M=K*K;
const calculate=runInNewContext(html.slice(start,end)+'\ncalculate;', {K,M});
const base={binary:false,layout:0,chunk:128*K,limit:128*K,mtu:4096,lba:4096};
const decimal=calculate(base), binaryCase=calculate({...base,binary:true});
assert.equal(decimal.size,500002816);
assert.equal(decimal.reserve,480*M);
assert.equal(decimal.last.io,92*K);
assert.equal(decimal.last.offset/4096,122048);
assert.equal(decimal.submits,3815);
assert.equal(decimal.blocks,122071);
assert.equal(decimal.packets,122071);
assert.equal(binaryCase.reserve,512*M);
assert.equal(binaryCase.submits,4000);
assert.equal(binaryCase.blocks,128000);
assert.equal(binaryCase.packets,128000);
const total=(dist,fn)=>[...dist].reduce((a,[len,num])=>a+fn(len)*num,0);
let checks=0;
for(const binary of [false,true])
for(const layout of [0,64*K])
for(const chunk of [64*K,128*K,256*K])
for(const limit of [64*K,128*K])
for(const mtu of [1024,2048,4096])
for(const lba of [512,4096]){
  const r=calculate({binary,layout,chunk,limit,mtu,lba});
  const raw=binary?524288000:500000000;
  const payload=raw+(lba-raw%lba)%lba;
  const maxSubmit=Math.min(layout||payload,chunk);
  const maxIO=Math.min(maxSubmit,limit);
  assert.equal(r.size,payload);
  assert.equal(r.keys,Math.ceil(payload/(layout||payload)));
  assert.ok(r.reserve>=payload);
  assert.equal(r.blocks*lba,payload);
  assert.equal(total(r.dist,x=>x),payload);
  assert.equal(total(r.ioDist,x=>x),payload);
  assert.equal(total(r.ioDist,x=>Math.ceil(x/mtu)),r.packets);
  // In this matrix all non-tail boundaries are multiples of the path MTU.
  assert.equal(r.packets,Math.ceil(payload/mtu));
  assert.equal(r.submits,Math.ceil(payload/maxSubmit));
  assert.equal(r.cmds,Math.ceil(payload/maxIO));
  for(const n of r.ioDist.keys())assert.ok(n%lba===0 && n>4096 && n<=limit);
  for(const n of r.dist.keys())assert.ok(n%lba===0 && n<=chunk);
  assert.equal(r.last.io,payload%maxIO||maxIO);
  checks++;
}
console.log(checks+' parameter combinations passed.');
