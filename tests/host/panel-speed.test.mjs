import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCadence,p95,verifyPressTargets} from './panel-speed.mjs';

const make=()=>Array.from({length:40},(_,index)=>({index,show:index%2===1,
 at:100+150*index,firstFrame:15,firstHit:15,firstHitFrame:1,frames:2,ms:32}));

test('fixed cadence judges delivery, first hit and settled frames independently',()=>{
 const a=make();
 assert(checkCadence(a,150).passed);
 for(const s of a.slice(0,4))Object.assign(s,{firstHit:51,firstHitFrame:2,frames:3,ms:80});
 assert(!checkCadence(a,150).passed);
 assert.equal(checkCadence(a,150).native.firstFrameHits,18);
 const b=make();b[30].at+=75;assert(!checkCadence(b,150).passed);
 const slow=make();slow[0].ms=150;assert(!checkCadence(slow,150).passed);
 assert.equal(p95([1,...Array(18).fill(4),9]),4);
});
test('missing, duplicate, out of order and malformed responses are failures',()=>{
 for(const change of [a=>a.pop(),a=>a[3].index=1,a=>a[0].show=true,a=>a[3].ms=NaN,
  a=>a[2].firstHitFrame=0,a=>a[7].firstHit=1000,a=>a[4].at=NaN]){
  const a=make();change(a);assert.throws(()=>checkCadence(a,150));
 }
});

test('late animation frames cannot credit a subsequent return to the same screen',()=>{
 const a=make();Object.assign(a[26],{settled:false,interrupted:true});
 assert.throws(()=>checkCadence(a,150),/gesture 26 did not reach two stable frames/);
 a[26].show=true;
 assert.throws(()=>checkCadence(a,150),/wrong control/);
});

test('a delivered click cannot hide a lost press, retargeted release or extra input',()=>{
 const trace=make().flatMap(s=>['pointerdown','pointerup','click'].map(type=>({type,target:s.show?'workspace':'reading'})));
 verifyPressTargets(trace);
 for(const mutate of [t=>t.shift(),t=>t.push(t[0]),t=>t[10].target='other',t=>t[4].target='reading',t=>t[9].type='click']){
  const copy=structuredClone(trace);mutate(copy);assert.throws(()=>verifyPressTargets(copy));
 }
});
