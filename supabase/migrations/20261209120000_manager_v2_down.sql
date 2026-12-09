-- 221 LUXURY — Gestionnaire v2 — RETOUR ARRIÈRE
-- Supprime UNIQUEMENT les tables mgr_* créées par 20261209120000_manager_v2_up.sql.
-- N'affecte aucune table existante (stores, products, product_variants, product_colors, product_images…).
-- ATTENTION : les données saisies dans le gestionnaire v2 (commandes, codes promo…) seraient perdues.
-- Faire un export avant toute exécution. Ne jamais exécuter sans accord du propriétaire.
begin;
drop table if exists public.mgr_section_versions;
drop table if exists public.mgr_sections;
drop table if exists public.mgr_abandoned_carts;
drop table if exists public.mgr_commissions;
drop table if exists public.mgr_promo_redemptions;
drop table if exists public.mgr_order_events;
drop table if exists public.mgr_order_items;
drop table if exists public.mgr_orders;
drop table if exists public.mgr_promo_codes;
drop table if exists public.mgr_product_variant_values;
drop table if exists public.mgr_variant_values;
drop table if exists public.mgr_variant_types;
drop table if exists public.mgr_product_labels;
drop table if exists public.mgr_labels;
drop table if exists public.mgr_categories;
drop table if exists public.mgr_visits_daily;
drop table if exists public.mgr_activity_log;
drop table if exists public.mgr_login_attempts;
drop table if exists public.mgr_admin_sessions;
drop table if exists public.mgr_theme;
drop table if exists public.mgr_settings;
commit;
