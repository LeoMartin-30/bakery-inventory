-- When a capture row last changed: the sweeper uses it to spot an analysis that died mid-way
-- (status still 'processing' long after its last attempt started).
alter table public.inventory_captures add column updated_at timestamptz not null default now();

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger inventory_captures_touch before update on public.inventory_captures
  for each row execute function public.touch_updated_at();
