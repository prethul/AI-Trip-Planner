begin;
create table public.map_favorites (
 uid text not null,
 place text not null,
 primary key(uid,place)
);
alter table public.map_favorites enable row level security;
revoke all on public.map_favorites from anon,authenticated;
commit;
