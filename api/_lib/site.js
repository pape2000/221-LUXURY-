// 221 LUXURY — Documents du site public gérés depuis le gestionnaire :
//   layout     : ordre, visibilité et contenus des sections de la page d'accueil
//   typography : polices d'écriture (police générale + zones indépendantes)
//   identity   : nom, logo, favicon, slogans, descriptions, annonces
// Chaque document existe en trois états dans mgr_settings (aucune nouvelle table) :
//   site.<doc>           version publiée (lue par le site public)
//   site.<doc>.draft     brouillon en cours (visible seulement en aperçu, session du gestionnaire requise)
//   site.<doc>.previous  version publiée précédente (pour revenir en arrière)
import { HttpError } from './http.js';

export const DOCS = ['layout', 'typography', 'identity'];

// ---------------------------------------------------------------- polices
// Catalogue fermé : seules ces polices peuvent être enregistrées (aucune URL libre).
// Chaque police a une pile de secours : si la ressource externe ne charge pas, le texte reste lisible.
const STACKS = {
  serif: "'Times New Roman', Georgia, serif",
  sans: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  display: "'Helvetica Neue', Arial, sans-serif",
  condensed: "'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"
};
const F = (family, cat, weights, note = '') => ({ id: family.toLowerCase().replace(/[^a-z0-9]+/g, '-'), family, cat, weights, google: true, note });
export const FONTS = [
  F('Cormorant Garamond', 'serif', '300;400;500;600', 'Élégante, classique (police actuelle des titres)'),
  F('Playfair Display', 'serif', '400;500;600;700', 'Contrastée, éditoriale'),
  F('Bodoni Moda', 'serif', '400;500;600', 'Haute couture'),
  F('Italiana', 'serif', '400', 'Fine et aérienne'),
  F('Cinzel', 'serif', '400;500;600', 'Capitales gravées'),
  F('Marcellus', 'serif', '400', 'Capitales classiques'),
  F('Prata', 'serif', '400', 'Didone raffinée'),
  F('Gilda Display', 'serif', '400', 'Didone douce'),
  F('DM Serif Display', 'serif', '400', 'Titres affirmés'),
  F('Libre Caslon Display', 'serif', '400', 'Éditoriale'),
  F('EB Garamond', 'serif', '400;500;600', 'Lecture confortable'),
  F('Lora', 'serif', '400;500;600', 'Lecture confortable'),
  F('Libre Baskerville', 'serif', '400;700', 'Lecture classique'),
  F('Spectral', 'serif', '300;400;500', 'Lecture moderne'),
  F('Forum', 'serif', '400', 'Antique, majuscules'),
  F('Jost', 'sans', '300;400;500;600', 'Géométrique (police actuelle des textes)'),
  F('Inter', 'sans', '300;400;500;600', 'Très lisible'),
  F('Manrope', 'sans', '300;400;500;600', 'Moderne et nette'),
  F('Montserrat', 'sans', '300;400;500;600;700', 'Géométrique, polyvalente'),
  F('Poppins', 'sans', '300;400;500;600', 'Ronde, moderne'),
  F('DM Sans', 'sans', '300;400;500;600', 'Sobre'),
  F('Outfit', 'sans', '300;400;500;600', 'Contemporaine'),
  F('Figtree', 'sans', '300;400;500;600', 'Chaleureuse'),
  F('Plus Jakarta Sans', 'sans', '300;400;500;600', 'Élégante'),
  F('Sora', 'sans', '300;400;500;600', 'Technique'),
  F('Raleway', 'sans', '300;400;500;600', 'Fine, élégante'),
  F('Lato', 'sans', '300;400;700', 'Classique du web'),
  F('Work Sans', 'sans', '300;400;500;600', 'Neutre'),
  F('Nunito Sans', 'sans', '300;400;600', 'Douce'),
  F('Karla', 'sans', '300;400;500;600', 'Compacte'),
  F('Questrial', 'sans', '400', 'Épurée'),
  F('Tenor Sans', 'sans', '400', 'Luxe discret'),
  F('Josefin Sans', 'sans', '300;400;600', 'Vintage géométrique'),
  F('Space Grotesk', 'sans', '300;400;500;600', 'Caractère moderne'),
  F('Syne', 'display', '400;500;600;700', 'Mode, audacieuse'),
  F('Archivo', 'sans', '300;400;500;600;700', 'Robuste'),
  F('Bebas Neue', 'condensed', '400', 'Capitales condensées, impact'),
  F('Oswald', 'condensed', '300;400;500;600', 'Condensée'),
  F('Anton', 'condensed', '400', 'Très condensée, impact'),
  F('Barlow Condensed', 'condensed', '300;400;500;600', 'Condensée élégante'),
  { id: 'system-serif', family: 'Georgia', cat: 'serif', weights: '', google: false, note: 'Police système, sans téléchargement' },
  { id: 'system-sans', family: 'Arial', cat: 'sans', weights: '', google: false, note: 'Police système, sans téléchargement' }
];
const FONT_BY_ID = new Map(FONTS.map(f => [f.id, f]));
export const TYPO_ZONES = [
  ['headings', 'Grands titres'], ['subtitles', 'Sous-titres'], ['paragraphs', 'Paragraphes'],
  ['product_names', 'Noms des produits'], ['prices', 'Prix'], ['nav', 'Menus de navigation'],
  ['buttons', 'Boutons'], ['section_texts', 'Textes des sections'], ['footer', 'Pied de page']
];
export function fontStack(id) {
  const f = FONT_BY_ID.get(id);
  if (!f) return null;
  return `'${f.family}', ${STACKS[f.cat] || STACKS.sans}`;
}
export function googleCssUrl(ids) {
  const fams = [...new Set(ids)].map(id => FONT_BY_ID.get(id)).filter(f => f && f.google);
  if (!fams.length) return null;
  return 'https://fonts.googleapis.com/css2?' + fams.map(f => `family=${encodeURIComponent(f.family).replace(/%20/g, '+')}:wght@${f.weights}`).join('&') + '&display=swap';
}
// Typographie prête à appliquer : variables CSS + feuille Google Fonts (affichage « swap » + piles de secours).
export function resolveTypography(t) {
  if (!t) return null;
  const vars = {};
  const used = [];
  if (t.global && FONT_BY_ID.has(t.global)) { vars['--lux-font-global'] = fontStack(t.global); used.push(t.global); }
  for (const [z] of TYPO_ZONES) {
    const id = t.zones?.[z] || null;
    if (id && FONT_BY_ID.has(id)) { vars[`--lux-font-${z.replace(/_/g, '-')}`] = fontStack(id); used.push(id); }
  }
  return { vars, css: googleCssUrl(used) };
}

// ---------------------------------------------------------------- sections de l'accueil
// Sections intégrées au site (identifiants stables, repérés dans la page par data-lux-block).
// Les champs vides conservent le texte d'origine du site (et sa traduction anglaise).
export const NATIVE_BLOCKS = [
  { id: 'hero', name: 'Bannière principale (vidéo)', tone: 'noir', fields: ['eyebrow', 'button_text', 'button_link', 'button2_text', 'button2_link'], note: 'Le slogan et le texte de présentation se modifient dans Détails › Détails du site web.' },
  { id: 'strip', name: 'Bandeau défilant', tone: 'noir', fields: ['items'] },
  { id: 'collections', name: 'Collections', tone: 'blanc', fields: ['eyebrow', 'heading', 'text'] },
  { id: 'nouveautes', name: 'Nouveautés', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'button_text', 'button_link'] },
  { id: 'populaires', name: 'Pièces populaires', tone: 'blanc', fields: ['eyebrow', 'heading', 'button_text', 'button_link'], note: 'Affiche les produits portant une étiquette « Populaire » ou « Best-seller » (sinon tout le catalogue).' },
  { id: 'promo', name: 'Offre en cours', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'button_text', 'button_link'] },
  { id: 'selection', name: 'Nos meilleures ventes (tout le catalogue)', tone: 'blanc', fields: ['eyebrow', 'heading', 'text'], defaultVisible: false, note: 'Désactivée par défaut : elle affichait exactement les mêmes produits que « Pièces populaires ».' },
  { id: 'maison', name: 'Notre maison (vidéo)', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'show_stats'], note: 'Vérifiez les chiffres affichés (clients, note moyenne) : masquez-les s’ils ne sont pas exacts.' },
  { id: 'communaute', name: 'Artistes — communauté Instagram', tone: 'blanc', fields: ['eyebrow', 'heading'] },
  { id: 'pourquoi', name: 'Pourquoi nous choisir ?', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'artists'], isNew: true, note: 'S’affiche dès qu’au moins un artiste actif est enregistré.' },
  { id: 'newsletter', name: 'Cercle privé (newsletter)', tone: 'blanc', fields: ['eyebrow', 'heading', 'text'] },
  { id: 'livraison', name: 'Livraison — votre satisfaction, notre priorité', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'image_url', 'show_modes', 'items'], isNew: true, note: 'Placée juste avant le pied de page. Les zones et tarifs viennent de la rubrique Livraison.' }
];
const NATIVE_IDS = new Set(NATIVE_BLOCKS.map(b => b.id));

// Contenus par défaut des nouvelles sections : uniquement des engagements DÉJÀ annoncés sur le site
// (bandeau d'annonce, panier, pied de page). Tout reste modifiable par la boutique.
export const DEFAULT_CONTENT = {
  pourquoi: { eyebrow: 'Pourquoi nous choisir ?', heading: 'Ils portent 221 LUXURY', text: 'Des artistes qui partagent notre exigence du détail.', artists: [] },
  livraison: {
    eyebrow: 'Livraison', heading: 'Votre satisfaction, notre priorité',
    text: 'Chaque commande est préparée avec soin et suivie jusqu’à sa remise.',
    show_modes: true,
    items: [
      { title: 'Paiement à la livraison', text: 'Disponible à Dakar.' },
      { title: 'Livraison offerte', text: 'Dès 100 000 FCFA d’achat.' },
      { title: 'Garantie authenticité', text: 'Garantie authenticité 221 LUXURY sur nos pièces.' },
      { title: 'Une question ?', text: 'Notre équipe vous répond sur WhatsApp au +221 77 846 21 57.' }
    ]
  }
};

export function defaultLayout() {
  return {
    blocks: NATIVE_BLOCKS.map(b => ({ id: b.id, visible: b.defaultVisible !== false, content: DEFAULT_CONTENT[b.id] ? structuredClone(DEFAULT_CONTENT[b.id]) : {} }))
  };
}

// ---------------------------------------------------------------- validation
const str = (v, max, label) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string') throw new HttpError(400, 'VALIDATION', `${label} : texte attendu.`);
  const t = v.replace(/\r\n/g, '\n').trim();
  if (t.length > max) throw new HttpError(400, 'VALIDATION', `${label} : ${max} caractères maximum.`);
  return t;
};
// Liens autorisés : pages du site (#/…), chemins du site (/…) ou adresses https.
export const safeLink = (v, label) => {
  const t = str(v, 600, label);
  if (!t) return '';
  if (/^(#\/|\/(?!\/)|https:\/\/)/.test(t) && !/[\s<>"']/.test(t)) return t;
  throw new HttpError(400, 'VALIDATION', `${label} : lien invalide (utilisez #/…, /… ou https://…).`);
};
const bool = v => v === true || v === 'true';

function cleanArtist(a, i) {
  const n = `Artiste ${i + 1}`;
  const out = {
    id: /^[a-z0-9-]{4,40}$/.test(a?.id || '') ? a.id : `a${Date.now().toString(36)}${i}`,
    name: str(a?.name, 80, `${n} — nom`),
    role: str(a?.role, 60, `${n} — activité`),
    description: str(a?.description, 600, `${n} — description`),
    style: str(a?.style, 300, `${n} — style / univers`),
    photo: safeLink(a?.photo, `${n} — photo principale`),
    photo_small: safeLink(a?.photo_small, `${n} — petite photo`),
    link_text: str(a?.link_text, 60, `${n} — texte du lien`),
    link_url: safeLink(a?.link_url, `${n} — lien`),
    layout: ['image-left', 'image-right'].includes(a?.layout) ? a.layout : 'image-left',
    validated: bool(a?.validated),
    active: bool(a?.active)
  };
  if (!out.name) throw new HttpError(400, 'VALIDATION', `${n} : le nom est obligatoire.`);
  if (out.active && !out.photo) throw new HttpError(400, 'VALIDATION', `${out.name} : ajoutez une photo principale avant d’activer la fiche.`);
  if (out.active && !out.validated) throw new HttpError(400, 'VALIDATION', `${out.name} : confirmez que les photos et les informations ont été fournies ou validées par vous avant d’activer la fiche.`);
  return out;
}

function cleanContent(id, c) {
  c = c && typeof c === 'object' ? c : {};
  const out = {};
  const label = (NATIVE_BLOCKS.find(b => b.id === id)?.name) || 'Section';
  if ('eyebrow' in c) out.eyebrow = str(c.eyebrow, 80, `${label} — sur-titre`);
  if ('heading' in c) out.heading = str(c.heading, 140, `${label} — titre`);
  if ('text' in c) out.text = str(c.text, 1200, `${label} — texte`);
  for (const k of ['button_text', 'button2_text']) if (k in c) out[k] = str(c[k], 40, `${label} — texte du bouton`);
  for (const k of ['button_link', 'button2_link']) if (k in c) out[k] = safeLink(c[k], `${label} — lien du bouton`);
  if ('image_url' in c) out.image_url = safeLink(c.image_url, `${label} — image`);
  if ('show_modes' in c) out.show_modes = bool(c.show_modes);
  if ('show_stats' in c) out.show_stats = bool(c.show_stats);
  if ('items' in c) {
    if (!Array.isArray(c.items) || c.items.length > 12) throw new HttpError(400, 'VALIDATION', `${label} : 12 éléments maximum.`);
    out.items = id === 'strip'
      ? c.items.map((x, i) => str(typeof x === 'string' ? x : x?.text, 80, `${label} — message ${i + 1}`)).filter(Boolean)
      : c.items.map((x, i) => ({ title: str(x?.title, 80, `${label} — élément ${i + 1}`), text: str(x?.text, 300, `${label} — élément ${i + 1}`) })).filter(x => x.title || x.text);
  }
  if ('artists' in c) {
    if (!Array.isArray(c.artists) || c.artists.length > 24) throw new HttpError(400, 'VALIDATION', '24 artistes maximum.');
    out.artists = c.artists.map(cleanArtist);
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateLayout(v) {
  if (!v || !Array.isArray(v.blocks)) throw new HttpError(400, 'VALIDATION', 'Mise en page invalide.');
  if (v.blocks.length > 80) throw new HttpError(400, 'VALIDATION', 'Trop de sections.');
  const seen = new Set();
  const blocks = [];
  for (const b of v.blocks) {
    const id = String(b?.id || '');
    const isCustom = id.startsWith('c:') && UUID.test(id.slice(2));
    if (!NATIVE_IDS.has(id) && !isCustom) throw new HttpError(400, 'VALIDATION', `Section inconnue : ${id}`);
    if (seen.has(id)) continue;
    seen.add(id);
    blocks.push(isCustom ? { id, visible: b.visible !== false } : { id, visible: b.visible !== false, content: cleanContent(id, b.content) });
  }
  // Une section intégrée n'est jamais perdue : si elle manque, elle est ajoutée (masquée) à la fin.
  for (const nb of NATIVE_BLOCKS) if (!seen.has(nb.id)) blocks.push({ id: nb.id, visible: false, content: DEFAULT_CONTENT[nb.id] ? structuredClone(DEFAULT_CONTENT[nb.id]) : {} });
  return { blocks };
}

export function validateTypography(v) {
  v = v && typeof v === 'object' ? v : {};
  const pickFont = (id, label) => {
    if (id == null || id === '') return null;
    if (!FONT_BY_ID.has(id)) throw new HttpError(400, 'VALIDATION', `${label} : police inconnue.`);
    return id;
  };
  const zones = {};
  for (const [z, label] of TYPO_ZONES) zones[z] = pickFont(v.zones?.[z], label);
  return { global: pickFont(v.global, 'Police principale'), zones };
}

export const IDENTITY_FIELDS = [
  ['site_name', 'Nom du site', 80], ['copyright_name', 'Nom dans le pied de page (©)', 80],
  ['slogan', 'Slogan principal', 80], ['slogan_accent', 'Suite du slogan (en italique)', 80],
  ['presentation', 'Texte de présentation (bannière principale)', 400], ['footer_description', 'Description du pied de page', 400],
  ['tab_title', 'Titre de l’onglet du navigateur', 90]
];
export function validateIdentity(v) {
  v = v && typeof v === 'object' ? v : {};
  const out = {};
  for (const [k, label, max] of IDENTITY_FIELDS) out[k] = str(v[k], max, label);
  if (out.site_name && out.site_name.length < 2) throw new HttpError(400, 'VALIDATION', 'Nom du site : 2 caractères minimum.');
  out.announcements = Array.isArray(v.announcements) ? v.announcements.slice(0, 6).map((x, i) => str(x, 90, `Annonce ${i + 1}`)).filter(Boolean) : [];
  out.logo_url = safeLink(v.logo_url, 'Logo');
  out.logo_footer_url = safeLink(v.logo_footer_url, 'Logo du pied de page');
  out.favicon_url = safeLink(v.favicon_url, 'Favicon');
  return out;
}

export const VALIDATORS = { layout: validateLayout, typography: validateTypography, identity: validateIdentity };
export const EMPTY = { layout: defaultLayout, typography: () => ({ global: null, zones: Object.fromEntries(TYPO_ZONES.map(([z]) => [z, null])) }), identity: () => validateIdentity({}) };
