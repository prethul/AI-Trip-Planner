begin;
-- Optional Realtime: row visibility is checked against the authenticated reader.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='trips') then
  alter publication supabase_realtime add table public.trips;
 end if;
end $$;
-- Reporting projections keep mutable trip state in one versioned transaction.
create view public.trip_destinations with (security_invoker=true) as
 select t.id as trip,x.ordinality as position,x.destination from public.trips t
 cross join lateral jsonb_array_elements_text(t.content#>'{request,destinations}') with ordinality x(destination,ordinality);
create view public.itinerary_days with (security_invoker=true) as
 select t.id as trip,x.ordinality as day,(x.item->>'date')::date as travel_date,x.item->'activities' as activities
 from public.trips t cross join lateral jsonb_array_elements(t.content->'itinerary') with ordinality x(item,ordinality);
create view public.itinerary_activities with (security_invoker=true) as
 select d.trip,d.day,x.ordinality as position,x.item->>'title' as title,(x.item->>'locked')::boolean as locked
 from public.itinerary_days d cross join lateral jsonb_array_elements(d.activities) with ordinality x(item,ordinality);
create view public.trip_expenses with (security_invoker=true) as
 select t.id as trip,x.ordinality as position,x.item->>'title' as title,x.item->>'paid_by' as paid_by,
 (x.item->>'amount')::bigint as poisha,(x.item->>'date')::date as spent_on,x.item->'shared' as participants,x.item->>'split' as split,x.item->'weights' as weights
 from public.trips t cross join lateral jsonb_array_elements(t.content->'expenses') with ordinality x(item,ordinality);
create view public.packing_items with (security_invoker=true) as
 select t.id as trip,x.ordinality as position,x.item->>'title' as title,(x.item->>'done')::boolean as done
 from public.trips t cross join lateral jsonb_array_elements(t.content->'packing') with ordinality x(item,ordinality);
grant select on public.trip_destinations,public.itinerary_days,public.itinerary_activities,public.trip_expenses,public.packing_items to authenticated;
commit;
