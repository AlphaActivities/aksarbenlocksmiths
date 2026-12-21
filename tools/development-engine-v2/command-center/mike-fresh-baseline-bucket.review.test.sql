-- Additional disposable fixture, loaded by mike-fresh-baseline-storage.review.test.sql.
-- Never execute against live Supabase.
create table storage.buckets(id text primary key, public boolean not null);
alter table storage.buckets enable row level security;
grant select,insert,update,delete on storage.buckets to authenticated,anon;
insert into storage.buckets values ('alpha-v2-mike-evidence',false),('other-private',false),('other-public',true);
\ir mike-fresh-baseline-bucket.review.sql
set role authenticated;
set fixture.identity = 'trusted';
do $$ begin
if (select count(*) from storage.buckets) <> 1 or not exists(select 1 from storage.buckets where id='alpha-v2-mike-evidence' and public is false) then raise exception 'exact private bucket read failed'; end if;
update storage.buckets set public=true;
if found then raise exception 'update allowed'; end if;
delete from storage.buckets;
if found then raise exception 'delete allowed'; end if;
begin
insert into storage.buckets values ('unapproved',false);
raise exception 'insert allowed';
exception when insufficient_privilege then null; end;
end $$;
set fixture.identity = 'untrusted';
do $$ begin
if (select count(*) from storage.buckets) <> 0 then raise exception 'untrusted read allowed'; end if;
end $$;
reset role;
set role anon;
set fixture.identity = 'trusted';
do $$ begin
if (select count(*) from storage.buckets) <> 0 then raise exception 'anon read allowed'; end if;
end $$;
reset role;
update storage.buckets set public=true where id='alpha-v2-mike-evidence';
set role authenticated;
set fixture.identity = 'trusted';
do $$ begin
if (select count(*) from storage.buckets) <> 0 then raise exception 'public bucket metadata accepted'; end if;
end $$;
reset role;
