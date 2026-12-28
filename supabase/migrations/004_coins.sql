begin;
create table public.coin_wallets (
 uid text primary key,
 balance integer not null check (balance >= 0),
 opened_at text not null
);
create table public.plan_receipts (
 uid text references public.coin_wallets(uid) on delete cascade,
 request_id text not null,
 fingerprint text not null,
 trip_id text unique references public.trips(id) on delete set null,
 cost integer not null check (cost >= 0),
 created_at text not null,
 primary key(uid,request_id)
);
alter table public.coin_wallets enable row level security;
alter table public.plan_receipts enable row level security;
revoke all on public.coin_wallets,public.plan_receipts from anon,authenticated;
commit;
