import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizedScope} from '../../src/b1/identity.mjs';
import {applyNativeObservations,emptyNativeFacts} from '../../src/data/native-facts.mjs';
import {CHATGPT_OBSERVED_PROFILE} from '../../src/host/chatgpt-observed-profile.mjs';
import {createURLPolicy} from '../../src/host/url-policy.mjs';
import {createHostObservationOwner,expandedMemberDeadline} from '../../src/runtime/host-observation-owner.mjs';
const origin='https://membership.invalid',P='g-p-'+'a'.repeat(32),Q='g-p-'+'b'.repeat(32),C='33333333-3333-4333-8333-333333333333';
const profile={...CHATGPT_OBSERVED_PROFILE,visibleNavigationOnly:true,urlPolicy:createURLPolicy({origin,nativeProjectGrammar:'pane-v1'})};
const scope=normalizedScope({kind:'browser-local',storage:'session',spaceId:'test'});
const iso=t=>new Date(t).toISOString();
const stamp={sourceId:'source',generation:'profile',sourceRevision:1,observedAt:iso(1000),validUntil:iso(3000)};
const admission={profileId:profile.id,profileVersion:profile.revision};
const project=id=>({id,nativeName:'Physics',nativeUrl:origin+'/g/'+id+'-physics/project',availability:'available',...stamp});
const claim={conversationId:C,asserted:'PROJECT',projectId:P,projectLabel:'Physics',upstreamRevision:null};
const fixture=()=>({scope,profile,facts:{...emptyNativeFacts(scope),projects:{[P]:project(P),[Q]:project(Q)},
 sources:{source:{...stamp,channel:'host-dom',revoked:false,admission:{...admission}}}},
 actualURL:origin+'/c/'+C,clock:iso(2000)});
test('only the matching project ID and a live project URL permit the same-named visible group',()=>{
 const context=fixture();
 assert.equal(expandedMemberDeadline(context,claim),3000);
 delete context.facts.projects[P];
 assert.equal(expandedMemberDeadline(context,claim),null);
});
for(const [reason,change] of Object.entries({
 stale:f=>f.clock=iso(3000),revoked:f=>f.facts.sources.source.revoked=true,
 generation:f=>f.facts.sources.source.generation='old',scope:f=>f.facts.scopeKey='other',
 switched:f=>f.scope=normalizedScope({...scope,spaceId:'another'}),
 profile:f=>f.facts.sources.source.admission.profileVersion--,
 metadata:f=>f.facts.sources.source.channel='host-metadata',
 hidden:f=>f.facts.projects[P].availability='unknown',renamed:f=>f.facts.projects[P].nativeName='New',
 conflictingURL:f=>f.facts.projects[P].nativeUrl=project(Q).nativeUrl,
 priorTransfer:f=>f.facts.membership[C]={state:'PROJECT',projectId:Q},
 noProject:f=>f.facts.membership[C]={state:'NONE',projectId:null},
 conflict:f=>f.facts.projects[P].fieldWitnesses={nativeName:{...stamp,conflicted:true}},
 expiredField:f=>f.facts.projects[P].fieldWitnesses={nativeUrl:{...stamp,validUntil:iso(1500)}},
 foreign:f=>f.actualURL='https://elsewhere.invalid/',
 otherContainer:f=>f.actualURL=origin+'/g/'+Q+'/c/'+C,otherProject:f=>f.actualURL=project(Q).nativeUrl,
 deleted:f=>f.facts.projectLifecycle={[P]:{state:'deletion-confirmed'}},
 deletedRef:f=>f.facts.refLifecycle={[C]:{state:'deletion-confirmed'}},
}))test('expanded member rejects '+reason,()=>{
 const context=fixture();change(context);assert.equal(expandedMemberDeadline(context,claim),null);
});
test('owner obtains a project via its observed slug, admits a new chat later, and never renews the project',async()=>{
 let clock=1000,actualURL=project(P).nativeUrl,facts=emptyNativeFacts(scope),seq=0;
 const grant={id:'grant',scopeEpoch:1,expiresAt:iso(90000)};
 const owner=createHostObservationOwner({handshake:{verify:async()=>true,isBound:()=>true,matchesFrame:()=>true},
  authority:{peek:()=>({state:'verified',grant}),scopeFor:()=>scope},
  getFrame:async()=>({documentId:'doc',url:actualURL,documentLifecycle:'active'}),
  profiles:new Map([[profile.id,profile]]),now:()=>clock});
 const repository={version:async()=>facts.revision,page:async()=>({facts,revision:facts.revision}),apply:async(s,request)=>{
  const proof=owner.gate(s,request);
  facts=applyNativeObservations(facts,request.batch,{scope,...proof,now:iso(clock)});
  return {ok:true};
 }};
 const evidence=(...fieldPaths)=>({...admission,sourceKind:'native-dom',regionEpoch:1,fieldPaths,receiptId:null});
 const candidate=(entity,nativeId,nativeTitle,navigationURL)=>({entity,renderKey:entity+':'+nativeId,nativeTitle,titleState:'exact',
  target:{kind:'resolved',entity,nativeId,navigationURL,liveHandle:null},evidence:evidence('history','textContent','href')});
 const ingest=async(row,claims=[])=>owner.ingest({protocol:'vaiwl-host-observation/1',documentToken:'doc',producerToken:'producer',routeEpoch:1,
  localSeq:++seq,...admission,bodyProofId:null,kind:'surface-delta',payload:{candidates:[row].flat(),membershipClaims:claims,coverageClaims:[],detachedHandles:[]}},
  {tab:{id:1}},repository);
 assert.equal((await ingest(candidate('project',P,'Physics',actualURL))).state,'accepted');
 const prior=structuredClone(facts.projects[P]);
 actualURL=origin+'/c/'+C;clock+=1000;
 const expanded={...claim,evidence:evidence('members','native-sidebar-project','expanded-member-link')};
 const row=candidate('conversation',C,'Visible',origin+'/g/'+P+'/c/'+C);
 assert.equal((await ingest(row,[expanded])).state,'accepted');
 assert.equal(facts.membership[C].projectId,P);
 assert.deepEqual(facts.projects[P],prior);
 // Prior C→P plus an arriving Q href must not produce C→P with Q's URL.
 const oldRef=structuredClone(facts.refs[C]),oldMembership=structuredClone(facts.membership[C]);
 const D=C.replace('33333333','44444444'),E=C.replace('33333333','55555555');
 const other=candidate('conversation',C,'Visible',origin+'/g/'+Q+'/c/'+C);
 actualURL=origin+'/';clock=3000;
 const anchor=candidate('project',Q,'Physics',project(Q).nativeUrl);
 anchor.evidence=evidence('projects','textContent','href');
 anchor.target.liveHandle={id:'live',documentToken:'doc',routeEpoch:1,regionEpoch:1,controlKind:'project'};
 const fresh=candidate('conversation',E,'Fresh',origin+'/g/'+Q+'/c/'+E);
 const qClaim={...expanded,projectId:Q};
 assert.equal((await ingest([anchor,other,fresh],[qClaim,{...qClaim,conversationId:E}])).state,'accepted');
 assert.equal(facts.membership[E].projectId,Q);
 assert.equal(facts.projects[Q].nativeUrl,anchor.target.navigationURL);
 assert.deepEqual(facts.refs[C],oldRef);
 assert.deepEqual(facts.membership[C],oldMembership);
 actualURL=other.target.navigationURL;clock=4000;
 assert.equal((await ingest(other,[qClaim])).state,'accepted');
 assert.deepEqual(facts.refs[C],oldRef);
 assert.deepEqual(facts.membership[C],oldMembership);
 const direct={...claim,evidence:evidence('members','current-project-route','native-sidebar-project','route-linked-member')};
 delete direct.projectLabel;
 actualURL=project(P).nativeUrl;clock=5000;
 assert.equal((await ingest(other,[direct])).state,'accepted');
 assert.deepEqual(facts.refs[C],oldRef);
 assert.deepEqual(facts.membership[C],oldMembership);
 actualURL=origin+'/';
 clock=62000;
 assert.equal((await ingest(candidate('conversation',D,'Later',origin+'/g/'+P+'/c/'+D),[{...expanded,conversationId:D}])).state,'accepted');
 assert.equal(facts.membership[D],undefined);
 owner.stop();
});
