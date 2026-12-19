-- CGU du 21/12/2026 (IA d'Anthropic à la place de Google Gemini, AXE-1583).
-- Le déclencheur d'inscription enregistre l'accord à la nouvelle version.
-- À appliquer avec le déploiement du code (CGU_VERSION = "2026-12-21") : sans elle, un
-- compte créé après le déploiement verrait l'écran d'accord dès sa première connexion.
create or replace function public.record_cgu_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cgu_acceptances (user_id, cgu_version, accepted_at)
  values (new.id, '2026-12-21', coalesce(new.created_at, now()))
  on conflict (user_id, cgu_version) do nothing;
  return new;
end;
$$;

revoke execute on function public.record_cgu_acceptance() from public, anon, authenticated;
