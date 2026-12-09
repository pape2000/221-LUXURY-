# 221 LUXURY — Gestionnaire v2

Nouvelle installation du gestionnaire, **indépendante** de l'actuel (`/gestionnaire` reste intact).

| Élément | Adresse |
|---|---|
| Nouveau gestionnaire | `/gestionnaire-v2` |
| API du gestionnaire | `/api/admin/*` (session obligatoire) |
| API publique du site | `/api/shop/*` (config, visite, promo, commande, panier) |

## Fichiers

**Créés**
- `admin/index.html`, `admin/admin.css`, `admin/admin.js` — interface (11 sections, navigation latérale).
- `admin/vendor/chart.umd.min.js` — Chart.js 4.4.6 (MIT), servi localement.
- `api/admin.js`, `api/shop.js` — fonctions serverless.
- `api/_lib/{http,auth,db,pricing,schema}.js` — modules partagés (non exposés comme routes).
- `221-luxury-v2-bridge.js` — pont site public ↔ gestionnaire.
- `supabase/migrations/20261209120000_manager_v2_up.sql` / `_down.sql` — migration additive et son retour arrière.
- `supabase/inspection/readonly_inspection.sql` — inspection en lecture seule.
- `tests/*` — tests automatiques (API, SQL, navigateur).

**Modifiés**
- `vercel.json` — 4 réécritures ajoutées (`/gestionnaire-v2`, `/api/admin/*`, `/api/shop/*`) + en-têtes de sécurité pour l'administration. Les réécritures existantes sont inchangées.
- `api/public.js` — une seule ligne ajoutée : chargement différé de `221-luxury-v2-bridge.js`.

Aucun autre fichier existant n'est modifié (ni `static-index.html`, ni `gestionnaire-221-luxury.html`, ni le runtime Supabase).

## Accès par code

- Un seul champ « code d'accès » ; vérification **côté serveur uniquement** (empreinte scrypt, comparaison à temps constant).
- Session : cookie `__Host-mgr221_session`, `HttpOnly; Secure; SameSite=Strict`, signé HMAC, durée réglable (12 h par défaut).
- Limitation : 5 échecs / 15 min par adresse IP (pseudonymisée), 40 échecs / 15 min au total, délai aléatoire après échec.
- Protection CSRF : toute écriture doit provenir de la même origine.
- Sessions listables et révocables (une, toutes, toutes sauf la courante), historique des tentatives, renouvellement du code (affiché une seule fois, jamais stocké en clair).

### Variables d'environnement Vercel (secrètes)

| Variable | Rôle |
|---|---|
| `MANAGER_ACCESS_CODE_HASH` | Empreinte scrypt du code initial (jamais le code lui-même). |
| `MANAGER_SESSION_SECRET` | Secret aléatoire ≥ 32 caractères pour signer les sessions. |
| `MANAGER_SUPABASE_EMAIL` / `MANAGER_SUPABASE_PASSWORD` | Compte **propriétaire** de la boutique utilisé par le serveur. Soumis à l'autorisation du propriétaire. |

Le serveur n'utilise **aucune clé service_role** : il agit comme le propriétaire, donc toutes les politiques RLS existantes s'appliquent.

Générer une empreinte : `node --input-type=module -e "import {generateAccessCode,hashAccessCode} from './api/_lib/auth.js'; const c=generateAccessCode(); console.log(c); console.log(hashAccessCode(c))"`

## Base de données

Migration **additive** : 21 tables `mgr_*`, RLS activé partout, une politique « propriétaire uniquement » par table, aucune politique anonyme. Les écritures publiques (commandes, paniers, visites) passent par `/api/shop`, qui recalcule les prix à partir du catalogue.

Ordre d'application prévu (après autorisation) :
1. `supabase/inspection/readonly_inspection.sql` (lecture seule) — confirmer les types de `stores`, `products`, `product_variants`.
2. Présentation des écarts éventuels au propriétaire.
3. `supabase/migrations/20261209120000_manager_v2_up.sql`.
4. Retour arrière possible : `..._down.sql` (supprime uniquement les tables `mgr_*`).

Sans migration, le gestionnaire fonctionne en mode « installation en attente » : il l'indique clairement et n'affiche aucune donnée fictive. Le site public garde exactement son comportement actuel.

## Commandes

1. Le site calcule et affiche la commande comme aujourd'hui.
2. Au moment de l'envoi EmailJS, le pont enregistre d'abord la commande via `/api/shop/order` (clé d'idempotence ⇒ aucun doublon).
3. Le serveur recalcule sous-total, livraison, réduction et total à partir de la base ; tout écart avec le navigateur est consigné.
4. L'e-mail part ensuite ; son résultat (`envoyé` / `échoué`) est noté sur la commande. Une commande n'est jamais perdue si l'e-mail échoue.

## Tests

```bash
node --test tests/api.test.mjs                     # 24 tests API (faux Supabase en mémoire)
bash tests/sql/run.sh                              # migration + RLS + retour arrière sur PostgreSQL local
node tests/ui.smoke.mjs                            # 40 vérifications navigateur (ordinateur + téléphone)
node tests/bridge.smoke.mjs                        # 13 vérifications sur la vraie page publique (aucun e-mail réel)
node tests/ui-server.mjs                           # serveur local de démonstration (données de test)
```
