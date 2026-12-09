-- Migration AXE-1321 : objectif de candidatures de l'utilisateur (jour, semaine ou mois).
-- À exécuter dans Supabase Dashboard > SQL Editor. Non appliquée automatiquement.
-- Valeur : {"target": 5, "period": "day" | "week" | "month"} ; null = pas d'objectif.
-- RLS : user_plans a déjà RLS et la policy « Service role full access user_plans »
-- (for all, to service_role) ; la nouvelle colonne est couverte, aucune policy à ajouter.

alter table public.user_plans
  add column if not exists application_goal jsonb;

comment on column public.user_plans.application_goal is 'Objectif de candidatures (AXE-1321) : {"target": n, "period": "day|week|month"}, null si aucun.';
