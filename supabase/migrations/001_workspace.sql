begin;
create extension if not exists postgis;
create table public.trips(
 id text primary key, owner text not null, revision int not null check(revision>0),
 content jsonb not null check(jsonb_typeof(content)='object'),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index trips_owner on public.trips(owner);
create table public.trip_members(
 trip text references public.trips(id) on delete cascade, uid text not null,
 role text not null check(role in ('viewer','editor')),created_at timestamptz default now(),
 primary key(trip,uid)
);
create index members_by_user on public.trip_members(uid);
create table public.trip_invitations(
 digest text primary key,trip text not null references public.trips(id) on delete cascade,
 role text not null check(role in ('viewer','editor')),expires bigint not null,created_at timestamptz default now()
);
create index invites_by_trip on public.trip_invitations(trip);
create table public.trip_versions(
 trip text references public.trips(id) on delete cascade, revision int not null, content jsonb not null,
 created_at timestamptz default now(),primary key(trip,revision)
);
create function public.touch_updated() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now();return new;end $$;
create trigger touch_trip before update on public.trips for each row execute function public.touch_updated();
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_versions enable row level security;
alter table public.trip_invitations enable row level security;
revoke all on public.trips,public.trip_members,public.trip_versions,public.trip_invitations from anon,authenticated;
grant select on public.trips,public.trip_members to authenticated;
create policy membership_read on public.trip_members for select to authenticated using (uid=(select auth.uid())::text);
create policy trip_read on public.trips for select to authenticated using (
 owner=(select auth.uid())::text or exists(select 1 from public.trip_members m where m.trip=trips.id and m.uid=(select auth.uid())::text)
);
-- No browser writes. The API validates permissions and edits in one transaction.
create table public.divisions(id text primary key,name text not null,bn text not null,point geography(point,4326) not null);
create table public.districts(id text primary key,division text not null references public.divisions,name text not null,bn text not null,point geography(point,4326) not null);
create table public.upazilas(id text primary key,district text not null references public.districts,name text not null,bn text not null,point geography(point,4326) not null);
create table public.destinations(id text primary key,district text not null references public.districts,name text not null,bn text not null,point geography(point,4326) not null,kind text,featured boolean default false);
create table public.attractions(id uuid primary key default gen_random_uuid(),destination text not null references public.destinations,name text not null,unique(destination,name));
create index districts_parent on public.districts(division);
create index upazilas_parent on public.upazilas(district);
create index destinations_parent on public.destinations(district);
create index destinations_nearby on public.destinations using gist(point);
create index upazilas_nearby on public.upazilas using gist(point);
do $$ declare t text;
begin
 foreach t in array array['divisions','districts','upazilas','destinations','attractions'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select on public.%I to anon, authenticated',t);
 execute format('create policy browse on public.%I for select using(true)',t);
 end loop;
end $$;
commit;
