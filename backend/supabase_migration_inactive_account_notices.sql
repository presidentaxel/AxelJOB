-- AXE-1633 : prévenance avant suppression des comptes inactifs depuis 3 ans.
-- Ajoute le type d'envoi « deletion_notice » au journal existant inactivity_reminder_sends.
-- Une ligne = une prévenance envoyée (identifiant et date, pas d'adresse ni de corps de mail).
-- Non destructif : les lignes existantes (reminder, test) restent valides.
-- RLS inchangée (service_role seul, voir supabase_migration_inactivity_reminders.sql).

alter table public.inactivity_reminder_sends
  drop constraint if exists inactivity_reminder_sends_kind_check;
alter table public.inactivity_reminder_sends
  add constraint inactivity_reminder_sends_kind_check
  check (kind in ('reminder', 'test', 'deletion_notice'));
