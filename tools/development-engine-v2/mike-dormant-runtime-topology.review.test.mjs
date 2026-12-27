import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewDormantRuntimeCatalog,reviewProposedCapacityBindingNames} from './mike-dormant-runtime-topology.review.mjs';
const base=()=>JSON.parse(readFileSync(new URL('./mike-dormant-runtime-topology.review.fixture.json',import.meta.url),'utf8'));
const roles={MIKE_CAPACITY_TELEMETRY_DB:'mike_capacity_telemetry_review',MIKE_CAPACITY_RESERVATION_DB:'mike_capacity_reservation_review',MIKE_CAPACITY_ACCOUNTING_DB:'mike_capacity_accounting_review'};
const proposal=b=>({bindings:[...structuredClone(b.bindings),...Object.keys(roles).map(name=>({name,type:'hyperdrive'})),{name:'ALPHA_V2_MIKE_CAPACITY_REVIEW_ENABLED',type:'plain_text'}],roleAssignments:{...roles},capacityGate:'0'});
function check(r,ok){assert.equal(r.metadataMatches,ok);assert.equal(r.runtimeIdentityVerified,false);assert.equal(r.bindingValuesVerified,false);assert.equal(r.executionAuthorized,false);assert.equal(r.activationAuthorized,false);assert.equal(r.migrationAuthorized,false);}
test('sanitized live catalog snapshot matches dormant metadata only',()=>check(reviewDormantRuntimeCatalog(base()),true));
test('all 29 original metadata declarations plus 3 distinct proposed ports and off gate',()=>{const b=base();check(reviewProposedCapacityBindingNames(b,proposal(b)),true);});
for(const [name,mutate] of [
 ['wrong deployment',b=>b.observedDeployment='other'],
 ['wrong version',b=>b.observedVersion='other'],
 ['lost binding',b=>b.bindings.pop()],
 ['changed binding type',b=>b.bindings[0].type='secret_text'],
 ['duplicate binding',b=>b.bindings[1]=b.bindings[0]],
 ['new unexpected binding',b=>b.bindings.push({name:'INJECT',type:'plain_text'})],
 ['runtime role login',b=>b.catalog.roles[0].login=true],
 ['superuser granted',b=>b.catalog.roles[0].super=true],
 ['RLS bypass',b=>b.catalog.roles[0].bypassRls=true],
 ['inherit privileges',b=>b.catalog.roles[0].inherit=true],
 ['new role member',b=>b.catalog.roles[0].member.push('runtime')],
 ['unexpected function',b=>b.catalog.roles[0].functions.push('reserve')],
 ['direct table access',b=>b.catalog.roles[0].directTablePrivileges=1],
 ['missing role',b=>b.catalog.roles.pop()],
 ['public execute',b=>b.catalog.publicExecute=1],
 ['public schema usage',b=>b.catalog.publicSchemaUsage=1],
 ['RLS disabled',b=>b.catalog.tables[0].rls=false],
 ['RLS force disabled',b=>b.catalog.tables[0].forced=false],
 ['missing table',b=>b.catalog.tables.pop()]
])test(name,()=>{const b=base();mutate(b);check(reviewDormantRuntimeCatalog(b),false);});
for(const [name,mutate] of [
 ['new gate active',p=>p.capacityGate='1'],
 ['existing binding dropped',p=>p.bindings.shift()],
 ['existing binding retyped',p=>p.bindings[0].type='plain_text'],
 ['proposed role swapped',p=>p.roleAssignments.MIKE_CAPACITY_TELEMETRY_DB=roles.MIKE_CAPACITY_ACCOUNTING_DB],
 ['owner role granted',p=>p.roleAssignments.MIKE_CAPACITY_TELEMETRY_DB='mike_capacity_owner_review'],
 ['reuse existing binding',p=>p.bindings[p.bindings.length-2].name='ALPHA_V2_QUEUE'],
 ['missing port',p=>p.bindings.splice(p.bindings.length-2,1)],
 ['wrong new type',p=>p.bindings[p.bindings.length-2].type='plain_text']
])test(name,()=>{const b=base(),p=proposal(b);mutate(p);check(reviewProposedCapacityBindingNames(b,p),false);});
