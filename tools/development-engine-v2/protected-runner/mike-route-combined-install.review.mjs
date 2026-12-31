// Review-only combined fixture composer. No live SQL submission, credential or signer.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {composeFixturePackage,makeFixtureCore} from './mike-route-install-permit.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const H=/^[0-9a-f]{64}$/;
const need=x=>{if(!x)throw Error('combined dormant fixture held')};
const equalKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).join(',')===ks.join(',');
export const pins=Object.freeze({
 dormant:['97cb2bd9f0c479091a906f830ef39b8bf75483fe2886a2c5fc4742093063c477',17217],
 identity:['9aa235ead5da37fa55d0cf6f4db8d1e24eb887d5f157340fff7e8cafc7ba3b9b',5070],
 policies:['ef2228ea21a1248360811b7b6960df466614a299ee818499a8b0ff5ffda76db0',3876]
});
const sourceKeys=Object.keys(pins);
const scope='fixture-install-disabled-8019-combined-v2';
const reviewedBase='552f1b08a339dc98e0aac56b88fd1a19b3773fca';
const coreKeys=['scope','assignment','reviewedBase','permitId','sourceDigests','issuedAt','expiresAt'];
const digests=()=>Object.fromEntries(sourceKeys.map(k=>[k,pins[k][0]]));
const names=['mike_route_anon_create_guard','mike_route_anon_read_guard','mike_route_create','mike_route_create_guard','mike_route_delete_guard','mike_route_read','mike_route_read_guard','mike_route_update_guard'];
const list=names.map(x=>"'"+x+"'").join(',');
const one=(s,needle,value)=>{need(s.split(needle).length===2);return s.replace(needle,()=>value)};
const schema='engine_v2_mike_github_route';
const finish='RESET ROLE;\nREVOKE SET OPTION FOR mike_route_owner FROM CURRENT_USER;\n';
const snap="SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY to_jsonb(p)),'[]'::jsonb) AS rows FROM pg_policy p WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)<>'mike_route_'";
const fixturePolicyGuard=[
 "DO $$ BEGIN",
 " IF session_user<>'route_dormant_migrator' OR current_user<>session_user OR current_database()<>'postgres'",
 " OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity AND relowner=current_user::regrole)",
 " OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='alpha-v2-mike-evidence' AND public IS FALSE)",
 " OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%')",
 " OR EXISTS(SELECT 1 FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_')",
 " OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('authenticated','anon') AND rolcanlogin)",
 " OR NOT has_schema_privilege('authenticated','auth','USAGE') OR NOT has_function_privilege('authenticated','auth.uid()','EXECUTE')",
 " OR NOT has_schema_privilege('authenticated','"+schema+"','USAGE')",
 " OR NOT has_function_privilege('authenticated','"+schema+".storage_allowed_v2(text,text,text,uuid)','EXECUTE')",
 " OR has_function_privilege('anon','"+schema+".storage_allowed_v2(text,text,text,uuid)','EXECUTE')",
 " THEN RAISE EXCEPTION 'combined disposable policy prerequisites not established'; END IF;",
 "END $$;\n"
].join('\n');
export function makeCombinedFixtureCore(permitId,issuedAt,expiresAt){
 return {scope,assignment:'8019',reviewedBase,permitId,sourceDigests:digests(),issuedAt,expiresAt};
}
function checked(sources,c){
 need(equalKeys(sources,sourceKeys)&&sourceKeys.every(k=>Buffer.isBuffer(sources[k])&&sources[k].length===pins[k][1]&&sha(sources[k])===pins[k][0]));
 need(equalKeys(c,coreKeys)&&c.scope===scope&&c.assignment==='8019'&&c.reviewedBase===reviewedBase&&H.test(c.permitId)&&equalKeys(c.sourceDigests,sourceKeys)&&sourceKeys.every(k=>c.sourceDigests[k]===pins[k][0])
   &&Number.isSafeInteger(c.issuedAt)&&Number.isSafeInteger(c.expiresAt)&&c.issuedAt>=0&&c.expiresAt>c.issuedAt&&c.expiresAt-c.issuedAt<=600000);
}
export function composeCombinedFixture(sources,c){
 checked(sources,c);
 const manifestDigest=sha(JSON.stringify(c));
 const base=composeFixturePackage(sources.dormant,makeFixtureCore(c.permitId,c.issuedAt,c.expiresAt));
 let sql=base.sql;
 const policySource=sources.policies.toString('utf8');
 const start='-- BEGIN EXACT EIGHT POLICY STATEMENTS\n',end='-- END EXACT EIGHT POLICY STATEMENTS\n';
 need(policySource.split(start).length===2&&policySource.split(end).length===2);
 const body=policySource.split(start)[1].split(end)[0];
 need((body.match(/^CREATE POLICY /gm)||[]).length===8&&policySource.includes("supautils.policy_grants"));
 // The actual managed provider guard is not simulated. Only the policy body is
 // executed under the explicitly synthetic owner. The fixture requires the old
 // restricted migrator and a different signed scope. It cannot install live.
 const marker='CREATE TEMP TABLE fixture_install_before ON COMMIT DROP AS ';
 const i=sql.indexOf(marker);need(i>0);
 sql=sql.slice(0,i)+
 "DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_') THEN RAISE EXCEPTION 'route policy collision'; END IF; END $$;\n"+
 "CREATE TEMP TABLE fixture_policies_before ON COMMIT DROP AS "+snap+";\n"+sql.slice(i);
 // Replace the old fixture receipt, never count it as a second installed permit.
 const receiptStart='CREATE TABLE '+schema+'.fixture_install_receipt(';
 const r=sql.indexOf(receiptStart), stop=sql.indexOf(finish,r);need(r>0&&stop>r);
 const receipt=[
 sources.identity.toString('utf8'),
 "CREATE TABLE "+schema+".combined_install_receipt(permit_id text PRIMARY KEY, manifest_digest text UNIQUE NOT NULL, source_digests jsonb NOT NULL, review_base text NOT NULL, expires_ms bigint NOT NULL, scope text NOT NULL CHECK(scope='"+scope+"'));",
 "ALTER TABLE "+schema+".combined_install_receipt ENABLE ROW LEVEL SECURITY;",
 "ALTER TABLE "+schema+".combined_install_receipt FORCE ROW LEVEL SECURITY;",
 "CREATE POLICY owner_only ON "+schema+".combined_install_receipt TO mike_route_owner USING(true) WITH CHECK(true);",
 "REVOKE ALL ON "+schema+".combined_install_receipt FROM PUBLIC,authenticated,anon;",
 "INSERT INTO "+schema+".combined_install_receipt VALUES ('"+c.permitId+"','"+manifestDigest+"','"+JSON.stringify(c.sourceDigests)+"','"+reviewedBase+"',"+c.expiresAt+",'"+scope+"');",
 "DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM "+schema+".installation WHERE singleton AND NOT enabled) OR NOT EXISTS(SELECT 1 FROM "+schema+".storage_identity WHERE singleton AND approved_session IS NULL AND approved_session_oid IS NULL) OR EXISTS(SELECT 1 FROM "+schema+".reservation) OR EXISTS(SELECT 1 FROM "+schema+".operation) OR EXISTS(SELECT 1 FROM "+schema+".storage_scope) OR (SELECT count(*) FROM "+schema+".combined_install_receipt)<>1 THEN RAISE EXCEPTION 'non-dormant combined fixture'; END IF; END $$;",
 // The migration principal must resolve the helper when creating policy
 // expressions. Temporary schema USAGE only, revoked before the same commit.
 "GRANT USAGE ON SCHEMA "+schema+" TO SESSION_USER;",
 "RESET ROLE;",
 fixturePolicyGuard,body,
 "SET LOCAL ROLE mike_route_owner;",
 "REVOKE USAGE ON SCHEMA "+schema+" FROM SESSION_USER;",
 finish,
 ""
 ].join('\n');
 sql=sql.slice(0,r)+receipt+sql.slice(stop+finish.length);
 const post=[
 "CREATE TEMP TABLE fixture_policies_after ON COMMIT DROP AS "+snap+";",
 "DO $$ BEGIN",
 " IF EXISTS((SELECT * FROM pg_temp.fixture_policies_before EXCEPT ALL SELECT * FROM pg_temp.fixture_policies_after) UNION ALL (SELECT * FROM pg_temp.fixture_policies_after EXCEPT ALL SELECT * FROM pg_temp.fixture_policies_before))",
 " OR (SELECT array_agg(polname::text ORDER BY polname::text) FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_') IS DISTINCT FROM ARRAY["+list+"]",
 " OR has_schema_privilege(session_user,'"+schema+"','USAGE') OR pg_has_role(session_user,'mike_route_owner','SET') OR pg_has_role(session_user,'mike_route_owner','USAGE')",
 " THEN RAISE EXCEPTION 'combined fixture policy or privilege drift'; END IF;",
 "END $$;\n"
 ].join('\n');
 need(sql.endsWith('COMMIT;\n')&&!/DO \$(?!\$)|END \$;/.test(sql));
 sql=sql.slice(0,-'COMMIT;\n'.length)+post+'COMMIT;\n';
 return Object.freeze({sql,manifestDigest,packageSha256:sha(sql),fixtureOnly:true,liveAuthority:false,managedProviderGuardTested:false});
}
export function verifyCombinedFixture({sources,envelope,trustedPublicKey,trustedKeySha256,now}){
 need(equalKeys(envelope,['core','packageSha256','signature'])&&H.test(envelope.packageSha256)&&H.test(trustedKeySha256)&&Number.isSafeInteger(now));
 checked(sources,envelope.core);need(now>=envelope.core.issuedAt&&now<envelope.core.expiresAt);
 const key=createPublicKey(trustedPublicKey);need(key.asymmetricKeyType==='ed25519'&&sha(key.export({type:'spki',format:'der'}))===trustedKeySha256);
 need(typeof envelope.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature));
 const sig=Buffer.from(envelope.signature,'base64');need(sig.length===64&&sig.toString('base64')===envelope.signature);
 need(verify(null,Buffer.from(JSON.stringify({core:envelope.core,packageSha256:envelope.packageSha256})),key,sig));
 const result=composeCombinedFixture(sources,envelope.core);need(result.packageSha256===envelope.packageSha256);
 return result;
}
