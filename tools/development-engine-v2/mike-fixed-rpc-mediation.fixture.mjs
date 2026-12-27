// Synthetic key, origin IDs and payloads for disposable tests only.
import {ports,originalHyperdrives} from './mike-runtime-identity.review.mjs';
import {digestReviewValue} from './mike-fixed-rpc-mediation.review.mjs';
export const hex=n=>n.toString(16).repeat(64);
export const requestId='mike-'+hex(1);
const estimate={databaseBytes:1,storageBytes:1,requests:1,workflowSteps:1,browserMs:1};
const now=Date.now();
export const inputs={
 publishBatch:{batchId:hex(1),pin:hex(2),observedAt:now,validThrough:now+30000,periodStart:Math.floor(now/86400000)*86400000,usage:estimate},
 lookup:{requestId},reserve:{requestId,estimate},resume:{requestId,estimate},
 recordTerminal:{requestId,terminalDigest:hex(3),terminalAt:now-2000,coveredAt:now-1000},
 settle:{requestId,terminalDigest:hex(3)},
 debitOnce:{grantDigest:hex(4),manifestDigest:hex(5),slot:1,operationDigest:hex(6)},
 attestTerminal:{grantDigest:hex(4),slot:1,operationDigest:hex(6),outcome:'failure',proofDigest:hex(7),finishedAt:now,sessionHash:null,closureHash:null,durationMs:null}
};
export const origins={projectRef:'zkmpjxqalntloinlaxmh',originalBindings:{...originalHyperdrives},capacityGate:'0',pilotGate:'0',proposed:ports.map((p,i)=>({binding:p.binding,bindingId:(i+1).toString(16).repeat(32),configId:(i+1).toString(16).repeat(32),originHost:'db.zkmpjxqalntloinlaxmh.supabase.co',originPort:5432,database:'postgres',username:p.login,cachingDisabled:true,tlsMode:'verify-full',softConnectionLimit:5}))};
const flags=login=>({login,inherit:false,superuser:false,createDb:false,createRole:false,replication:false,bypassRls:false,connectionLimit:login?1:-1});
export function catalog(p){return {sessionUser:p.login,currentUser:p.effective,database:'postgres',loginFlags:flags(true),effectiveFlags:flags(false),memberships:[{role:p.effective,admin:false,inherit:false,set:true}],effectiveMemberships:[],loginSchemas:['public'],effectiveSchemas:['public',p.schema],loginFunctions:[],effectiveFunctions:p.functions.map(f=>p.schema+'.'+f),loginTables:0,effectiveTables:0,loginSequences:0,effectiveSequences:0,loginDatabaseCreate:false,effectiveDatabaseCreate:false,loginTemp:false,effectiveTemp:false,loginSchemaCreate:[],effectiveSchemaCreate:[]}}
const toHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function fixtureConfig(transports,change=x=>x){
 const keys=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const publicKeyHex=toHex(await crypto.subtle.exportKey('raw',keys.publicKey));
 return {mode:'disposable-fixture-only',origins,transports,releaseDigest:hex(8),publicKeyHex,keyFingerprint:await digestReviewValue(['mike-fixture-ed25519-v1',publicKeyHex]),
  async issueProof(challenge){const issuedAt=Date.now(),expiresAt=issuedAt+4000;
   const p=change({challenge,issuedAt,expiresAt});
   return {...p,signature:toHex(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(canonical([p.challenge,p.issuedAt,p.expiresAt]))))}}
 };
}
