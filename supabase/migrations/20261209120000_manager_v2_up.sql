-- =====================================================================
-- 221 LUXURY — Gestionnaire v2 — migration ADDITIVE (installation complémentaire)
-- ---------------------------------------------------------------------
-- STATUT : APPLIQUÉE le 2026-12-09 sur le projet shvgcroqovnhltpzceid (migration « manager_v2_up »),
--          après inspection en lecture seule et accord écrit du propriétaire.
--
-- Garanties :
--   * Aucune table, colonne, fonction, politique ou donnée existante n'est modifiée ou supprimée.
--   * Toutes les nouvelles tables sont préfixées « mgr_ » et créées avec IF NOT EXISTS.
--   * RLS est ACTIVÉ sur chaque nouvelle table. Seul le propriétaire de la boutique
--     (stores.owner_id = auth.uid()) peut lire/écrire. Aucune politique anonyme.
--   * Retour arrière : 20261209120000_manager_v2_down.sql (ne supprime QUE les tables mgr_*).
--
-- Hypothèses à confirmer par l'inspection en lecture seule AVANT application :
--   * public.stores(id uuid, owner_id uuid, slug text)
--   * public.products(id uuid, store_id uuid, slug text, categories ...)
--   * public.product_variants(id uuid)
-- =====================================================================

begin;

-- ---------- Réglages clé/valeur (sécurité, notifications, livraison, SEO…) ----------
create table if not exists public.mgr_settings (
  store_id   uuid not null references public.stores(id) on delete cascade,
  key        text not null check (key ~ '^[a-z0-9_.-]{2,80}$'),
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (store_id, key)
);

-- ---------- Personnalisation (site public et gestionnaire, indépendants) ----------
create table if not exists public.mgr_theme (
  store_id   uuid not null references public.stores(id) on delete cascade,
  scope      text not null check (scope in ('public','manager')),
  tokens     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (store_id, scope)
);

-- ---------- Sessions administrateur (accès par code) ----------
create table if not exists public.mgr_admin_sessions (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores(id) on delete cascade,
  token_hash   text not null unique,
  label        text,
  browser      text,
  device       text,
  ip_hash      text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz
);
create index if not exists mgr_admin_sessions_active_idx on public.mgr_admin_sessions (store_id, expires_at) where revoked_at is null;

create table if not exists public.mgr_login_attempts (
  id         bigserial primary key,
  store_id   uuid not null references public.stores(id) on delete cascade,
  ip_hash    text not null,
  success    boolean not null,
  browser    text,
  device     text,
  created_at timestamptz not null default now()
);
create index if not exists mgr_login_attempts_ip_idx on public.mgr_login_attempts (store_id, ip_hash, created_at desc);

-- ---------- Journal d'activité ----------
create table if not exists public.mgr_activity_log (
  id          bigserial primary key,
  store_id    uuid not null references public.stores(id) on delete cascade,
  actor       text not null default 'gestionnaire',
  action      text not null,
  entity      text,
  entity_id   text,
  description text not null,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists mgr_activity_log_idx on public.mgr_activity_log (store_id, created_at desc);

-- ---------- Statistiques de visites (agrégées par jour, sans donnée personnelle) ----------
create table if not exists public.mgr_visits_daily (
  store_id        uuid not null references public.stores(id) on delete cascade,
  day             date not null,
  visits          integer not null default 0 check (visits >= 0),
  unique_visitors integer not null default 0 check (unique_visitors >= 0),
  primary key (store_id, day)
);

-- ---------- Catégories (métadonnées ; l'affectation reste products.categories) ----------
create table if not exists public.mgr_categories (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  slug        text not null,
  name        text not null,
  description text,
  image_url   text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (store_id, slug)
);

-- ---------- Étiquettes ----------
create table if not exists public.mgr_labels (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores(id) on delete cascade,
  name       text not null,
  text       text not null,
  bg_color   text not null default '#17140f' check (bg_color ~ '^#[0-9a-fA-F]{6}$'),
  fg_color   text not null default '#f4efe4' check (fg_color ~ '^#[0-9a-fA-F]{6}$'),
  style      text not null default 'solid' check (style in ('solid','outline','gold','minimal')),
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, name)
);
create table if not exists public.mgr_product_labels (
  product_id uuid not null references public.products(id) on delete cascade,
  label_id   uuid not null references public.mgr_labels(id) on delete cascade,
  store_id   uuid not null references public.stores(id) on delete cascade,
  primary key (product_id, label_id)
);

-- ---------- Variantes personnalisées (complètent product_variants existant) ----------
create table if not exists public.mgr_variant_types (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores(id) on delete cascade,
  name       text not null,
  kind       text not null default 'custom' check (kind in ('color','size','dimension','material','model','custom')),
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);
create table if not exists public.mgr_variant_values (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  type_id     uuid not null references public.mgr_variant_types(id) on delete cascade,
  value       text not null,
  hex         text check (hex is null or hex ~ '^#[0-9a-fA-F]{6}$'),
  price_delta numeric(12,2) not null default 0,
  stock       integer check (stock is null or stock >= 0),
  sku         text,
  image_url   text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (type_id, value)
);
create table if not exists public.mgr_product_variant_values (
  product_id     uuid not null references public.products(id) on delete cascade,
  value_id       uuid not null references public.mgr_variant_values(id) on delete cascade,
  store_id       uuid not null references public.stores(id) on delete cascade,
  price_override numeric(12,2),
  stock          integer check (stock is null or stock >= 0),
  primary key (product_id, value_id)
);

-- ---------- Codes promo et commissions ----------
create table if not exists public.mgr_promo_codes (
  id                    uuid primary key default gen_random_uuid(),
  store_id              uuid not null references public.stores(id) on delete cascade,
  code                  text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  description           text,
  discount_type         text not null check (discount_type in ('percent','fixed')),
  discount_value        numeric(12,2) not null check (discount_value > 0),
  starts_at             timestamptz,
  expires_at            timestamptz,
  max_uses              integer check (max_uses is null or max_uses > 0),
  max_uses_per_customer integer check (max_uses_per_customer is null or max_uses_per_customer > 0),
  min_order_amount      numeric(12,2) not null default 0,
  product_ids           uuid[] not null default '{}',
  category_slugs        text[] not null default '{}',
  is_active             boolean not null default true,
  beneficiary_name      text,
  beneficiary_contact   text,
  commission_type       text check (commission_type in ('percent','fixed')),
  commission_value      numeric(12,2) check (commission_value is null or commission_value >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (expires_at is null or starts_at is null or expires_at > starts_at),
  unique (store_id, code)
);

-- ---------- Commandes ----------
create table if not exists public.mgr_orders (
  id                uuid primary key default gen_random_uuid(),
  store_id          uuid not null references public.stores(id) on delete cascade,
  order_number      text not null,
  idempotency_key   text not null,
  customer_name     text not null,
  customer_phone    text not null,
  customer_email    text,
  delivery_address  text,
  delivery_city     text,
  delivery_mode     text,
  delivery_label    text,
  note              text,
  subtotal          numeric(12,2) not null default 0,
  shipping_fee      numeric(12,2) not null default 0,
  discount_amount   numeric(12,2) not null default 0,
  total             numeric(12,2) not null default 0,
  currency          text not null default 'XOF',
  promo_code        text,
  payment_method    text not null default 'Paiement à la livraison',
  payment_status    text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  status            text not null default 'pending' check (status in ('pending','confirmed','shipped','completed','cancelled')),
  email_status      text not null default 'queued' check (email_status in ('queued','sent','failed','skipped')),
  is_test           boolean not null default false,
  price_check       jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (store_id, order_number),
  unique (store_id, idempotency_key)
);
create index if not exists mgr_orders_store_created_idx on public.mgr_orders (store_id, created_at desc);
create index if not exists mgr_orders_status_idx on public.mgr_orders (store_id, status);

create table if not exists public.mgr_order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.mgr_orders(id) on delete cascade,
  store_id      uuid not null references public.stores(id) on delete cascade,
  product_id    uuid references public.products(id) on delete set null,
  product_slug  text,
  product_name  text not null,
  image_url     text,
  variant_label text,
  color         text,
  size          text,
  personalization text,
  quantity      integer not null check (quantity > 0),
  unit_price    numeric(12,2) not null check (unit_price >= 0),
  line_total    numeric(12,2) not null check (line_total >= 0)
);
create index if not exists mgr_order_items_order_idx on public.mgr_order_items (order_id);
create index if not exists mgr_order_items_product_idx on public.mgr_order_items (store_id, product_id);

create table if not exists public.mgr_order_events (
  id          bigserial primary key,
  order_id    uuid not null references public.mgr_orders(id) on delete cascade,
  store_id    uuid not null references public.stores(id) on delete cascade,
  from_status text,
  to_status   text,
  description text not null,
  created_at  timestamptz not null default now()
);
create index if not exists mgr_order_events_order_idx on public.mgr_order_events (order_id, created_at);

create table if not exists public.mgr_promo_redemptions (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  promo_id        uuid not null references public.mgr_promo_codes(id) on delete cascade,
  order_id        uuid not null unique references public.mgr_orders(id) on delete cascade,
  customer_key    text not null,
  discount_amount numeric(12,2) not null,
  created_at      timestamptz not null default now()
);
create index if not exists mgr_promo_redemptions_promo_idx on public.mgr_promo_redemptions (promo_id, customer_key);

create table if not exists public.mgr_commissions (
  id               uuid primary key default gen_random_uuid(),
  store_id         uuid not null references public.stores(id) on delete cascade,
  promo_id         uuid not null references public.mgr_promo_codes(id) on delete cascade,
  order_id         uuid not null unique references public.mgr_orders(id) on delete cascade, -- une seule commission par commande
  beneficiary_name text,
  order_amount     numeric(12,2) not null,
  discount_amount  numeric(12,2) not null,
  rate_type        text not null check (rate_type in ('percent','fixed')),
  rate_value       numeric(12,2) not null,
  amount           numeric(12,2) not null check (amount >= 0),
  status           text not null default 'pending' check (status in ('pending','validated','paid','cancelled')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- Paniers abandonnés (aucune donnée de paiement) ----------
create table if not exists public.mgr_abandoned_carts (
  id               uuid primary key default gen_random_uuid(),
  store_id         uuid not null references public.stores(id) on delete cascade,
  cart_key         text not null,
  items            jsonb not null default '[]'::jsonb,
  estimated_total  numeric(12,2) not null default 0,
  customer_name    text,
  customer_phone   text,
  customer_email   text,
  contact_consent  boolean not null default false,
  recovery_status  text not null default 'open' check (recovery_status in ('open','contacted','recovered','converted','dismissed')),
  converted_order_id uuid references public.mgr_orders(id) on delete set null,
  created_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  unique (store_id, cart_key)
);
create index if not exists mgr_abandoned_carts_idx on public.mgr_abandoned_carts (store_id, last_activity_at desc);

-- ---------- Sections du site ----------
create table if not exists public.mgr_sections (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores(id) on delete cascade,
  template     text not null,
  title        text not null,
  settings     jsonb not null default '{}'::jsonb,
  custom_html  text,
  custom_css   text,
  position     integer not null default 0,
  placement    text not null default 'home_after_hero',
  is_active    boolean not null default false,
  is_published boolean not null default false,
  version      integer not null default 1,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists mgr_sections_idx on public.mgr_sections (store_id, placement, position);

create table if not exists public.mgr_section_versions (
  id          bigserial primary key,
  section_id  uuid not null references public.mgr_sections(id) on delete cascade,
  store_id    uuid not null references public.stores(id) on delete cascade,
  version     integer not null,
  snapshot    jsonb not null,
  created_at  timestamptz not null default now(),
  unique (section_id, version)
);

-- ---------- RLS : propriétaire de la boutique uniquement ----------
do $$
declare t text;
begin
  foreach t in array array[
    'mgr_settings','mgr_theme','mgr_admin_sessions','mgr_login_attempts','mgr_activity_log',
    'mgr_visits_daily','mgr_categories','mgr_labels','mgr_product_labels','mgr_variant_types',
    'mgr_variant_values','mgr_product_variant_values','mgr_promo_codes','mgr_orders',
    'mgr_order_items','mgr_order_events','mgr_promo_redemptions','mgr_commissions',
    'mgr_abandoned_carts','mgr_sections','mgr_section_versions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t||'_owner_all') then
      execute format(
        'create policy %I on public.%I for all to authenticated
           using (exists (select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())))
           with check (exists (select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())))',
        t||'_owner_all', t);
    end if;
  end loop;
end $$;

commit;
