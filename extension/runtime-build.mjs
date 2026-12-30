// Replaced only by the package builder. A missing marker is never a match.
export const HOST_BUILD=/* build-runtime-fingerprint */ 'source';
export function registeredHostBuild(runtime){
 try{
  const path=runtime.getManifest().icons?.['128'];
  return typeof path==='string'?/^icons\/([a-f0-9]{64})\.png$/.exec(path)?.[1]??null:null;
 }catch{return null;}
}
export function runtimeBuildMatches(runtime){return /^[a-f0-9]{64}$/.test(HOST_BUILD)&&registeredHostBuild(runtime)===HOST_BUILD;}
