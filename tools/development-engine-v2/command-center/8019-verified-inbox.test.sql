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
 key text := 'alpha-v2/private-evidence/8019/receipt.json';
BEGIN
 IF has_table_privilege('anon','engine_v2.command_center_8019_completion','INSERT')
 OR has_table_privilege('authenticated','engine_v2.command_center_8019_completion','INSERT')
 OR has_function_privilege('authenticated','engine_v2.command_center_8019_completion_notice()','EXECUTE') THEN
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
 INSERT INTO engine_v2.command_center_8019_completion VALUES ('8019',digest,key);
 INSERT INTO engine_v2.command_center_8019_completion VALUES ('8019',digest,key)
 ON CONFLICT (assignment_id) DO NOTHING;
 IF (SELECT count(*) FROM engine_v2.command_center_notifications
     WHERE event_key='alpha:8019:verified') <> 2 THEN
  RAISE EXCEPTION 'Expected exactly one completion notice per owner';
 END IF;
END
$test$;
