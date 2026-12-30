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
test('a fresh anchor renews only its own fields under the same live source and deadline',()=>{
 const fresh=()=>({...fixture(),clock:iso(4200),observedAt:iso(4000),validUntil:iso(64000),observedLink:project(P),sourceId:stamp.sourceId,generation:stamp.generation});
 assert.equal(expandedMemberDeadline(fresh(),claim),64000);
 for(const [reason,change] of Object.entries({
  future:f=>f.observedAt=iso(5000),expired:f=>f.validUntil=iso(4200),foreign:f=>f.sourceId='another',
  switched:f=>f.generation='other',revoked:f=>f.facts.sources.source.revoked=true,
  metadata:f=>f.facts.sources.source.channel='host-metadata',
  profile:f=>f.facts.sources.source.admission.profileVersion--,
  conflict:f=>f.facts.projects[P].fieldWitnesses={nativeUrl:{...stamp,conflicted:true}},
  newer:f=>f.facts.projects[P].fieldWitnesses={nativeName:{...stamp,observedAt:iso(4100)}},
  deleted:f=>f.facts.projectLifecycle={[P]:{state:'deletion-confirmed'}},
  priorTransfer:f=>f.facts.membership[C]={state:'PROJECT',projectId:Q},
  staleLabel:f=>f.observedLink.nativeName='Different',wrongProject:f=>f.observedLink=project(Q)
 })){
  const context=fresh();change(context);assert.equal(expandedMemberDeadline(context,claim),null,reason);
 }
});
test('owner obtains a project via its observed slug, admits later chats and only renews a project from a fresh independent link',async()=>{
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
 const expanded={...claim,projectAppearance:{icon:'book',color:'#9d21cf'},evidence:evidence('members','native-sidebar-project','expanded-member-link')};
 const context={binding:{documentToken:'doc',producerToken:'producer',routeEpoch:1},scope,scopeGrantId:'grant'};
 const visual=(id,extra={},overrides={})=>{
  const group={id,nativeUrl:project(id).nativeUrl,...overrides};
  owner.decorateProjects({...context,...extra},[group]);return [group.icon,group.color];
 };
 const row=candidate('conversation',C,'Visible',origin+'/g/'+P+'/c/'+C);
 assert.equal((await ingest(row,[expanded])).state,'accepted');
 assert.equal(facts.membership[C].projectId,P);
 assert.deepEqual(facts.projects[P],prior);
 assert.deepEqual(visual(P),['book','#9d21cf']);
 assert.deepEqual(visual(Q),[undefined,undefined]);
 assert.deepEqual(visual(P,{scopeGrantId:'other'}),[undefined,undefined]);
 assert.deepEqual(visual(P,{scope:{...scope,key:'other'}}),[undefined,undefined]);
 assert.deepEqual(visual(P,{binding:{...context.binding,routeEpoch:2}}),[undefined,undefined]);
 assert.deepEqual(visual(P,{}, {nativeUrl:project(Q).nativeUrl}),[undefined,undefined]);
 assert.equal(JSON.stringify(facts).includes('#9d21cf'),false);
 for(const unsafe of [{icon:'<svg>',color:null},{icon:'book',color:'var(--foo)'},{icon:'book',color:null,href:'https://example.invalid'}]){
  assert.equal((await ingest(row,[{...expanded,projectAppearance:unsafe}])).state,'rejected');
 }
 assert.deepEqual(visual(P),['book','#9d21cf']);
 // Prior C→P plus an arriving Q href must not produce C→P with Q's URL.
 const oldRef=structuredClone(facts.refs[C]),oldMembership=structuredClone(facts.membership[C]);
 const D=C.replace('33333333','44444444'),E=C.replace('33333333','55555555');
 const other=candidate('conversation',C,'Visible',origin+'/g/'+Q+'/c/'+C);
 actualURL=origin+'/';clock=3000;
 const anchor=candidate('project',Q,'Physics',project(Q).nativeUrl);
 anchor.evidence=evidence('projects','textContent','href');
 anchor.target.liveHandle={id:'live',documentToken:'doc',routeEpoch:1,regionEpoch:1,controlKind:'project'};
 anchor.projectAppearance={icon:'atom',color:'#112233'};
 assert.equal((await ingest({...anchor,evidence:evidence('history','textContent','href')})).state,'rejected');
 assert.equal(facts.projects[Q],undefined);
 const fresh=candidate('conversation',E,'Fresh',origin+'/g/'+Q+'/c/'+E);
 const qClaim={...expanded,projectId:Q,projectAppearance:anchor.projectAppearance};
 assert.equal((await ingest([anchor,other,fresh],[qClaim,{...qClaim,conversationId:E}])).state,'accepted');
 assert.equal(facts.membership[E].projectId,Q);
 assert.deepEqual(visual(Q),['atom','#112233']);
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
 assert.deepEqual(visual(P),[undefined,undefined]);
 assert.equal((await ingest(candidate('conversation',D,'Later',origin+'/g/'+P+'/c/'+D),[{...expanded,conversationId:D}])).state,'accepted');
 assert.equal(facts.membership[D],undefined);
 // Reopening the link and group in a single scan must join immediately.
 // The producer may suppress a second identical scan after acceptance.
 const member=id=>candidate('conversation',id,'Visible',origin+'/g/'+P+'/c/'+id);
 const link=(name,slug)=>({...anchor,renderKey:'project:'+P,nativeTitle:name,
  target:{...anchor.target,nativeId:P,navigationURL:origin+'/g/'+P+'-'+slug+'/project'}});
 clock=63000;
 const renewal=link('Physics','physics');
 assert.equal((await ingest([renewal,member(D)],[{...expanded,conversationId:D}])).state,'accepted');
 assert.equal(facts.membership[D]?.projectId,P);
 assert.equal(facts.projects[P].observedAt,iso(clock));
 const F=C.replace('33333333','66666666'),renamed=link('Optics','optics');
 clock=64000;
 assert.equal((await ingest([renamed,member(F)],[{...expanded,conversationId:F,projectLabel:'Optics'}])).state,'accepted');
 assert.equal(facts.membership[F]?.projectId,P);
 assert.equal(facts.projects[P].nativeName,'Optics');
 assert.deepEqual(facts.projects[P].nativeAliases,['Physics']);
 assert.equal(facts.projects[P].nativeUrl,renamed.target.navigationURL);
 const G=C.replace('33333333','77777777');
 clock=65000;
 assert.equal((await ingest(member(G),[{...expanded,conversationId:G}])).state,'accepted');
 assert.equal(facts.membership[G],undefined);
 owner.stop();
});
