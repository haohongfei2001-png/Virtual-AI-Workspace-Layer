import {installProjectWrapperDiagnosticChannel} from '../src/host/project-wrapper-diagnostic-channel.mjs';
import {installLocalReconnect} from '../src/host/local-reconnect.mjs';
import {claimMainMountDiagnostic} from '../src/host/native-flow-diagnostic.mjs';
import {installBrowserLocalLifecycle} from '../src/host/browser-local-lifecycle.mjs';
import {loopbackProjectAssociationProfile} from '../src/host/loopback-project-association-profile.mjs';
import {installTemporaryNativeNavigation} from '../src/host/temporary-native-navigation.mjs';
import {installLocalStatus} from '../src/host/local-status.mjs';
import {createHistoryStructureDiagnostic,readSidebarStructure} from '../src/host/history-structure-diagnostic.mjs';
import {selectHostSurfaceProfile,waitForNativeLayout} from '../src/host/chatgpt-observed-profile.mjs';
import {createIsolatedSessionReader} from '../src/host/isolated-session-reader.mjs';
import {createOldSendTerminalProfile} from '../src/host/old-send-terminal-profile.mjs';
import {createLoopbackFirstSendProfile} from '../src/host/first-send-profile.mjs';
import {createContextAssociationBridge} from '../src/host/context-association.mjs';
import {createChatGPTAdapter} from '../src/host/chatgpt-adapter.mjs';
import {LEGACY_SURFACE_PROFILE} from '../src/host/surface-discovery.mjs';
import {createHostContentSession} from '../src/host/content-session.mjs';
import {HOST_CONFIG} from './config.mjs';
import {runtimeBuildMatches} from './runtime-build.mjs';
// The legacy dynamic bootstrap must not start new code against an old loaded
// registration. BrowserLocal's formal path is a single compiled static script.
if(HOST_CONFIG.browserLocal&&!runtimeBuildMatches(chrome.runtime))throw Error('runtime-build-mismatch');
if(window===window.top&&location.origin===HOST_CONFIG.origin&&HOST_CONFIG.temporaryReadOnly===true){
 const stop=installTemporaryNativeNavigation({document,runtime:chrome.runtime,origin:HOST_CONFIG.origin,profile:selectHostSurfaceProfile(HOST_CONFIG.surfaceProfile)});
 window.addEventListener('pagehide',event=>{if(!event.persisted)stop();});
}else if(window===window.top&&location.origin===HOST_CONFIG.origin){
 const offlineSnippets=HOST_CONFIG.offlineSnippets===true&&location.protocol==='http:'&&location.hostname==='127.0.0.1';
 const selectedProfile=selectHostSurfaceProfile(HOST_CONFIG.surfaceProfile),configuredProfile=HOST_CONFIG.browserLocal?{...selectedProfile,currentBody:null,visibleNavigationOnly:true}:selectedProfile;
 const initialProfile=offlineSnippets?{...LEGACY_SURFACE_PROFILE,sidebarComposition:'partitioned-flow-v1',nativeFlowSeam:{version:'native-flow-seam-v1',rootSelectors:['main'],shellSelectors:[]},nativeLayout:{header:'main > header',reading:'main > section[aria-label="Conversation"]',composer:'main > form#composer',navigationSlot:'main > header > .navigation-slot',historyList:'#fixture-native-history'},snippets:{enabled:true,rootSelector:'main > #reading',conversationIdAttribute:'data-conversation-id',messageSelector:'[data-message-id]',messageIdAttribute:'data-message-id',bodySelector:'.message-body',branchIdAttribute:'data-branch-id'}}:configuredProfile;
 const baseProfile=HOST_CONFIG.offlineFirstSend===true?{...initialProfile,firstSend:createLoopbackFirstSendProfile(HOST_CONFIG.origin)}:initialProfile;
 // This risk grammar is explicit only for the packaged loopback reconstruction.
 const offline=location.protocol==='http:'&&location.hostname==='127.0.0.1';
 const profile=offline&&!HOST_CONFIG.browserLocal&&HOST_CONFIG.offlineObservedProjectLayout!==true?{...baseProfile,...(HOST_CONFIG.offlineOldSendTerminal?{oldSendTerminal:createOldSendTerminalProfile(HOST_CONFIG.origin)}:{}),sendIntent:{...baseProfile.sendIntent,editorKinds:['textarea','contenteditable']},inputRisk:{formSelector:'main > form#composer',editorSelector:'#prompt-textarea',editorKinds:['textarea','contenteditable'],draftEditorsSelector:'main > form#composer textarea, main > form#composer [data-j3-editor="rich"]',filesSelector:'input[type="file"]',complete:{composer:true,attachment:true,upload:true,generation:true,voice:true,canvas:true},risks:Object.fromEntries(['upload','generation','voice','canvas'].map(kind=>[kind,{rootSelector:'main',activeSelector:'[data-native-'+kind+'="active"]'}]))}}:baseProfile;
 const mainMountDiagnostic=HOST_CONFIG.browserLocal===true&&HOST_CONFIG.mainMountDiagnostic===true?await claimMainMountDiagnostic({storage:chrome.storage.local,locks:navigator.locks,url:location.href,currentURL:()=>location.href}):false;
 const session=createHostContentSession({document,mainMountDiagnostic,nativePaneFlow:HOST_CONFIG.browserLocal?profile.nativePaneFlow:null,projectWrapperDiagnostic:HOST_CONFIG.projectWrapperDiagnostic===true,runtime:chrome.runtime,prepareDocument:HOST_CONFIG.browserLocal?({signal,onFailure})=>waitForNativeLayout({document,profile,signal,onFailure}):null,origin:HOST_CONFIG.origin,identityReader:HOST_CONFIG.browserLocal?{read:async()=>{throw Error('local-mode-has-no-identity-reader');}}:createIsolatedSessionReader({origin:HOST_CONFIG.origin,profile:HOST_CONFIG.sessionProfile??{}}),localReconnect:HOST_CONFIG.browserLocal===true,contextRecovery:HOST_CONFIG.browserLocal===true||HOST_CONFIG.scopeProfile.browserRequestContext===true,automaticDormancy:HOST_CONFIG.scopeProfile.singlePersonalDefault===true&&HOST_CONFIG.scopeProfile.browserRequestContext!==true,adapterFactory:options=>createChatGPTAdapter({...options,profile})});
 if(HOST_CONFIG.scopeProfile.browserRequestContext===true){
  const bridge=createContextAssociationBridge({document,runtime:chrome.runtime,origin:HOST_CONFIG.origin,profile:HOST_CONFIG.offlineObservedProjectLayout===true?loopbackProjectAssociationProfile(profile,HOST_CONFIG,location.origin):HOST_CONFIG.scopeProfile.projectRequestContext==='loopback-project-v1'?{...profile,urlPolicy:{projectId:({container})=>/^g-p-[0-9a-f]{32}$/.test(container)?container:null}}:profile,isOwnedMask:session.isOwnedMask,onPending:session.contextPending,onReady:()=>{void session.contextReady();}});
  window.addEventListener('pagehide',event=>{if(!event.persisted)bridge.stop();});
 }
 const installLifecycle=()=>{const remove=installBrowserLocalLifecycle({document,runtime:chrome.runtime,session,profile});window.addEventListener('pagehide',event=>{if(!event.persisted)remove();});};
 if(HOST_CONFIG.browserLocal&&!HOST_CONFIG.projectWrapperDiagnostic){const removeReconnect=installLocalReconnect({runtime:chrome.runtime,reconnect:session.reconnect});window.addEventListener('pagehide',event=>{if(!event.persisted)removeReconnect();});installLifecycle();}
 if(HOST_CONFIG.browserLocal&&HOST_CONFIG.projectWrapperDiagnostic){const remove=installProjectWrapperDiagnosticChannel({runtime:chrome.runtime,session,beforeAuthorize:installLifecycle});window.addEventListener('pagehide',()=>remove(),{once:true});}
 const removeStatus=installLocalStatus({runtime:chrome.runtime,readState:session.localStatus,readPresentation:session.localLayoutStatus,readLayout:()=>{const layout=session.localLayoutStatus();return HOST_CONFIG.browserLocal&&!HOST_CONFIG.mainMountDiagnostic&&!HOST_CONFIG.projectWrapperDiagnostic?{...(layout??{}),sidebarStructure:readSidebarStructure({document,profile})}:layout;},observeHistory:HOST_CONFIG.browserLocal&&!HOST_CONFIG.mainMountDiagnostic&&!HOST_CONFIG.projectWrapperDiagnostic?createHistoryStructureDiagnostic({document,profile,readState:session.localStatus}):null});
 window.addEventListener('pagehide',event=>{if(!event.persisted)removeStatus();});
 void session.start();
}
