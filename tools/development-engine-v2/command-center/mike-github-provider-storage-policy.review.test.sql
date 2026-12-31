-- Disposable continuation of the PR48 isolated PG job. The future plan/debit
-- tables below are deliberately minimal fixture shapes, NOT migrations.
\set ON_ERROR_STOP on
CREATE ROLE mike_github_capture_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE SCHEMA engine_v2_mike_github_capture AUTHORIZATION mike_github_capture_owner;
CREATE SCHEMA engine_v2_mike_pilot;
CREATE TABLE engine_v2_mike_pilot.pilot(singleton bool PRIMARY KEY,enabled bool NOT NULL,retired bool NOT NULL,grant_digest text,manifest_digest text,expires_at timestamptz);
INSERT INTO engine_v2_mike_pilot.pilot VALUES(true,false,false,repeat('a',64),repeat('b',64),clock_timestamp()+interval '10 minutes');
CREATE TABLE engine_v2_mike_pilot.debit(slot int PRIMARY KEY,operation_digest text,request_id text,outcome text);
GRANT USAGE ON SCHEMA engine_v2_mike_pilot,auth TO mike_github_capture_owner;
GRANT SELECT ON ALL TABLES IN SCHEMA engine_v2_mike_pilot TO mike_github_capture_owner;
SET ROLE mike_github_capture_owner;
CREATE TABLE engine_v2_mike_github_capture.slot_plan(slot int PRIMARY KEY,ledger_slot int UNIQUE NOT NULL,phase text,commit_sha text,version text,width int,run_nonce text,grant_digest text,manifest_digest text,operation_digest text,release_digest text,run_id text,check_run_id text,valid_until timestamptz,revoked bool);
CREATE TABLE engine_v2_mike_github_capture.claim(slot int PRIMARY KEY,grant_digest text,manifest_digest text,operation_digest text,release_digest text,run_nonce text,run_id text,check_run_id text);
RESET ROLE;
CREATE TABLE storage.buckets(id text PRIMARY KEY,public bool NOT NULL);
INSERT INTO storage.buckets VALUES('alpha-v2-mike-evidence',false);
-- Historical access policy stays intact, and an intentionally too-broad
-- synthetic policy proves the restrictive guard closes the new namespace.
CREATE POLICY fixture_unrelated_select ON storage.objects FOR SELECT TO authenticated USING(bucket_id='alpha-v2-mike-evidence');
CREATE POLICY fixture_unrelated_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='alpha-v2-mike-evidence');
CREATE POLICY fixture_unrelated_update ON storage.objects FOR UPDATE TO authenticated USING(bucket_id='alpha-v2-mike-evidence');
CREATE POLICY fixture_unrelated_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='alpha-v2-mike-evidence');
INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence','historical-fixture.png');
CREATE ROLE mike_provider_writer_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE authenticated;
CREATE ROLE mike_provider_reader_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE authenticated;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE session_user WHEN 'mike_provider_writer_fixture' THEN '11111111-1111-1111-1111-111111111111'::uuid WHEN 'mike_provider_reader_fixture' THEN '22222222-2222-2222-2222-222222222222'::uuid ELSE NULL END
$$;
