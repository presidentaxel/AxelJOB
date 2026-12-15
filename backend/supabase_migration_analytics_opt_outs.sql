-- AXE-1539 : opposition au suivi d'usage (intérêt légitime) et à la mesure d'audience.
-- Une ligne = ce compte s'est opposé : plus aucun événement enregistré pour lui (table events et journaux).
-- Non destructif. Exécuter dans Supabase Dashboard > SQL Editor.

create table if not exists public.analytics_opt_outs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.analytics_opt_outs enable row level security;
drop policy if exists "Service role full access analytics_opt_outs" on public.analytics_opt_outs;
create policy "Service role full access analytics_opt_outs"
  on public.analytics_opt_outs
  for all
  to service_role
  using (true)
  with check (true);
