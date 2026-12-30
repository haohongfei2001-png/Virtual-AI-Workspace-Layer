import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateReturnBudget} from '../../tools/return-budget.mjs';
const hash='a'.repeat(64);
const report=()=>({evidence:'PACKAGED_MV3_SYNTHETIC_HOST',status:'PASS',buildManifestHash:hash,
 checks:['twenty-trusted-round-trips'],response:{workspace:{values:Array(20).fill(35)},native:{values:Array(20).fill(60)}},
 get scheduling(){return Object.fromEntries(['workspace','native'].map(key=>[key,this.response[key].values.map(ms=>({firstHit:15,firstHitFrame:1,frames:2,ms}))]));}
});

test('return timing preserves first and worst and applies the strict p95 to both directions',()=>{
 for(const key of ['workspace','native']){
  const r=report(),values=r.response[key].values;
  values[0]=315;values[12]=100;
  const result=evaluateReturnBudget(r,hash);
  assert.equal(result.passed,true);assert.equal(result[key].p95,100);
  assert.equal(result[key].first,315);assert.equal(result[key].max,315);
  assert.equal(values[0],315);
  values[12]=100.01;assert.equal(evaluateReturnBudget(r,hash).passed,false);
 }
});

test('return timing cannot certify another build, a failed run or incomplete samples',()=>{
 assert.throws(()=>evaluateReturnBudget(report(),'b'.repeat(64)));
 for(const edit of [r=>r.status='FAIL',r=>r.evidence='WEB_ONLY',r=>r.checks=[],
  r=>r.response.native.values.pop(),r=>r.response.workspace.values[3]=null,
  r=>r.response.native.values[1]=NaN,r=>r.response.workspace.values[14]=-1]){
  const r=report();edit(r);assert.throws(()=>evaluateReturnBudget(r,hash));
 }
});

test('a fast second frame cannot hide a late first hit or another sample',()=>{
 const r=structuredClone(report());
 r.scheduling.native[0].firstHit=51;r.scheduling.native[1].firstHit=50;
 assert.equal(evaluateReturnBudget(r,hash).passed,true);
 r.scheduling.native[1].firstHit=50.01;
 assert.equal(evaluateReturnBudget(r,hash).passed,false);
 r.scheduling.native[1].ms=80;
 assert.throws(()=>evaluateReturnBudget(r,hash));
});
