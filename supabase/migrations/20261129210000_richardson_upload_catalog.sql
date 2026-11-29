-- Richardson catalog from admin uploads. Requires 20261129200000.

alter table public.hat_colors
  add column if not exists stock jsonb,
  add column if not exists phaseout boolean not null default false;

-- Placeholder size rule for the new Applique method, like the other methods.
insert into public.hat_placement_rules (method, location, max_width_in, max_height_in, default_height_in, notes)
values ('applique', 'front', 3.5, 2.25, 2.0, 'Placeholder - replace with Arcon application sheet')
on conflict (method, location) do nothing;
