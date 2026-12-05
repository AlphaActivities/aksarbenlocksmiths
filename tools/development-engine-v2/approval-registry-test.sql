\set ON_ERROR_STOP on
begin;
create role alpha_v2_runner;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema engine_v2;
grant usage on schema engine_v2 to alpha_v2_runner,anon,authenticated,service_role;
create table engine_v2.dynamic_batches(batch_id text primary key);
\ir approval-registry.sql
insert into engine_v2.dynamic_batches values ('907'),('908');
insert into engine_v2.approval_registry values ('907',repeat('a',40));
set local role alpha_v2_runner;
do $$
begin
 if (select approval_commit from engine_v2.approval_registry where batch_id='907') is distinct from repeat('a',40) then raise exception 'Read failed'; end if;
 begin insert into engine_v2.approval_registry values ('908',repeat('b',40)); raise exception 'Unauthorized insert succeeded'; exception when insufficient_privilege then null; end;
 begin update engine_v2.approval_registry set approval_commit=repeat('b',40); raise exception 'Unauthorized update succeeded'; exception when insufficient_privilege then null; end;
 begin delete from engine_v2.approval_registry; raise exception 'Unauthorized delete succeeded'; exception when insufficient_privilege then null; end;
 begin truncate engine_v2.approval_registry; raise exception 'Unauthorized truncate succeeded'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
 if has_table_privilege(r,'engine_v2.approval_registry','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Unexpected privilege for %',r; end if;
 end loop;
end $$;
insert into engine_v2.approval_registry values ('908',repeat('b',40));
set local role alpha_v2_runner;
do $$ begin
 if (select count(*) from engine_v2.approval_registry) <> 2 then raise exception 'New approval unavailable'; end if;
end $$;
reset role;
rollback;
\echo Registry permission checks passed
