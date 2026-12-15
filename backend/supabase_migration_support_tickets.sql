-- AXE-1546 : tickets support et retours de résiliation, gardés en base.
-- Le texte saisi ne part plus par e-mail (Resend) ni dans les journaux.
-- Lecture réservée aux admins via l'API. Conservation : 12 mois, purge à l'enregistrement.
-- La suppression du compte Auth emporte les lignes (clé étrangère en cascade).

create table if not exists public.support_tickets (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null default 'ticket' check (kind in ('ticket', 'cancel_feedback')),
  reason text,
  subject text,
  message text,
  created_at timestamptz not null default now()
);

create index if not exists support_tickets_created_idx
  on public.support_tickets (created_at desc);

alter table public.support_tickets enable row level security;
drop policy if exists "Service role full access support_tickets" on public.support_tickets;
create policy "Service role full access support_tickets"
  on public.support_tickets
  for all
  to service_role
  using (true)
  with check (true);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'support_tickets_user_id_fkey'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_user_id_fkey
      foreign key (user_id) references auth.users (id) on delete cascade;
  end if;
end $$;
