// Review-only runtime identity and origin checks. Never creates roles, connects,
// sets configuration or authorizes activation. Catalog data must be gathered by
// an independently trusted collector on the physical transaction connection.
const project='zkmpjxqalntloinlaxmh';
const host='db.'+project+'.supabase.co';
const freeze=Object.freeze;
const role=(binding,login,effective,schema,functions)=>freeze({binding,login,effective,schema,functions:freeze(functions)});
export const ports=freeze([
 role('MIKE_CAPACITY_TELEMETRY_DB','mike_capacity_telemetry_login_review','mike_capacity_telemetry_review','engine_v2_mike_capacity',['publish_batch(text, text, timestamp with time zone, timestamp with time zone, timestamp with time zone, jsonb)']),
 role('MIKE_CAPACITY_RESERVATION_DB','mike_capacity_reservation_login_review','mike_capacity_reservation_review','engine_v2_mike_capacity',['lookup(text)','reserve(text, jsonb)','resume(text, jsonb)']),
 role('MIKE_CAPACITY_ACCOUNTING_DB','mike_capacity_accounting_login_review','mike_capacity_accounting_review','engine_v2_mike_capacity',['record_terminal(text, text, timestamp with time zone, timestamp with time zone)','settle(text, text)']),
 role('MIKE_PILOT_DEBIT_DB','mike_pilot_debit_login_review','mike_pilot_debit_review','engine_v2_mike_pilot_review',['debit_once(text, text, integer, text)']),
 role('MIKE_PILOT_ATTEST_DB','mike_pilot_attest_login_review','mike_pilot_attest_review','engine_v2_mike_pilot_review',['attest_terminal(text, integer, text, text, text, timestamp with time zone, text, text, bigint)'])
]);
export const originalHyperdrives=freeze({
 ALPHA_V2_QUEUE:'c5e56e021f5b44b3b491a88cf825ac36',
 MIKE_EVIDENCE_FINISHER_DB:'36a4d51e62dd4e39b77810eedd19bfcc',
 MIKE_EVIDENCE_REGISTRAR_DB:'d2e0689e04104b75913e3348844c46be'
});
const exact=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const set=(x,y)=>Array.isArray(x)&&x.length===y.length&&new Set(x).size===x.length&&y.every(v=>x.includes(v));
const state=(matches,reason)=>freeze({catalogMatches:matches,reason,liveConnectionVerified:false,providerHardBoundsVerified:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false,hold:true});
const id=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const flags=['login','inherit','superuser','createDb','createRole','replication','bypassRls','connectionLimit'];
function roleFlags(v,isLogin){return exact(v,flags)&&v.login===isLogin&&v.inherit===false&&v.superuser===false&&v.createDb===false&&v.createRole===false&&v.replication===false&&v.bypassRls===false&&v.connectionLimit===(isLogin?1:-1);}
const fields=['binding','sessionUser','currentUser','database','loginFlags','effectiveFlags','memberships','effectiveMemberships','loginSchemas','effectiveSchemas','loginFunctions','effectiveFunctions','loginTables','effectiveTables','loginSequences','effectiveSequences','loginDatabaseCreate','effectiveDatabaseCreate','loginTemp','effectiveTemp','loginSchemaCreate','effectiveSchemaCreate'];
export function reviewIdentityReadback(p){
 try{
  if(!exact(p,fields))return state(false,'unexpected readback fields');
  const r=ports.find(x=>x.binding===p.binding);
  if(!r||p.sessionUser!==r.login||p.currentUser!==r.effective||p.database!=='postgres'||!roleFlags(p.loginFlags,true)||!roleFlags(p.effectiveFlags,false))return state(false,'wrong authenticated identity or role attributes');
  const m=p.memberships;
  if(!Array.isArray(m)||m.length!==1||!exact(m[0],['role','admin','inherit','set'])||m[0].role!==r.effective||m[0].admin!==false||m[0].inherit!==false||m[0].set!==true||!set(p.effectiveMemberships,[]))return state(false,'role membership is not isolated');
  if(p.loginTemp!==false||p.effectiveTemp!==false)return state(false,'PUBLIC or direct TEMP privilege remains');
  if(p.loginDatabaseCreate!==false||p.effectiveDatabaseCreate!==false||!set(p.loginSchemaCreate,[])||!set(p.effectiveSchemaCreate,[]))return state(false,'DDL privilege remains');
  if(!set(p.loginSchemas,['public'])||!set(p.effectiveSchemas,['public',r.schema])||!set(p.loginFunctions,[])||!set(p.effectiveFunctions,r.functions.map(f=>r.schema+'.'+f)))return state(false,'unexpected non-system schema or routine access');
  if(![p.loginTables,p.effectiveTables,p.loginSequences,p.effectiveSequences].every(x=>x===0))return state(false,'direct table, column or sequence access remains');
  return state(true,'isolated catalog claims only; SQL resource enforcement and trusted live readback still required');
 }catch{return state(false,'invalid catalog');}
}
// No access to secret values. Requires independently collected binding IDs and
// configuration metadata, not simply distinct JS function references.
export function reviewOrigins(input){
 try{
  if(!exact(input,['projectRef','originalBindings','proposed','capacityGate','pilotGate'])||input.projectRef!==project||input.capacityGate!=='0'||input.pilotGate!=='0'||!exact(input.originalBindings,Object.keys(originalHyperdrives))||Object.entries(originalHyperdrives).some(([k,v])=>input.originalBindings[k]!==v)||!Array.isArray(input.proposed)||input.proposed.length!==ports.length)return state(false,'baseline or disabled gate mismatch');
  const seen=new Set(Object.values(originalHyperdrives)), names=new Set();
  for(const x of input.proposed){
   if(!exact(x,['binding','bindingId','configId','originHost','originPort','database','username','cachingDisabled','tlsMode','softConnectionLimit']))return state(false,'unexpected origin metadata');
   const r=ports.find(r=>r.binding===x.binding);
   if(!r||names.has(x.binding)||!id(x.bindingId)||x.bindingId!==x.configId||seen.has(x.bindingId)||x.originHost!==host||x.originPort!==5432||x.database!=='postgres'||x.username!==r.login||x.cachingDisabled!==true||x.tlsMode!=='verify-full'||x.softConnectionLimit!==5)return state(false,'origin configuration mismatch or reused Hyperdrive');
   names.add(x.binding);seen.add(x.bindingId);
  }
  return state(true,'metadata only; soft pool limit is not a hard resource cap');
 }catch{return state(false,'invalid origin configuration');}
}
// Fixed, read-only PostgreSQL 17 collector for use INSIDE the same transaction
// after SET LOCAL ROLE (never from a user-supplied query). Excludes PostgreSQL
// system namespaces, not PUBLIC grants. Does not prove arbitrary SQL is bounded.
export const IDENTITY_SQL=`WITH ids AS (
 SELECT 'login' AS kind, r.* FROM pg_catalog.pg_roles r WHERE rolname=session_user
 UNION ALL SELECT 'effective',r.* FROM pg_catalog.pg_roles r WHERE rolname=current_user
), ns AS (
 SELECT oid,nspname FROM pg_catalog.pg_namespace WHERE left(nspname,3)<>'pg_' AND nspname<>'information_schema'
), a AS (
 SELECT i.kind,jsonb_build_object(
 'login',rolcanlogin,'inherit',rolinherit,'superuser',rolsuper,'createDb',rolcreatedb,
 'createRole',rolcreaterole,'replication',rolreplication,'bypassRls',rolbypassrls,'connectionLimit',rolconnlimit) AS flags,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('role',r.rolname,'admin',m.admin_option,'inherit',m.inherit_option,'set',m.set_option) ORDER BY r.rolname)
 FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid WHERE m.member=i.oid),'[]'::jsonb) AS membership,
 COALESCE((SELECT jsonb_agg(n.nspname ORDER BY n.nspname) FROM ns n WHERE has_schema_privilege(i.oid,n.oid,'USAGE')),'[]'::jsonb) AS schemas,
 COALESCE((SELECT jsonb_agg(n.nspname ORDER BY n.nspname) FROM ns n WHERE has_schema_privilege(i.oid,n.oid,'CREATE')),'[]'::jsonb) AS schema_create,
 COALESCE((SELECT jsonb_agg(n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')' ORDER BY n.nspname,p.proname,p.oid)
 FROM pg_catalog.pg_proc p JOIN ns n ON p.pronamespace=n.oid WHERE has_schema_privilege(i.oid,n.oid,'USAGE') AND has_function_privilege(i.oid,p.oid,'EXECUTE')),'[]'::jsonb) AS funcs,
 (SELECT count(*) FROM pg_catalog.pg_class c JOIN ns n ON n.oid=c.relnamespace WHERE CASE WHEN c.relkind IN ('r','p','v','m','f') AND has_schema_privilege(i.oid,n.oid,'USAGE') THEN
 (has_table_privilege(i.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR has_any_column_privilege(i.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) ELSE false END) AS tables,
 (SELECT count(*) FROM pg_catalog.pg_class c JOIN ns n ON n.oid=c.relnamespace WHERE CASE WHEN c.relkind='S' AND has_schema_privilege(i.oid,n.oid,'USAGE') THEN has_sequence_privilege(i.oid,c.oid,'USAGE,SELECT,UPDATE') ELSE false END) AS sequences,
 has_database_privilege(i.oid,current_database(),'CREATE') AS db_create,
 has_database_privilege(i.oid,current_database(),'TEMP') AS temp
 FROM ids i
) SELECT jsonb_build_object('sessionUser',session_user,'currentUser',current_user,'database',current_database(),
 'loginFlags',l.flags,'effectiveFlags',e.flags,'memberships',l.membership,
 'effectiveMemberships',(SELECT coalesce(jsonb_agg(x->>'role'),'[]') FROM jsonb_array_elements(e.membership) AS x),
 'loginSchemas',l.schemas,'effectiveSchemas',e.schemas,'loginFunctions',l.funcs,'effectiveFunctions',e.funcs,
 'loginTables',l.tables,'effectiveTables',e.tables,'loginSequences',l.sequences,'effectiveSequences',e.sequences,
 'loginDatabaseCreate',l.db_create,'effectiveDatabaseCreate',e.db_create,'loginTemp',l.temp,'effectiveTemp',e.temp,
 'loginSchemaCreate',l.schema_create,'effectiveSchemaCreate',e.schema_create) FROM a l CROSS JOIN a e WHERE l.kind='login' AND e.kind='effective'`;
