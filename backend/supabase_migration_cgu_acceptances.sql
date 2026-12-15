-- AXE-1543 : version des CGU acceptée et date, pour chaque compte créé.
-- L'inscription (e-mail, Google, LinkedIn) affiche : « En créant un compte, tu confirmes
-- avoir 18 ans ou plus et tu acceptes les CGU ». Créer le compte vaut donc acceptation :
-- un déclencheur sur auth.users l'enregistre, quel que soit le mode d'inscription.
-- Les comptes créés avant cette migration n'ont pas de ligne (ils n'ont pas vu la mention).
-- Pas d'e-mail dans cette table. Exécuter dans l'éditeur SQL du projet Supabase.

create table if not exists public.cgu_acceptances (
  user_id uuid not null references auth.users (id) on delete cascade,
  cgu_version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, cgu_version)
);

alter table public.cgu_acceptances enable row level security;
drop policy if exists "Service role full access cgu_acceptances" on public.cgu_acceptances;
create policy "Service role full access cgu_acceptances"
  on public.cgu_acceptances for all to service_role
  using (true) with check (true);

-- Version = date de « Dernière mise à jour » de frontend/public/cgu.html (vérifiée par
-- tests/test_cgu_acceptances.py). Nouvelles CGU : nouvelle migration qui remplace cette fonction.
create or replace function public.record_cgu_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cgu_acceptances (user_id, cgu_version, accepted_at)
  values (new.id, '2026-03-21', coalesce(new.created_at, now()))
  on conflict (user_id, cgu_version) do nothing;
  return new;
end;
$$;

revoke execute on function public.record_cgu_acceptance() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_record_cgu on auth.users;
create trigger on_auth_user_created_record_cgu
  after insert on auth.users
  for each row execute function public.record_cgu_acceptance();
