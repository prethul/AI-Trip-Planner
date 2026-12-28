create table public.travel_advisories(
 id text primary key, area text not null, message text not null, source_url text not null,
 expires date not null, created_at text not null, author text not null,withdrawn_by text
);
create index active_notices on public.travel_advisories(area,expires) where withdrawn_by is null;
alter table public.travel_advisories enable row level security;
revoke all on public.travel_advisories from anon,authenticated;
