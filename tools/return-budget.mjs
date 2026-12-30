// Synthetic project-panel click to two consecutive hit-tested animation frames.
// Validate raw samples from this run, without rounding, clipping or warmup.
import assert from 'node:assert/strict';

export function evaluateReturnBudget(report,buildManifestHash){
 assert.match(buildManifestHash,/^[0-9a-f]{64}$/);
 assert.equal(report.buildManifestHash,buildManifestHash);
 assert.equal(report.evidence,'PACKAGED_MV3_SYNTHETIC_HOST');
 assert.equal(report.status,'PASS');
 assert(report.checks.includes('twenty-trusted-round-trips'));
 const budget={limitMs:100,firstHitLimitMs:50,unit:'ms',passed:true};
 for(const name of ['workspace','native']){
  const values=report.response?.[name]?.values;
  assert(Array.isArray(values)&&values.length===20&&values.every(v=>Number.isFinite(v)&&v>0),'Missing or invalid '+name+' sample');
  const sorted=[...values].sort((a,b)=>a-b);
  budget[name]={first:values[0],count:values.length,p50:sorted[9],p95:sorted[18],max:sorted[19]};
  const samples=report.scheduling?.[name];
  assert(Array.isArray(samples)&&samples.length===20&&samples.every((s,i)=>
   s.ms===values[i]&&Number.isFinite(s.firstHit)&&s.firstHit>=0&&s.firstHit<=s.ms&&
   Number.isInteger(s.firstHitFrame)&&s.firstHitFrame>=1&&Number.isInteger(s.frames)&&s.frames>s.firstHitFrame
  ),'Missing or inconsistent click timing');
  const firstHits=samples.map(s=>s.firstHit).sort((a,b)=>a-b);
  Object.assign(budget[name],{firstHitP95:firstHits[18],firstHitMax:firstHits[19]});
  if(firstHits[18]>budget.firstHitLimitMs||budget[name].p95>budget.limitMs)budget.passed=false;
 }
 return budget;
}
