-- AXE-1576 : le journal Gemini devient un journal IA (fournisseur et modèle), et le plafond
-- par compte se calcule au tarif de chaque modèle (coût cumulé, plus seulement les tokens).
-- Les tables gardent leur nom (gemini_usage, gemini_usage_log) pour ne rien casser.
-- Non destructif : les lignes existantes sont des appels Gemini, leur coût est recalculé
-- au tarif Gemini déjà utilisé par le code (0,10 $ / 0,40 $ par million de tokens).
-- RLS inchangée (service_role seul, voir supabase_migration_gemini_usage.sql).
-- À appliquer AVANT de déployer le code qui écrit ces colonnes.

alter table public.gemini_usage_log
  add column if not exists provider text not null default 'gemini',
  add column if not exists model text;

alter table public.gemini_usage
  add column if not exists total_cost_usd numeric(14, 6);

update public.gemini_usage
  set total_cost_usd = round(
    (total_input_tokens * 0.10 + total_output_tokens * 0.40) / 1000000.0, 6
  )
  where total_cost_usd is null;

alter table public.gemini_usage
  alter column total_cost_usd set default 0,
  alter column total_cost_usd set not null;
