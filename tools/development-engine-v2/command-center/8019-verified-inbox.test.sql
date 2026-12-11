CREATE SCHEMA engine_v2;
CREATE ROLE anon;
CREATE ROLE authenticated;
GRANT USAGE ON SCHEMA engine_v2 TO anon, authenticated;
CREATE TABLE engine_v2.command_center_owners (user_id uuid PRIMARY KEY);
CREATE TABLE engine_v2.command_center_notifications (
 owner_id uuid NOT NULL, event_key text NOT NULL, title text NOT NULL, message text NOT NULL,
 PRIMARY KEY (owner_id, event_key)
);
INSERT INTO engine_v2.command_center_owners VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002');

\ir 8019-verified-inbox.review.sql

DO $test$
DECLARE
 digest text := repeat('a',64);
 manifest text := repeat('c',64);
 claim uuid := '00000000-0000-0000-0000-000000000003';
 registration jsonb;
 signer_commit text := repeat('d',40);
 key text := 'alpha-v2/private-evidence/8019/receipt.json';
BEGIN
 IF has_table_privilege('anon','engine_v2.command_center_8019_completion','INSERT')
 OR has_table_privilege('authenticated','engine_v2.command_center_8019_completion','INSERT')
 OR has_function_privilege('authenticated','engine_v2.command_center_8019_completion_notice()','EXECUTE')
 OR has_function_privilege('authenticated','engine_v2.command_center_finish_8019(text,text,text,uuid)','EXECUTE')
 OR has_function_privilege('anon','engine_v2.command_center_finish_8019(text,text,text,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','engine_v2.command_center_register_8019(text,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Application roles must not publish receipts';
 END IF;
 BEGIN
  INSERT INTO engine_v2.command_center_8019_completion VALUES ('8018',digest,key);
  RAISE EXCEPTION 'Unexpected assignment accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
  INSERT INTO engine_v2.command_center_8019_completion VALUES ('8019','invalid',key);
  RAISE EXCEPTION 'Invalid digest accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 IF EXISTS (SELECT FROM engine_v2.command_center_notifications) THEN
  RAISE EXCEPTION 'Rejected receipts must not notify owners';
 END IF;
 BEGIN
  PERFORM engine_v2.command_center_finish_8019(digest,key,manifest,claim);
  RAISE EXCEPTION 'Unregistered execution accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> '8019 execution lease or manifest differs' THEN RAISE; END IF;
 END;
 registration := engine_v2.command_center_register_8019(manifest,signer_commit);
 claim := (registration->>'lease')::uuid;
 IF registration->>'instanceId' <> 'alpha-v2-8019-' || manifest
 OR registration IS DISTINCT FROM engine_v2.command_center_register_8019(manifest,signer_commit) THEN
  RAISE EXCEPTION 'Repeat registration changed workflow identity';
 END IF;
 BEGIN
  PERFORM engine_v2.command_center_register_8019(repeat('a',64),signer_commit);
  RAISE EXCEPTION 'Conflicting registration accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Conflicting assignment 8019 registration' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM engine_v2.command_center_finish_8019(digest,key,manifest,
   '00000000-0000-0000-0000-000000000004');
  RAISE EXCEPTION 'Stale execution accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> '8019 execution lease or manifest differs' THEN RAISE; END IF;
 END;
 IF EXISTS (SELECT FROM engine_v2.command_center_notifications) THEN
  RAISE EXCEPTION 'Rejected leases must not notify owners';
 END IF;
 IF engine_v2.command_center_finish_8019(digest,key,manifest,claim)->>'visualEvidenceDigest' <> digest
 OR engine_v2.command_center_finish_8019(digest,key,manifest,claim)->>'status' <> 'verified' THEN
  RAISE EXCEPTION 'Expected original receipt on retry';
 END IF;
 BEGIN
  PERFORM engine_v2.command_center_finish_8019(repeat('b',64),key,manifest,claim);
  RAISE EXCEPTION 'Unexpected conflicting receipt accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Conflicting assignment 8019 receipt' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM engine_v2.command_center_notifications
     WHERE event_key='alpha:8019:verified') <> 2 THEN
  RAISE EXCEPTION 'Expected exactly one completion notice per owner';
 END IF;
END
$test$;

\ir mike-evidence-runtime.review.sql

DO $test$
DECLARE
 manifest text := repeat('c',64);
 signer text := repeat('d',40);
 digest text := repeat('a',64);
 first_run jsonb;
 second_run jsonb;
BEGIN
 first_run := engine_v2.command_center_register_mike_evidence('8019',manifest,signer);
 second_run := engine_v2.command_center_register_mike_evidence('8020',manifest,signer);
 IF first_run->>'instanceId' = second_run->>'instanceId'
 OR second_run IS DISTINCT FROM engine_v2.command_center_register_mike_evidence('8020',manifest,signer)
 OR has_function_privilege('authenticated','engine_v2.command_center_register_mike_evidence(text,text,text)','EXECUTE')
 OR has_function_privilege('anon','engine_v2.command_center_finish_mike_evidence(text,text,text,text,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected shared registration or application access';
 END IF;
 BEGIN
  PERFORM engine_v2.command_center_finish_mike_evidence('8020',digest,
   'alpha-v2/private-evidence/8020/receipt.json',manifest,(first_run->>'lease')::uuid);
  RAISE EXCEPTION 'Cross-assignment lease accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Mike execution lease or manifest differs' THEN RAISE; END IF;
 END;
 PERFORM engine_v2.command_center_finish_mike_evidence('8020',digest,
  'alpha-v2/private-evidence/8020/receipt.json',manifest,(second_run->>'lease')::uuid);
 IF (SELECT count(*) FROM engine_v2.command_center_8019_completion) <> 2
 OR (SELECT count(*) FROM engine_v2.command_center_notifications WHERE event_key='alpha:8020:verified') <> 2 THEN
  RAISE EXCEPTION 'Expected separate receipts and one 8020 notice per owner';
 END IF;
END
$test$;

CREATE ROLE alpha_v2_mike_evidence_registrar NOLOGIN;
\ir mike-evidence-registration-read.review.sql

DO $readtest$
DECLARE
 registered jsonb := engine_v2.command_center_register_mike_evidence('8020',repeat('c',64),repeat('d',40));
BEGIN
 IF engine_v2.command_center_read_mike_evidence_registration('8020',repeat('c',64),(registered->>'lease')::uuid)->>'signerCommit'
  IS DISTINCT FROM repeat('d',40)
 OR engine_v2.command_center_read_mike_evidence_registration('8019',repeat('c',64),(registered->>'lease')::uuid) IS NOT NULL
 OR has_function_privilege('authenticated','engine_v2.command_center_read_mike_evidence_registration(text,text,uuid)','EXECUTE')
 OR NOT has_function_privilege('alpha_v2_mike_evidence_registrar','engine_v2.command_center_read_mike_evidence_registration(text,text,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'Mike registration verification permissions or lease isolation failed';
 END IF;
END
$readtest$;

\ir mike-evidence-predecessor.review.sql
DO $predecessor$
BEGIN
 IF engine_v2.command_center_read_mike_8019_predecessor(repeat('d',40))->>'receiptKey'
  IS DISTINCT FROM 'alpha-v2/private-evidence/8019/receipt.json'
 OR engine_v2.command_center_read_mike_8019_predecessor(repeat('e',40)) IS NOT NULL
 OR has_function_privilege('authenticated','engine_v2.command_center_read_mike_8019_predecessor(text)','EXECUTE')
 OR NOT has_function_privilege('alpha_v2_mike_evidence_registrar','engine_v2.command_center_read_mike_8019_predecessor(text)','EXECUTE') THEN
  RAISE EXCEPTION 'Mike predecessor receipt or permissions differ';
 END IF;
END
$predecessor$;
