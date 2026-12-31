// Review fixture only. No live signer, database transport, credentials or installer.
import { createHash, createPublicKey, verify } from 'node:crypto';
export const SOURCE_SHA = '97cb2bd9f0c479091a906f830ef39b8bf75483fe2886a2c5fc4742093063c477';
export const SOURCE_BYTES = 17217;
const scope = 'fixture-install-disabled-8019';
const head = '6e9709dd269c34884dcd3442dabf5e01571f8783';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = (s, n) => typeof s === 'string' && s.length === n && /^[a-f0-9]+$/.test(s);
const fail = () => { throw new Error('dormant fixture permit rejected'); };
const canonical = x => JSON.stringify(x);
const coreKeys = ['scope','assignment','reviewCommit','permitId','sourceSha256','sourceBytes','issuedAt','expiresAt'];
const tables = ['engine_v2_mike_capacity.state','engine_v2_mike_capacity.batch','engine_v2_mike_capacity.reservation','engine_v2_mike_capacity.installation_receipt','storage.buckets','storage.objects'];
const legacy = tables.slice(0,4);
const memberSnapshot = "SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY to_jsonb(m)), '[]'::jsonb) AS rows FROM pg_auth_members m WHERE m.roleid='fixture_legacy_capacity_owner'::regrole AND m.member=(SELECT oid FROM pg_roles WHERE rolname=session_user)";
const snapshot = tables.map(t => "SELECT '"+t+"' AS relation, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)), '[]'::jsonb) AS rows FROM "+t+" r").join('\nUNION ALL\n');
const marker = 'SELECT pg_advisory_xact_lock(1840098019,48);\n';
const finish = 'RESET ROLE;\nREVOKE SET OPTION FOR mike_route_owner FROM CURRENT_USER;\n';
function exactKeys(x, keys) {
  return x !== null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).join(',') === keys.join(',');
}
function checkedCore(core, source) {
  if (!exactKeys(core,coreKeys) || core.scope!==scope || core.assignment!=='8019' || core.reviewCommit!==head ||
      !hex(core.permitId,64) || core.sourceSha256!==SOURCE_SHA || core.sourceBytes!==SOURCE_BYTES ||
      !Number.isSafeInteger(core.issuedAt) || !Number.isSafeInteger(core.expiresAt) || core.issuedAt<0 ||
      core.expiresAt<=core.issuedAt || core.expiresAt-core.issuedAt>600000 ||
      !Buffer.isBuffer(source) || source.length!==SOURCE_BYTES || sha(source)!==SOURCE_SHA) fail();
  return core;
}
export function makeFixtureCore(permitId, issuedAt, expiresAt) {
  return {scope,assignment:'8019',reviewCommit:head,permitId,sourceSha256:SOURCE_SHA,sourceBytes:SOURCE_BYTES,issuedAt,expiresAt};
}
export function composeFixturePackage(source, core) {
  checkedCore(core,source);
  const digest=sha(canonical(core));
  const expiry=String(core.expiresAt);
  const issued=String(core.issuedAt);
  const pre= [
    "DO $$ BEGIN",
    " IF current_user<>'route_dormant_migrator' OR session_user<>current_user OR current_database()<>'postgres' OR extract(epoch FROM clock_timestamp())*1000 < "+issued+" OR extract(epoch FROM clock_timestamp())*1000 >= "+expiry+" THEN RAISE EXCEPTION 'fixture principal or time rejected'; END IF;",
    " IF NOT EXISTS(SELECT 1 FROM engine_v2_mike_capacity.installation_receipt WHERE permit_id='synthetic-old-consumed') THEN RAISE EXCEPTION 'synthetic legacy receipt required'; END IF;",
    " IF EXISTS(SELECT 1 FROM engine_v2_mike_capacity.installation_receipt WHERE permit_id='"+core.permitId+"') THEN RAISE EXCEPTION 'old permit replay'; END IF;",
    "END $$;",
    // Fixture simulates the observed legacy ADMIN-only membership without granting
    // direct UPDATE/DELETE/TRUNCATE rights on the legacy ledger.
    "DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='fixture_legacy_capacity_owner'::regrole AND member=(SELECT oid FROM pg_roles WHERE rolname=current_user) AND admin_option) OR pg_has_role(current_user,'fixture_legacy_capacity_owner','SET') OR pg_has_role(current_user,'fixture_legacy_capacity_owner','USAGE') THEN RAISE EXCEPTION 'fixture legacy lock authority absent or excessive'; END IF; END $$;",
    "CREATE TEMP TABLE fixture_members_before ON COMMIT DROP AS "+memberSnapshot+";",
    "GRANT fixture_legacy_capacity_owner TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;",
    "SET LOCAL ROLE fixture_legacy_capacity_owner;",
    "LOCK TABLE "+legacy.join(',')+" IN SHARE MODE;",
    "RESET ROLE;",
    "REVOKE SET OPTION FOR fixture_legacy_capacity_owner FROM CURRENT_USER;",
    "CREATE TEMP TABLE fixture_members_after ON COMMIT DROP AS "+memberSnapshot+";",
    "DO $$ BEGIN IF pg_has_role(current_user,'fixture_legacy_capacity_owner','SET') OR pg_has_role(current_user,'fixture_legacy_capacity_owner','USAGE') OR EXISTS((SELECT * FROM pg_temp.fixture_members_before EXCEPT ALL SELECT * FROM pg_temp.fixture_members_after) UNION ALL (SELECT * FROM pg_temp.fixture_members_after EXCEPT ALL SELECT * FROM pg_temp.fixture_members_before)) THEN RAISE EXCEPTION 'fixture legacy membership changed'; END IF; END $$;",
    // SHARE blocks concurrent row mutations. Missing storage lock privilege aborts.
    "LOCK TABLE "+tables.slice(4).join(',')+" IN SHARE MODE;",
    "CREATE TEMP TABLE fixture_install_before ON COMMIT DROP AS "+snapshot+";",
    ""
  ].join('\n');
  const receipt=[
    "CREATE TABLE engine_v2_mike_github_route.fixture_install_receipt(permit_id text PRIMARY KEY, manifest_digest text UNIQUE NOT NULL, source_sha256 text NOT NULL, review_commit text NOT NULL, expires_ms bigint NOT NULL, scope text NOT NULL CHECK(scope='fixture-install-disabled-8019'));",
    "ALTER TABLE engine_v2_mike_github_route.fixture_install_receipt ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE engine_v2_mike_github_route.fixture_install_receipt FORCE ROW LEVEL SECURITY;",
    "CREATE POLICY fixture_owner_only ON engine_v2_mike_github_route.fixture_install_receipt TO mike_route_owner USING(true) WITH CHECK(true);",
    "REVOKE ALL ON engine_v2_mike_github_route.fixture_install_receipt FROM PUBLIC;",
    "INSERT INTO engine_v2_mike_github_route.fixture_install_receipt VALUES ('"+core.permitId+"','"+digest+"','"+SOURCE_SHA+"','"+head+"',"+expiry+",'"+scope+"');",
    ""
  ].join('\n');
  const post=[
    "CREATE TEMP TABLE fixture_install_after ON COMMIT DROP AS "+snapshot+";",
    "DO $$ BEGIN",
    " IF extract(epoch FROM clock_timestamp())*1000>="+expiry+" OR EXISTS((SELECT * FROM pg_temp.fixture_install_before EXCEPT ALL SELECT * FROM pg_temp.fixture_install_after) UNION ALL (SELECT * FROM pg_temp.fixture_install_after EXCEPT ALL SELECT * FROM pg_temp.fixture_install_before)) THEN RAISE EXCEPTION 'fixture legacy or evidence state changed'; END IF;",
    "END $$;",
    ""
  ].join('\n');
  const raw=source.toString('utf8');
  if(raw.split(marker).length!==2 || raw.split(finish).length!==2 || !raw.endsWith('COMMIT;\n\n')) fail();
  const sql=raw.replace(marker,()=>marker+pre).replace(finish,()=>receipt+finish).replace(/COMMIT;\n\n$/,()=>post+'COMMIT;\n');
  return {sql, manifestDigest:digest, packageSha256:sha(sql)};
}
export function verifyFixtureInstall({source, envelope, trustedPublicKey, trustedKeySha256, now}) {
  if (!exactKeys(envelope,['core','packageSha256','signature']) || !hex(envelope.packageSha256,64) ||
      typeof envelope.signature!=='string' || !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature) ||
      !hex(trustedKeySha256,64) || !Number.isSafeInteger(now)) fail();
  const core=checkedCore(envelope.core,source);
  if(now<core.issuedAt || now>=core.expiresAt) fail();
  const key=createPublicKey(trustedPublicKey);
  if(key.asymmetricKeyType!=='ed25519' || sha(key.export({type:'spki',format:'der'}))!==trustedKeySha256) fail();
  const bytes=Buffer.from(envelope.signature,'base64');
  if(bytes.length!==64 || bytes.toString('base64')!==envelope.signature || !verify(null,Buffer.from(canonical({core,packageSha256:envelope.packageSha256})),key,bytes)) fail();
  const result=composeFixturePackage(source,core);
  if(result.packageSha256!==envelope.packageSha256) fail();
  return Object.freeze({...result,permitId:core.permitId,fixtureOnly:true,liveAuthority:false});
}
