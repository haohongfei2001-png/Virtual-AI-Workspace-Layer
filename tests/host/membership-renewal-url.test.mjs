import test from 'node:test';
import assert from 'node:assert/strict';
import {createURLPolicy} from '../../src/host/url-policy.mjs';

const P='g-p-1234567890abcdef1234567890abcdef',C='33333333-3333-4333-8333-333333333333';
const origin='https://chatgpt.com',canonical='/g/'+P+'/project',slug='/g/'+P+'-my-project-42/project';
const pane=createURLPolicy({nativeProjectGrammar:'pane-v1'});

test('pane page aliases resolve the exact project and preserve the actual native URL',()=>{
 for(const path of [canonical,slug,'/g/'+P+'-a/project','/g/'+P+'-2026-10/project']){
  assert.deepEqual(pane.parse(path),{kind:'project',projectId:P,navigationURL:origin+path});
  assert(pane.sameTarget(canonical,path));
 }
 assert(!pane.sameTarget(slug,slug.replace(P,'g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')));
});
test('pane grammar is opt-in and custom profiles keep their explicit semantics',()=>{
 assert.equal(createURLPolicy().parse(canonical).kind,'project-candidate');
 for(const nativeProjectGrammar of [undefined,'canonical','future']){
  const policy=createURLPolicy({nativeProjectGrammar});
  assert.equal(policy.parse(slug).kind,'project-candidate');
  assert.equal(policy.parse(canonical).kind,nativeProjectGrammar==='canonical'?'project':'project-candidate');
 }
 const overridden=createURLPolicy({nativeProjectGrammar:'pane-v1',profile:{projectId:()=>null}});
 assert.equal(overridden.parse(slug).kind,'project-candidate');
});
test('no truncated identifiers, opaque suffixes, lookalike origins or unsupported query aliases',()=>{
 for(const value of [P+'1',P+'-',P+'-a-',P+'--b',P+'-x--y',P+'-x_y',P+'-A',P+'%2da',P+'-'+('a'.repeat(100)),P.slice(0,-1)+'-abc',P.toUpperCase()]){
  assert.notEqual(pane.parse('/g/'+value+'/project').kind,'project',value);
 }
 for(const value of [slug+'?extra=1',slug+'#a','https://example.invalid'+slug,slug+'/extra',slug.replace('/project','%2Fproject')]){
  assert.equal(pane.parse(value).kind,'unsupported',value);
 }
});
test('the pane project alias never changes conversation grammar or a container hint',()=>{
 const hint=P+'-my-project-42';
 const route=pane.parse('/g/'+hint+'/c/'+C);
 assert.equal(route.kind,'conversation');assert.equal(route.conversationId,C);
 assert.equal(route.containerHint,hint);assert(!('projectId' in route));
 assert.equal(pane.parse('/c/'+C+'-slug').kind,'unsupported');
});
