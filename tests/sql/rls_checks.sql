-- Vérifications RLS après migration (base locale de test).
\set ON_ERROR_STOP 1
-- 1. Propriétaire : peut écrire et lire ses données.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.mgr_labels (store_id, name, text) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','Nouveau','Nouveau');
insert into public.mgr_orders (store_id, order_number, idempotency_key, customer_name, customer_phone, total) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','221-00000001','k-test-1','Test','770000000',1000);
select 'owner_labels=' || count(*) from public.mgr_labels;
select 'owner_orders=' || count(*) from public.mgr_orders;

-- 2. Doublon de commande refusé (idempotence).
do $$ begin
  insert into public.mgr_orders (store_id, order_number, idempotency_key, customer_name, customer_phone) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','221-00000002','k-test-1','Test','770000000');
  raise exception 'DOUBLON ACCEPTÉ';
exception when unique_violation then raise notice 'idempotence OK';
end $$;

-- 3. Une seule commission par commande.
insert into public.mgr_promo_codes (id, store_id, code, discount_type, discount_value) values ('bbbbbbbb-0000-0000-0000-000000000001','d818f4a0-6d7c-4873-9032-6c2d68aa3386','AMB10','percent',10);
insert into public.mgr_commissions (store_id, promo_id, order_id, order_amount, discount_amount, rate_type, rate_value, amount)
  select store_id, 'bbbbbbbb-0000-0000-0000-000000000001', id, 1000, 100, 'percent', 5, 45 from public.mgr_orders where idempotency_key='k-test-1';
do $$ begin
  insert into public.mgr_commissions (store_id, promo_id, order_id, order_amount, discount_amount, rate_type, rate_value, amount)
    select store_id, 'bbbbbbbb-0000-0000-0000-000000000001', id, 1000, 100, 'percent', 5, 45 from public.mgr_orders where idempotency_key='k-test-1';
  raise exception 'DOUBLE COMMISSION ACCEPTÉE';
exception when unique_violation then raise notice 'commission unique OK';
end $$;

-- 4. Pourcentage > 100 refusé.
do $$ begin
  insert into public.mgr_promo_codes (store_id, code, discount_type, discount_value) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','BAD','percent',150);
  raise exception 'POURCENTAGE INVALIDE ACCEPTÉ';
exception when check_violation then raise notice 'contrainte pourcentage OK';
end $$;

-- 5. Autre utilisateur : ne voit rien et ne peut pas écrire dans la boutique 221 LUXURY.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
select 'other_labels=' || count(*) from public.mgr_labels;
select 'other_orders=' || count(*) from public.mgr_orders;
do $$ begin
  insert into public.mgr_labels (store_id, name, text) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','Pirate','X');
  raise exception 'ÉCRITURE ÉTRANGÈRE ACCEPTÉE';
exception when insufficient_privilege then raise notice 'RLS écriture étrangère bloquée OK';
end $$;

-- 6. Anonyme : aucun accès.
reset request.jwt.claim.sub;
set role anon;
select 'anon_orders=' || count(*) from public.mgr_orders;
do $$ begin
  insert into public.mgr_orders (store_id, order_number, idempotency_key, customer_name, customer_phone) values ('d818f4a0-6d7c-4873-9032-6c2d68aa3386','221-9','k-anon','X','1');
  raise exception 'ANON A ÉCRIT';
exception when insufficient_privilege then raise notice 'anon écriture bloquée OK';
end $$;
reset role;
