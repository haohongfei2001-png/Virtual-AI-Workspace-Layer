import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateReturnBudget} from '../../tools/return-budget.mjs';
const hash='a'.repeat(64);
const report=()=>({evidence:'PACKAGED_MV3_SYNTHETIC_HOST',status:'PASS',buildManifestHash:hash,
 checks:['twenty-trusted-round-trips'],response:{workspace:{values:Array(20).fill(35)},native:{values:Array(20).fill(110)}}});

test('return timing preserves first and worst and applies the strict p95 to both directions',()=>{
 for(const key of ['workspace','native']){
  const r=report(),values=r.response[key].values;
  values[0]=315;values[12]=149.99;
  const result=evaluateReturnBudget(r,hash);
  assert.equal(result.passed,true);assert.equal(result[key].p95,149.99);
  assert.equal(result[key].first,315);assert.equal(result[key].max,315);
  assert.equal(values[0],315);
  values[12]=150;assert.equal(evaluateReturnBudget(r,hash).passed,false);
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
