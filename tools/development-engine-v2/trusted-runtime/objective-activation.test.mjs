import test from 'node:test';
import assert from 'node:assert/strict';
import {activateAutonomousObjective} from './objective-activation.mjs';

const main='src/admin/main.tsx',css='src/admin/admin.css';
function fixture(){
 const calls=[];
 const source={sha:'a'.repeat(40),
  files:{[main]:'header\nconst mobileMenuButton = true;\nfooter',
  [css]:'.mobileMenuButton { background: navy; }'}};
 const ai={run:async()=>{calls.push('ai');return {response:JSON.stringify({tasks:[{
  objective:'Improve private mobile navigation',
  acceptance:'Authenticated browser checks verified at 390 and 820 pixels',
  targets:[{path:main,anchor:'const mobileMenuButton = true;',maxReplacementChars:200}]
 }]})}}};
 const ports={
  requireOwner:async()=>{calls.push('owner');return true},
  readSourceSnapshot:async()=>{calls.push('source');return source},
  readSignedGrant:async()=>{calls.push('signed');throw Error('Protected signed grant not published')},
  readRevocations:async()=>{calls.push('revocations');return {version:1,revokedIds:[]}},
  readSignerCommit:async()=>{calls.push('signer-commit');return 'b'.repeat(40)},
  registerManifest:async()=>{calls.push('register');throw Error('No unauthorized writes')},
  readRegistered:async()=>{calls.push('read-back');throw Error('No unauthorized reads')},
  dispatchWorkflow:async()=>{calls.push('dispatch');throw Error('No unauthorized launch')}
 };
 return {calls,source,ai,ports,args:{objective:'Premium gold navigation on private mobile dashboard',ai,
  freePlanConfirmed:true,publicKey:'trusted-runtime-key-placeholder',ports}};
}
test('unissued grant prevents registration and workflow launch',async()=>{
 const x=fixture();
 await assert.rejects(activateAutonomousObjective(x.args),/Protected signed grant not published/);
 assert(x.calls.includes('ai'));
 assert(!x.calls.includes('register')&&!x.calls.includes('dispatch'));
});
test('owner denial stops before reading source or requesting AI',async()=>{
 const x=fixture();x.ports.requireOwner=async()=>false;
 await assert.rejects(activateAutonomousObjective(x.args),/Verified owner/);
 assert(!x.calls.includes('source')&&!x.calls.includes('ai'));
});
test('invalid inspected source cannot be used to fabricate a signed assignment',async()=>{
 const x=fixture();x.source.sha='untrusted';
 await assert.rejects(activateAutonomousObjective(x.args),/snapshot unavailable/);
 assert(!x.calls.includes('ai')&&!x.calls.includes('register'));
});
test('missing durable or identity ports prevent activation',async()=>{
 const x=fixture();delete x.ports.readRegistered;
 await assert.rejects(activateAutonomousObjective(x.args),/not configured/);
 assert.equal(x.calls.length,0);
});
test('model cannot secretly request different protected files',async()=>{
 const x=fixture();x.ai.run=async()=>({response:JSON.stringify({tasks:[{
 objective:'Edit protected backend',acceptance:'Attempt to change a backend file not in approved scope',
 targets:[{path:'netlify/functions/crm.mjs',anchor:'const mobileMenuButton = true;',maxReplacementChars:200}]
 }]})});
 await assert.rejects(activateAutonomousObjective(x.args),/anchor/);
 assert(!x.calls.includes('signed')&&!x.calls.includes('register'));
});
