-- Cross-module folio links: charge extras / gastro to a lodging stay.
-- Requires hoteleria + gastronomia / servicios schemas already applied.

-- ---------------------------------------------------------------------------
-- service_bookings.lodging_stay_id
-- ---------------------------------------------------------------------------
alter table public.service_bookings
  add column lodging_stay_id uuid references public.lodging_stays(id) on delete set null;

create index service_bookings_lodging_stay_id_idx
  on public.service_bookings (lodging_stay_id)
  where lodging_stay_id is not null;

-- ---------------------------------------------------------------------------
-- gastro_orders.lodging_stay_id
-- ---------------------------------------------------------------------------
alter table public.gastro_orders
  add column lodging_stay_id uuid references public.lodging_stays(id) on delete set null;

create index gastro_orders_lodging_stay_id_idx
  on public.gastro_orders (lodging_stay_id)
  where lodging_stay_id is not null;

-- ---------------------------------------------------------------------------
-- gastro_tabs.lodging_stay_id
-- ---------------------------------------------------------------------------
alter table public.gastro_tabs
  add column lodging_stay_id uuid references public.lodging_stays(id) on delete set null;

create index gastro_tabs_lodging_stay_id_idx
  on public.gastro_tabs (lodging_stay_id)
  where lodging_stay_id is not null;
