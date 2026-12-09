-- Base de TEST locale imitant Supabase (rôles, auth.uid(), tables existantes du site).
-- Sert uniquement à vérifier la migration v2 hors production. Aucune donnée réelle.
create extension if not exists pgcrypto;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;

create table public.stores (id uuid primary key default gen_random_uuid(), owner_id uuid not null, slug text unique not null, name text, is_active boolean default true);
create table public.products (id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores(id), slug text not null, name text not null, price numeric, old_price numeric, stock int, stock_threshold int, category text, categories text[], badge text, is_new boolean, published boolean default true, personalization jsonb, description text, details text, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.product_variants (id uuid primary key default gen_random_uuid(), product_id uuid references public.products(id), color_id uuid, size text, price numeric, old_price numeric, stock int, sort_order int);

alter table public.stores enable row level security;
alter table public.products enable row level security;
create policy stores_owner on public.stores for all to authenticated using (owner_id = auth.uid());
create policy products_owner on public.products for all to authenticated using (exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()));
grant usage on schema public to anon, authenticated;
-- Comme Supabase : privilèges par défaut accordés à anon ET authenticated ; seule RLS protège.
grant all on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

insert into public.stores (id, owner_id, slug, name) values
  ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','11111111-1111-1111-1111-111111111111','221-luxury','221 LUXURY'),
  ('22222222-2222-2222-2222-222222222222','99999999-9999-9999-9999-999999999999','autre-boutique','Autre');
insert into public.products (id, store_id, slug, name, price) values
  ('aaaaaaaa-0000-0000-0000-000000000001','d818f4a0-6d7c-4873-9032-6c2d68aa3386','chaine-test','Chaîne test',45000);
