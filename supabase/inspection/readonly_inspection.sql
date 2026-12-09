-- 221 LUXURY — Inspection en LECTURE SEULE (aucune écriture).
-- À exécuter uniquement après autorisation, avant toute migration.

-- 1. Tables existantes du schéma public
select table_name from information_schema.tables where table_schema='public' order by 1;

-- 2. Colonnes et types des tables utilisées par le site et le gestionnaire actuels
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name in ('stores','products','product_variants','product_colors','product_images')
order by table_name, ordinal_position;

-- 3. Politiques RLS existantes (aucune ne sera modifiée)
select tablename, policyname, cmd, roles, qual, with_check from pg_policies where schemaname='public' order by 1,2;

-- 4. RLS activé ?
select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by 1;

-- 5. Fonctions et déclencheurs existants
select routine_name from information_schema.routines where routine_schema='public' order by 1;
select event_object_table, trigger_name from information_schema.triggers where trigger_schema='public' order by 1;

-- 6. Conflits de noms éventuels avec la nouvelle installation
select table_name from information_schema.tables where table_schema='public' and table_name like 'mgr\_%';

-- 7. Extension gen_random_uuid disponible ?
select extname from pg_extension where extname in ('pgcrypto','uuid-ossp');
