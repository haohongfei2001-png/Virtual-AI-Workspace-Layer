// Synthetic project-panel click to two consecutive hit-tested animation frames.
// Validate raw samples from this run, without rounding, clipping or warmup.
import assert from 'node:assert/strict';

export function evaluateReturnBudget(report,buildManifestHash){
 assert.match(buildManifestHash,/^[0-9a-f]{64}$/);
 assert.equal(report.buildManifestHash,buildManifestHash);
 assert.equal(report.evidence,'PACKAGED_MV3_SYNTHETIC_HOST');
 assert.equal(report.status,'PASS');
 assert(report.checks.includes('twenty-trusted-round-trips'));
 const budget={limitMs:150,unit:'ms',passed:true};
 for(const name of ['workspace','native']){
  const values=report.response?.[name]?.values;
  assert(Array.isArray(values)&&values.length===20&&values.every(v=>Number.isFinite(v)&&v>0),'Missing or invalid '+name+' sample');
  const sorted=[...values].sort((a,b)=>a-b);
  budget[name]={first:values[0],count:values.length,p50:sorted[9],p95:sorted[18],max:sorted[19]};
  if(budget[name].p95>=budget.limitMs)budget.passed=false;
 }
 return budget;
}
