-- Disposable PostgreSQL fixture only, never run on live Supabase.
create role authenticated;
create role anon;
create schema storage;
create schema engine_v2;
create table storage.objects(bucket_id text, name text, primary key(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage,engine_v2 to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create function engine_v2.is_mike_evidence_storage_identity() returns boolean language sql stable as $$ select current_setting('fixture.identity',true) = 'trusted' $$;
\ir mike-fresh-baseline-storage.review.sql
set role authenticated;
set fixture.identity = 'trusted';
insert into storage.objects values
('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png'),
('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/820.png'),
('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/1440.png');
do $$ begin
if (select count(*) from storage.objects) <> 3 then raise exception 'trusted read failed'; end if;
update storage.objects set name='changed';
if found then raise exception 'update allowed'; end if;
delete from storage.objects;
if found then raise exception 'delete allowed'; end if;
begin
insert into storage.objects values ('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/391.png');
raise exception 'unexpected key allowed';
exception when insufficient_privilege then null; end;
begin
insert into storage.objects values ('other-bucket','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png');
raise exception 'wrong bucket allowed';
exception when insufficient_privilege then null; end;
end $$;
set fixture.identity = 'untrusted';
do $$ begin
if (select count(*) from storage.objects) <> 0 then raise exception 'untrusted read allowed'; end if;
begin
insert into storage.objects values ('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png');
raise exception 'untrusted insert allowed';
exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
set fixture.identity = 'trusted';
do $$ begin
if (select count(*) from storage.objects) <> 0 then raise exception 'anon read allowed'; end if;
begin
insert into storage.objects values ('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png');
raise exception 'anon insert allowed';
exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Verify additive policy composition with the existing receipt and image namespace.
create policy fixture_existing_read on storage.objects for select to authenticated using (bucket_id='alpha-v2-mike-evidence' and (select engine_v2.is_mike_evidence_storage_identity()) and (name in ('receipt.json','8020/receipt.json') or name ~ '^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9]{36}/(390|820|1440))[.]png$'));
create policy fixture_existing_insert on storage.objects for insert to authenticated with check (bucket_id='alpha-v2-mike-evidence' and (select engine_v2.is_mike_evidence_storage_identity()) and (name in ('receipt.json','8020/receipt.json') or name ~ '^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9]{36}/(390|820|1440))[.]png$'));
set role authenticated;
set fixture.identity = 'trusted';
insert into storage.objects values ('alpha-v2-mike-evidence','receipt.json');
do $$ begin
if (select count(*) from storage.objects) <> 4 then raise exception 'additive policy regression'; end if;
begin
insert into storage.objects values ('alpha-v2-mike-evidence','fresh-baseline-review/8020/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png');
raise exception 'wrong assignment allowed';
exception when insufficient_privilege then null; end;
begin
insert into storage.objects values ('alpha-v2-mike-evidence','fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png');
raise exception 'duplicate allowed';
exception when unique_violation then null; end;
end $$;
set fixture.identity = 'untrusted';
do $$ begin
if (select count(*) from storage.objects) <> 0 then raise exception 'combined policy leaked objects'; end if;
end $$;
reset role;

\ir mike-fresh-baseline-bucket.review.test.sql
