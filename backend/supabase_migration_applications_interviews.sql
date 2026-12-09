-- Migration AXE-1317 : plusieurs entretiens par candidature, classés par étape.
-- À exécuter dans Supabase Dashboard > SQL Editor AVANT de déployer le code qui lit la colonne.
-- Idempotent : relançable sans doubler les entretiens.
--
-- Chaque élément : {"id", "etape", "mode", "date", "ressenti"}.
-- Étapes : RH, Round 1, Round 2, Technique / cas pratique, Final, Autre.
-- RLS : la table applications a déjà RLS et la policy « Service role full access applications »
-- (for all, to service_role) ; une nouvelle colonne est couverte, aucune policy à ajouter.

alter table public.applications
  add column if not exists interviews jsonb not null default '[]'::jsonb;

-- Reprise de l'ancien entretien unique (payload.interview_*) : étape « Autre », mode conservé.
update public.applications
set interviews = jsonb_build_array(
  jsonb_build_object(
    'id', gen_random_uuid()::text,
    'etape', 'Autre',
    'mode', coalesce(payload->>'interview_type', ''),
    'date', coalesce(payload->>'interview_date', ''),
    'ressenti', coalesce(payload->>'interview_feedback', '')
  )
)
where interviews = '[]'::jsonb
  and (
    coalesce(payload->>'interview_type', '') <> ''
    or coalesce(payload->>'interview_date', '') <> ''
    or coalesce(payload->>'interview_feedback', '') <> ''
  );
