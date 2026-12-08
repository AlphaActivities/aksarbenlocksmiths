// Review-only, read-only independent signer receipt verification.
// No private key is loaded. No approval, activation, claim or deployment.
// The signature is pinned to the actual reviewed protected signer artifact.
// Always read the revocation ledger fresh from the separate signer main.
import {verifyOvernightV3Grant} from './overnight-v3-verifier.mjs';
const signerRepo='AlphaActivities/alpha-v2-independent-signer';
const signerCommit='bd0a41001e20133e9f1274b17ccbc6848ab29873';
const base='https://raw.githubusercontent.com/'+signerRepo+'/';
const SIGNED=base+signerCommit+'/policies/overnight/0800.signed.json';
const REVOKED=base+'main/policies/revocations.json';
const PEM=['-----BEGIN PUBLIC KEY-----','MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=','-----END PUBLIC KEY-----',''].join(String.fromCharCode(10));
const MAX_BYTES=10000;
const readJson=async(url,fetcher)=>{
 const r=await fetcher(url,{method:'GET',redirect:'manual',cache:'no-store'});
 if(r?.ok!==true||r.status!==200)throw Error('Independent signer source unavailable');
 const body=await r.text();
 if(typeof body!=='string'||body.length>MAX_BYTES)throw Error('Untrusted signer response size');
 try{return JSON.parse(body)}catch{throw Error('Invalid independent signer response')}
};
export async function verifyPublishedOvernight0800({
 registered,fetcher=fetch,readClock=()=>Date.now()
}={}){
 if(typeof fetcher!=='function'||typeof readClock!=='function')
  throw Error('Independent verifier ports required');
 if(!registered||registered.batchId!=='0800'||
  registered.approvalCommit!==signerCommit)
  throw Error('Unapproved overnight signer registration');
 const now=readClock();
 if(!Number.isFinite(now))throw Error('Trusted signer clock missing');
 const [entry,ledger]=await Promise.all([
  readJson(SIGNED,fetcher),readJson(REVOKED,fetcher)
 ]);
 return verifyOvernightV3Grant({entry,ledger,publicKey:PEM,
  signerCommit,registered,now:new Date(now)});
}
export const overnightSignerSources=Object.freeze({
 sourceCommit:signerCommit,signedGrantUrl:SIGNED,revocationsUrl:REVOKED
});
