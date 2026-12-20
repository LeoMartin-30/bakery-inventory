-- Bakery inventory by photo. Only the server (service role) reads or writes:
-- RLS is on and no policy is defined, so the anon and authenticated roles see nothing.
-- Every table carries bakery_id, and child rows reference (id, bakery_id) of their parent, so a line can never
-- point to another bakery's session, capture or product. Multi-bakery = add Supabase Auth + policies on bakery_id.

create table public.bakeries (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  created_at timestamptz not null default now()
);

-- Quantities, prices and alert thresholds are all in the product's stock_unit:
-- 'kg' for what is weighed (flour, butter, yeast), 'unit' for what is counted (egg trays, cartons of bags).
create table public.products (
  id uuid primary key default gen_random_uuid(),
  bakery_id uuid not null references public.bakeries (id) on delete cascade,
  sku text not null,
  name text not null,
  category text not null check (category in ('flour', 'butter_dairy', 'sugar_chocolate', 'frozen', 'packaging', 'other')),
  unit_type text not null check (unit_type in ('bag', 'box', 'bucket', 'tray', 'unit')),
  stock_unit text not null check (stock_unit in ('kg', 'unit')),
  nominal_weight_kg numeric(10, 3) check (nominal_weight_kg > 0),
  unit_price_ht numeric(12, 4) check (unit_price_ht >= 0),
  min_stock_alert numeric(12, 3) check (min_stock_alert >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (bakery_id, sku),
  unique (id, bakery_id),
  -- A product counted in kg must say how much one full unit weighs, or full units cannot be turned into kg.
  check (stock_unit = 'unit' or nominal_weight_kg is not null)
);

-- Several inventories per bakery, drafts in parallel allowed (cellar, cold room...).
create table public.inventory_sessions (
  id uuid primary key default gen_random_uuid(),
  bakery_id uuid not null references public.bakeries (id) on delete cascade,
  label text not null default '',
  notes text not null default '',
  status text not null default 'draft' check (status in ('draft', 'locked')),
  started_at timestamptz not null default now(),
  locked_at timestamptz,
  unique (id, bakery_id),
  check ((status = 'locked') = (locked_at is not null))
);
create index inventory_sessions_bakery_idx on public.inventory_sessions (bakery_id, started_at desc);

-- One photo. client_id is generated on the phone before the upload: a retried sync finds the same row (idempotent).
-- image_path is the object key in the private 'captures' bucket; links are signed on demand, never stored.
create table public.inventory_captures (
  id uuid primary key default gen_random_uuid(),
  bakery_id uuid not null,
  session_id uuid not null,
  client_id uuid not null unique,
  image_path text not null,
  capture_type text not null check (capture_type in ('shelf_photo', 'open_bag', 'scale_reading', 'delivery_note')),
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'failed')),
  provider_used text,
  model_used text,
  raw_ai_json jsonb,
  error text,
  attempts integer not null default 0 check (attempts >= 0),
  taken_at timestamptz not null,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (id, bakery_id),
  foreign key (session_id, bakery_id) references public.inventory_sessions (id, bakery_id) on delete cascade
);
create index inventory_captures_session_idx on public.inventory_captures (session_id, taken_at);
-- The cron sweeper (step 4) looks for stuck captures.
create index inventory_captures_pending_idx on public.inventory_captures (status, created_at) where status in ('queued', 'processing');

-- One counted product. ai_* columns keep the first AI reading for the audit sheet; the others are what the baker validated.
-- capture_id is null for a line typed by hand; product_id is null when the AI saw something not in the catalogue.
create table public.inventory_lines (
  id uuid primary key default gen_random_uuid(),
  bakery_id uuid not null,
  session_id uuid not null,
  capture_id uuid,
  product_id uuid,
  detected_label text not null default '',
  ai_full_units_count integer check (ai_full_units_count >= 0),
  ai_open_fill_ratio numeric(3, 2) check (ai_open_fill_ratio in (0, 0.1, 0.25, 0.5, 0.75, 1)),
  ai_estimated_qty numeric(12, 3) check (ai_estimated_qty >= 0),
  scale_weight_kg numeric(10, 3) check (scale_weight_kg >= 0),
  full_units_count integer not null default 0 check (full_units_count >= 0),
  open_fill_ratio numeric(3, 2) not null default 0 check (open_fill_ratio in (0, 0.1, 0.25, 0.5, 0.75, 1)),
  validated_qty numeric(12, 3) not null default 0 check (validated_qty >= 0),
  qty_unit text not null check (qty_unit in ('kg', 'unit')),
  confidence text check (confidence in ('high', 'medium', 'low')),
  reasoning_short text not null default '',
  is_manually_adjusted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, bakery_id) references public.inventory_sessions (id, bakery_id) on delete cascade,
  foreign key (capture_id, bakery_id) references public.inventory_captures (id, bakery_id) on delete set null (capture_id),
  foreign key (product_id, bakery_id) references public.products (id, bakery_id) on delete restrict
);
create index inventory_lines_session_idx on public.inventory_lines (session_id);
create index inventory_lines_capture_idx on public.inventory_lines (capture_id);

-- A locked inventory is frozen: no capture or line can be added, changed or removed under it.
create function public.forbid_locked_session() returns trigger language plpgsql as $$
declare
  sid uuid := coalesce(new.session_id, old.session_id);
begin
  if exists (select 1 from public.inventory_sessions where id = sid and status = 'locked') then
    raise exception 'inventory % is locked', sid using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.session_id <> old.session_id
     and exists (select 1 from public.inventory_sessions where id = old.session_id and status = 'locked') then
    raise exception 'inventory % is locked', old.session_id using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end $$;

create trigger inventory_lines_locked before insert or update or delete on public.inventory_lines
  for each row execute function public.forbid_locked_session();
create trigger inventory_captures_locked before insert or update or delete on public.inventory_captures
  for each row execute function public.forbid_locked_session();

-- Once locked, a session cannot be reopened or edited.
create function public.forbid_unlock() returns trigger language plpgsql as $$
begin
  if old.status = 'locked' then
    raise exception 'inventory % is locked', old.id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger inventory_sessions_locked before update on public.inventory_sessions
  for each row execute function public.forbid_unlock();

alter table public.bakeries enable row level security;
alter table public.products enable row level security;
alter table public.inventory_sessions enable row level security;
alter table public.inventory_captures enable row level security;
alter table public.inventory_lines enable row level security;
