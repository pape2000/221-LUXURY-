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
node --test tests/api.test.mjs                     # 37 tests API (faux Supabase en mémoire)
bash tests/sql/run.sh                              # migration + RLS + retour arrière sur PostgreSQL local
node tests/ui.smoke.mjs                            # 73 vérifications navigateur (ordinateur + téléphone)
node tests/bridge.smoke.mjs                        # 17 vérifications sur la vraie page publique (aucun e-mail réel)
node tests/checkout.smoke.mjs                      # 36 vérifications du bouton « Confirmer la commande »
node tests/site.smoke.mjs                          # 36 vérifications : site premium + Sections, Polices, Détails du site web
node tests/ui-server.mjs                           # serveur local de démonstration (données de test)
```

## Site public premium et autonomie (v3)

### Direction artistique
- `221-luxury-premium.css` : palette noir et blanc, sections noires et blanches alternées, typographies, boutons adaptés au ton de chaque section, animations discrètes. Chargée après les styles d'origine dans `static-index.html` ; la retirer rétablit l'ancien rendu. Les photos des produits ne sont jamais filtrées.
- Deux nouvelles sections dans `static-index.html` : « Pourquoi nous choisir ? » (artistes, après la communauté et la vidéo « Notre maison ») et « Livraison — votre satisfaction, notre priorité » (juste avant le pied de page). Leurs textes par défaut ne reprennent que des engagements déjà annoncés sur le site.
- Prévisualisation Vercel : `api/public.js` sert la page de la branche (production inchangée : elle lit toujours sa propre page).

### Documents du site (aucune nouvelle table, aucune migration)
Stockés dans `mgr_settings` : `site.<doc>` (publié), `site.<doc>.draft` (brouillon), `site.<doc>.previous` (version précédente).

| Document | Gestionnaire | Contenu |
|---|---|---|
| `layout` | Sections › Page d'accueil | ordre, visibilité et textes des 12 sections de l'accueil, artistes, informations de livraison ; sections personnalisées de la bibliothèque intégrées à l'ordre |
| `typography` | Couleurs et personnalisation › Polices d'écriture | police principale + 9 zones indépendantes (catalogue fermé de 42 polices, piles de secours) |
| `identity` | Détails › Détails du site web | nom, nom du pied de page, titre d'onglet, logo, logo du pied de page, favicon, slogan, présentation, description, annonces |

Routes : `GET/PUT /api/admin/site/<doc>`, `POST /api/admin/site/<doc>/publish|discard|revert`, `POST /api/admin/site/media` (images → stockage existant, dossier `<boutique>/site/`).
Aperçu : `/?apercu=1` affiche les brouillons uniquement avec une session valide du gestionnaire (réponse `no-store`).
Règles : désactiver une section ne supprime rien ; la suppression définitive (sections personnalisées) exige de saisir le nom de la section ; un champ vide conserve le texte d'origine du site et sa traduction anglaise ; une fiche artiste n'est affichée que si elle est active, validée par la boutique et dotée d'une photo.

### Tests ajoutés
`tests/api.test.mjs` (documents du site, validation, aperçu réservé), `tests/site.smoke.mjs` (vrais clics : sections, artistes, livraison, polices, détails du site web, aperçu, publication, persistance, téléphone), `tests/checkout.smoke.mjs` (bouton « Confirmer la commande »).

## Finitions et nouvelles rubriques (v4)

Aucune nouvelle table, aucune migration : deux nouveaux documents `mgr_settings` (`site.selection`, `site.community`, avec brouillon, version publiée et version précédente comme les autres).

### Site public (ordre par défaut)
hero · bandeau · collections · nouveautés · populaires · promo · (meilleures ventes, masquée) · **maison (vidéo)** · **Sélection** · artistes Instagram · Pourquoi nous choisir ? · **Notre communauté** · newsletter · **bandeau d'icônes (dernière section)**.
- **Bandeau d'icônes** (`livraison`) : 1 à 6 éléments icône fine + titre + description, fond clair, 4 colonnes → 2 sur téléphone. Icônes choisies dans une liste fermée (`ICONS`, api/_lib/site.js).
- **Sélection** (`vitrine`) : grandes cartes photo 4:5 (jamais déformées), nom, date, note et nombre d'évaluations *uniquement s'ils sont renseignés*, commentaire, fiche produit (photo principale, nom, prix, description courte) lue **dans le catalogue à chaque affichage** (`resolveSelection`, api/shop.js). Produit supprimé ou masqué → fiche non affichée.
- **Notre communauté** (`reseau`) : mosaïque sans trou (règle de répartition selon le nombre de photos), lien Instagram validé côté serveur (`https://instagram.com/<compte>` ou `@compte` converti), nouvel onglet, `rel="noopener noreferrer"`.
- Une section sans contenu actif n'est **pas rendue du tout** (classe `lux-off`, aucune marge ni titre).

### Gestionnaire
- **Produits › Sections › Sélection / Communauté** (`#/products/selection`, `#/products/community`) : ajouter, modifier, activer/désactiver, supprimer, réordonner (glisser ou flèches), « Sélectionner un produit » (recherche dans le catalogue visible), remplacer/retirer le produit, aperçu réel avant enregistrement, brouillon → publier.
- **Sections › Page d'accueil** : cartes avec vignette (contenu, photos, icônes et couleurs réelles), position, état, actions **Modifier · Aperçu · Personnaliser · Désactiver · Supprimer**, glisser-déposer.
  - *Aperçu* et *Personnaliser* chargent la vraie page en aperçu isolé (`/?apercu=1&seul=<section>`, session administrateur obligatoire) et la mettent à jour en direct par `postMessage` (même origine vérifiée) sans rien enregistrer.
  - *Personnaliser* : police et taille du titre, police et taille de la description (indépendantes), épaisseurs, espacement des lettres, espacement vertical, alignement, couleurs (titre, sur-titre, texte, fond). « Annuler les changements » revient à l'état enregistré ; « Apparence d'origine » efface la personnalisation. Stocké dans `blocks[].style`, validé par `cleanStyle`.
  - *Supprimer* une section intégrée = la retirer de la page (textes et apparence effacés, confirmation saisie), restaurable depuis la bibliothèque ou « Remettre sur la page ». Une section personnalisée est supprimée définitivement (confirmation saisie).

### Tests ajoutés
`tests/features.smoke.mjs` (40 vérifications, vrais clics) : section absente sans publication, association d'un vrai produit, fiche suivant le catalogue après renommage et changement de prix, modification et désactivation, Instagram invalide refusé et `@compte` converti, vignettes, aperçu isolé, personnalisation en direct + annulation + publication limitée à la section, glisser-déposer, suppression/remise, persistance après actualisation, téléphone sans débordement.

## Corrections (v5) — carrousel Sélection, galerie existante, bandeau compact

- **Sélection = vrai carrousel** (`carousel()` dans 221-luxury-v2-bridge.js) : défilement natif avec accrochage par publication (fluide, tactile au doigt), flèches précédent/suivant (avec boucle), glisser à la souris, flèches du clavier, indicateurs de position cliquables, nombre de publications visibles réglable (ordinateur 1–4, tablette 1–3, téléphone 1–2, avec aperçu de la suivante sur téléphone), centrage quand tout tient sans flèches ni points. Titre, sur-titre, petit texte et nombres visibles : `site.selection` (`eyebrow`, `heading`, `text`, `per_view`), réglés dans Produits › Sections › Sélection (« Aperçu du carrousel » = vraie page, brouillon).
- **Communauté = la galerie existante « Suivez-nous @221__luxury »** (bloc `communaute`). Ses 9 photos ont été extraites telles quelles du site (`assets/communaute/communaute-01…09.webp`, aucun recadrage ni recompression) avec leurs liens Instagram d'origine ; c'est le contenu par défaut de `site.community` (`COMMUNITY_BUILTIN`). Sans document enregistré, le site affiche exactement ces photos ; ajouter, remplacer, désactiver, supprimer, réordonner et changer un lien agit sur cette même galerie après publication. Les images d'origine restent aussi dans static-index.html (si l'API ne répond pas, la galerie d'origine s'affiche telle quelle). Le bouton « Voir plus sur Instagram » est conservé.
- La galerie « Notre communauté » ajoutée en v4 (`reseau`) faisait doublon : supprimée (balisage, styles, bloc). Une mise en page enregistrée qui la contiendrait est nettoyée sans erreur.
- **Bandeau d'icônes** plus compact (marges verticales réduites d'environ un tiers).
- Tests : `tests/features.smoke.mjs` porté à 61 vérifications (galerie existante récupérée, ajout à la suite, désactivation/suppression/remplacement/lien, carrousel : flèches, boucle, indicateurs, glisser souris, clavier, glissement au doigt sur téléphone, tablette, nombre visible réglé, titre et texte personnalisés).

## Dernière mission (v6) — options obligatoires, envoi des photos, compteur de visites

- **Options produits** : une seule couleur / une seule taille disponible → retenue d’office ; plusieurs → le client choisit (rien n’est imposé). L’option choisie devient rouge (#c8102e), « Ajouter au panier » et « Acheter » restent désactivés avec un message clair tant qu’un choix manque ; les tailles épuisées (stock 0) sont barrées et non sélectionnables. Contrôle aussi au moment de commander (panier ancien) et **côté serveur** (`checkOptions`, api/_lib/pricing.js) : une commande avec une option obligatoire manquante, inconnue ou épuisée est refusée (400 `OPTION_REQUIRED`), rien n’est enregistré et l’e-mail de commande n’est pas envoyé. Le libellé de variante de la commande affiche le nom de la couleur.
- **Photos (cause réelle)** : la règle Supabase Storage `product-images-upload` n’accepte un fichier que si son 1er dossier est l’identifiant du compte (`auth.uid()`). Le gestionnaire v2 envoyait dans `<id boutique>/…` : tous les envois (Sélection, Communauté, artistes, logo, et photos produits du gestionnaire v2) étaient refusés. Corrigé sans toucher à Supabase : chemin `<id du compte propriétaire>/site/<rubrique>/…` (et `<id compte>/<produit>/…`). En plus : réduction compatible Safari (bascule JPEG si le navigateur ne sait pas produire de WebP, réduction jusqu’à < 2 Mo), tous formats photo acceptés, aperçu immédiat pendant l’envoi, vérification que l’adresse enregistrée est lisible. Le faux stockage des tests applique désormais la même règle.
- **Compteur de visites** (Paramètres › Compteur de visites, après « Préférences générales ») : mode **réel** (visiteurs ou visites, aujourd’hui / 7 j / 30 j / depuis le début, calculé depuis `mgr_visits_daily`, actualisé chaque minute) ou **indicatif** (valeur entre min et max, changement à la fréquence choisie, même valeur pour tous les visiteurs, toujours marquée « Indicatif », non modifiable). Réglage `mgr_settings.counter`, validé côté serveur (min ≤ max). Bannière discrète noir et blanc en bas à gauche, masquable par le visiteur, cachée au panier sur téléphone.
- Tests : `options.smoke` (28), `photos.smoke` (14, vraies photos 4032×3024 + cas Safari), `counter.smoke` (14), API 39.
