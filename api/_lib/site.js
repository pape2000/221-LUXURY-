// 221 LUXURY — Documents du site public gérés depuis le gestionnaire :
//   layout     : ordre, visibilité et contenus des sections de la page d'accueil
//   typography : polices d'écriture (police générale + zones indépendantes)
//   identity   : nom, logo, favicon, slogans, descriptions, annonces
// Chaque document existe en trois états dans mgr_settings (aucune nouvelle table) :
//   site.<doc>           version publiée (lue par le site public)
//   site.<doc>.draft     brouillon en cours (visible seulement en aperçu, session du gestionnaire requise)
//   site.<doc>.previous  version publiée précédente (pour revenir en arrière)
import { HttpError } from './http.js';

export const DOCS = ['layout', 'typography', 'identity', 'selection', 'community'];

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

// ---------------------------------------------------------------- icônes (traits fins, 24×24, sans remplissage)
export const ICONS = {
  livraison: ['Livraison', '<path d="M1.5 6.5h12v9h-12z"/><path d="M13.5 9.5h4.2l3 3.2v2.8h-7.2"/><circle cx="5.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'],
  assistance: ['Assistance', '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><path d="M4 13h2.5v5H4.8A.8.8 0 0 1 4 17.2z"/><path d="M20 13h-2.5v5h1.7a.8.8 0 0 0 .8-.8z"/><path d="M17.5 18c0 1.6-1.8 2.5-4.5 2.5"/>'],
  satisfaction: ['Satisfaction', '<circle cx="12" cy="12" r="9"/><path d="M8.3 14.2c.9 1.3 2.2 2 3.7 2s2.8-.7 3.7-2"/><path d="M9 9.6h.01M15 9.6h.01"/>'],
  confiance: ['Confiance', '<path d="M12 2.8 4.5 5.6v5.6c0 4.7 3.2 8.4 7.5 10 4.3-1.6 7.5-5.3 7.5-10V5.6z"/><path d="m8.7 12 2.3 2.3 4.4-4.6"/>'],
  coeur: ['Cœur', '<path d="M12 20s-7.5-4.5-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.5 12 20 12 20z"/>'],
  diamant: ['Diamant', '<path d="M6.5 4h11l3.5 5-9 11-9-11z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>'],
  cadeau: ['Cadeau', '<path d="M3.5 9h17v3.5h-17zM5 12.5h14V21H5zM12 9v12"/><path d="M12 9c-1.5-3.8-6-4.3-6-1.6C6 9 12 9 12 9zm0 0c1.5-3.8 6-4.3 6-1.6C18 9 12 9 12 9z"/>'],
  colis: ['Colis', '<path d="m12 2.8 8.5 4.6v9.2L12 21.2l-8.5-4.6V7.4z"/><path d="M3.5 7.4 12 12l8.5-4.6M12 12v9.2M7.8 5.1l8.5 4.6"/>'],
  paiement: ['Paiement', '<rect x="2.5" y="5.5" width="19" height="13" rx="1.5"/><path d="M2.5 9.5h19M6 15h4"/>'],
  securite: ['Sécurité', '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7M12 14.5v2.5"/>'],
  etoile: ['Étoile', '<path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>'],
  retour: ['Retours', '<path d="M4 9.5h11.5a4.5 4.5 0 0 1 0 9H9"/><path d="m7.5 6-3.5 3.5 3.5 3.5"/>'],
  horloge: ['Rapidité', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/>'],
  lieu: ['Zones', '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'],
  telephone: ['Téléphone', '<path d="M5 3.5h3.5l1.6 4.2-2.2 1.4a11 11 0 0 0 7 7l1.4-2.2 4.2 1.6V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.1 1.5 1.5 0 0 1 5 3.5z"/>'],
  message: ['Message', '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'],
  couronne: ['Couronne', '<path d="m3.5 8 4.2 3.5L12 5l4.3 6.5L20.5 8 19 18H5z"/><path d="M5 21h14"/>'],
  main: ['Fait main', '<path d="M8 12.5V5.8a1.3 1.3 0 0 1 2.6 0V11M10.6 10.5V4.5a1.3 1.3 0 0 1 2.6 0v6M13.2 10.5V5.8a1.3 1.3 0 0 1 2.6 0v6.5M15.8 11V8.3a1.3 1.3 0 0 1 2.6 0v5.2c0 4-2.7 7-6.6 7-2.6 0-4.1-1.3-5.4-3.4l-2.2-3.7a1.3 1.3 0 0 1 2.2-1.4L8 13.6"/>']
};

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
  { id: 'vitrine', name: 'Sélection (carrousel de publications)', tone: 'blanc', fields: [], isNew: true, manage: '#/products/selection', note: 'Titre, texte, publications et nombre d’éléments visibles : Produits › Sections › Sélection. Sans publication active, la section n’apparaît pas.' },
  { id: 'communaute', name: 'Suivez-nous @221__luxury (galerie communauté)', tone: 'blanc', fields: ['eyebrow', 'heading'], manage: '#/products/community', note: 'Les photos de la galerie (déjà présentes et nouvelles) se gèrent dans Produits › Sections › Communauté.' },
  { id: 'pourquoi', name: 'Pourquoi nous choisir ?', tone: 'noir', fields: ['eyebrow', 'heading', 'text', 'artists'], isNew: true, note: 'S’affiche dès qu’au moins un artiste actif est enregistré.' },
  { id: 'newsletter', name: 'Cercle privé (newsletter)', tone: 'blanc', fields: ['eyebrow', 'heading', 'text'] },
  { id: 'livraison', name: 'Livraison, assistance, satisfaction, confiance', tone: 'clair', fields: ['eyebrow', 'heading', 'items'], isNew: true, note: 'Dernière section du site, juste avant le pied de page : quatre icônes avec titre et description.' }
];
const NATIVE_IDS = new Set(NATIVE_BLOCKS.map(b => b.id));

// Contenus par défaut des nouvelles sections : uniquement des engagements DÉJÀ annoncés sur le site
// (bandeau d'annonce, panier, pied de page). Tout reste modifiable par la boutique.
export const DEFAULT_CONTENT = {
  pourquoi: { eyebrow: 'Pourquoi nous choisir ?', heading: 'Ils portent 221 LUXURY', text: 'Des artistes qui partagent notre exigence du détail.', artists: [] },
  // Textes fournis par la boutique (mission du 12/12/2026) ; modifiables dans le gestionnaire.
  livraison: {
    eyebrow: '', heading: '',
    items: [
      { icon: 'livraison', title: 'Livraison', text: 'Livraison partout au Sénégal.' },
      { icon: 'assistance', title: 'Assistance', text: 'Une équipe à votre écoute.' },
      { icon: 'satisfaction', title: 'Satisfaction', text: 'Votre satisfaction est notre priorité.' },
      { icon: 'confiance', title: 'Confiance', text: 'Une expérience d’achat soignée.' }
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
      : c.items.map((x, i) => ({ icon: ICONS[x?.icon] ? x.icon : (id === 'livraison' ? 'livraison' : ''), title: str(x?.title, 80, `${label} — élément ${i + 1}`), text: str(x?.text, 300, `${label} — élément ${i + 1}`) })).filter(x => x.title || x.text);
  }
  if ('artists' in c) {
    if (!Array.isArray(c.artists) || c.artists.length > 24) throw new HttpError(400, 'VALIDATION', '24 artistes maximum.');
    out.artists = c.artists.map(cleanArtist);
  }
  return out;
}

// Apparence propre à une section (n'affecte jamais les autres sections).
const HEX = /^#[0-9a-f]{6}$/i;
const num = (v, min, max) => { if (v == null || v === '') return null; const n = Number(v); if (!Number.isFinite(n)) return null; return Math.min(max, Math.max(min, Math.round(n * 100) / 100)); };
export function cleanStyle(st) {
  st = st && typeof st === 'object' ? st : {};
  const font = (id, label) => { if (id == null || id === '') return null; if (!FONT_BY_ID.has(id)) throw new HttpError(400, 'VALIDATION', `${label} : police inconnue.`); return id; };
  const color = (v, label) => { if (v == null || v === '') return null; if (!HEX.test(v)) throw new HttpError(400, 'VALIDATION', `${label} : couleur invalide.`); return v.toLowerCase(); };
  const w = v => [300, 400, 500, 600, 700].includes(Number(v)) ? Number(v) : null;
  const out = {
    title_font: font(st.title_font, 'Police du titre'), text_font: font(st.text_font, 'Police de la description'),
    title_scale: num(st.title_scale, .6, 1.6), text_scale: num(st.text_scale, .8, 1.4),
    title_weight: w(st.title_weight), text_weight: w(st.text_weight),
    spacing: num(st.spacing, .4, 1.8), letter: num(st.letter, -0.05, 0.3),
    align: ['left', 'center'].includes(st.align) ? st.align : null,
    title_color: color(st.title_color, 'Couleur du titre'), text_color: color(st.text_color, 'Couleur du texte'),
    eyebrow_color: color(st.eyebrow_color, 'Couleur du sur-titre'), background: color(st.background, 'Couleur de fond')
  };
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
  return out;
}
export function layoutFonts(layout) {
  const ids = [];
  for (const b of layout?.blocks || []) for (const k of ['title_font', 'text_font']) if (b.style?.[k]) ids.push(b.style[k]);
  return [...new Set(ids)];
}

const RETIRED = new Set(['reseau']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateLayout(v) {
  if (!v || !Array.isArray(v.blocks)) throw new HttpError(400, 'VALIDATION', 'Mise en page invalide.');
  if (v.blocks.length > 80) throw new HttpError(400, 'VALIDATION', 'Trop de sections.');
  const seen = new Set();
  const blocks = [];
  for (const b of v.blocks) {
    const id = String(b?.id || '');
    if (RETIRED.has(id)) continue; // ancienne galerie en double (remplacée par la galerie existante « Suivez-nous »)
    const isCustom = id.startsWith('c:') && UUID.test(id.slice(2));
    if (!NATIVE_IDS.has(id) && !isCustom) throw new HttpError(400, 'VALIDATION', `Section inconnue : ${id}`);
    if (seen.has(id)) continue;
    seen.add(id);
    const removed = !isCustom && b.removed === true;
    const blk = isCustom ? { id, visible: b.visible !== false } : { id, visible: removed ? false : b.visible !== false, content: removed ? {} : cleanContent(id, b.content) };
    if (removed) blk.removed = true;
    const style = removed ? {} : cleanStyle(b.style);
    if (Object.keys(style).length) blk.style = style;
    blocks.push(blk);
  }
  // Une section intégrée n'est jamais perdue : absente (ancienne version, nouvelle section), elle est
  // remise à sa place d'origine avec sa visibilité par défaut.
  NATIVE_BLOCKS.forEach((nb, i) => {
    if (seen.has(nb.id)) return;
    let at = 0;
    for (let k = i - 1; k >= 0; k--) { const j = blocks.findIndex(x => x.id === NATIVE_BLOCKS[k].id); if (j >= 0) { at = j + 1; break; } }
    blocks.splice(at, 0, { id: nb.id, visible: nb.defaultVisible !== false, content: DEFAULT_CONTENT[nb.id] ? structuredClone(DEFAULT_CONTENT[nb.id]) : {} });
    seen.add(nb.id);
  });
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

const itemId = (v, i) => /^[a-z0-9-]{4,40}$/.test(v || '') ? v : `p${Date.now().toString(36)}${i}`;
// Sélection : grande photo + personne + note réelle facultative + produit du catalogue (lu à jour à chaque affichage).
export const SELECTION_DEFAULTS = { eyebrow: 'Sélection', heading: 'Portés par vous', text: '', per_view: { desktop: 3, tablet: 2, mobile: 1 } };
const perView = (v, k, min, max) => { const n = Number(v?.[k]); return Number.isInteger(n) && n >= min && n <= max ? n : SELECTION_DEFAULTS.per_view[k]; };
export function validateSelection(v) {
  const items = Array.isArray(v?.items) ? v.items : [];
  if (items.length > 40) throw new HttpError(400, 'VALIDATION', '40 publications maximum.');
  return {
    eyebrow: v && 'eyebrow' in v ? str(v.eyebrow, 80, 'Sélection — sur-titre') : SELECTION_DEFAULTS.eyebrow,
    heading: v && 'heading' in v ? str(v.heading, 140, 'Sélection — titre') : SELECTION_DEFAULTS.heading,
    text: v && 'text' in v ? str(v.text, 600, 'Sélection — texte') : SELECTION_DEFAULTS.text,
    per_view: { desktop: perView(v?.per_view, 'desktop', 1, 4), tablet: perView(v?.per_view, 'tablet', 1, 3), mobile: perView(v?.per_view, 'mobile', 1, 2) },
    items: items.map((x, i) => {
      const n = `Publication ${i + 1}`;
      const rating = x?.rating == null || x.rating === '' ? null : Number(x.rating);
      if (rating != null && !(rating >= 1 && rating <= 5 && Math.round(rating * 2) === rating * 2)) throw new HttpError(400, 'VALIDATION', `${n} : note entre 1 et 5 (par demi-étoile).`);
      const reviews = x?.reviews == null || x.reviews === '' ? null : Number(x.reviews);
      if (reviews != null && !(Number.isInteger(reviews) && reviews >= 1 && reviews <= 1_000_000)) throw new HttpError(400, 'VALIDATION', `${n} : nombre d’évaluations invalide.`);
      const date = str(x?.date, 10, `${n} — date`);
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'VALIDATION', `${n} : date invalide.`);
      const out = {
        id: itemId(x?.id, i), photo: safeLink(x?.photo, `${n} — photo`), name: str(x?.name, 60, `${n} — nom`),
        date, rating, reviews, comment: str(x?.comment, 500, `${n} — commentaire`),
        product_id: UUID.test(x?.product_id || '') ? x.product_id : null, active: bool(x?.active)
      };
      if (out.active && !out.photo) throw new HttpError(400, 'VALIDATION', `${out.name || n} : ajoutez une photo avant d’activer la publication.`);
      return out;
    })
  };
}
// Les 9 photos de la galerie publique « Suivez-nous @221__luxury » (extraites telles quelles du site, assets/communaute/)
// et leurs liens Instagram d'origine : c'est le contenu de départ de Produits › Sections › Communauté.
const IG_Q = '?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw==';
export const COMMUNITY_BUILTIN = ['ngaakablinde_official', 'dudufaitdesvideos', 'yerimjamess', 'moodboy.sn', 'zo_flame', 'dip_doundouguissofficiel', 'forever_gentle', 'math_mes_videos', 'akatsuki_sn_officiel']
  .map((h, i) => ({ id: `galerie-0${i + 1}`, photo: `/assets/communaute/communaute-0${i + 1}.webp`, name: '@' + h, description: '', instagram: `https://www.instagram.com/${h}${IG_Q}`, active: true }));
export const INSTAGRAM = /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?(\?[^\s<>"']*)?$/;
export function validateCommunity(v) {
  const items = Array.isArray(v?.items) ? v.items : [];
  if (items.length > 60) throw new HttpError(400, 'VALIDATION', '60 photos maximum.');
  return {
    items: items.map((x, i) => {
      const n = `Photo ${i + 1}`;
      let ig = str(x?.instagram, 300, `${n} — lien Instagram`);
      if (/^@?[A-Za-z0-9._]{1,30}$/.test(ig)) ig = `https://www.instagram.com/${ig.replace(/^@/, '')}/`;
      if (ig && !INSTAGRAM.test(ig)) throw new HttpError(400, 'VALIDATION', `${n} : lien Instagram invalide (ex. https://www.instagram.com/221__luxury/).`);
      const out = { id: itemId(x?.id, i), photo: safeLink(x?.photo, `${n} — photo`), name: str(x?.name, 60, `${n} — nom`), description: str(x?.description, 200, `${n} — description`), instagram: ig, active: bool(x?.active) };
      if (out.active && !out.photo) throw new HttpError(400, 'VALIDATION', `${out.name || n} : ajoutez une photo avant d’activer.`);
      return out;
    })
  };
}

export const VALIDATORS = { layout: validateLayout, typography: validateTypography, identity: validateIdentity, selection: validateSelection, community: validateCommunity };
export const EMPTY = { layout: defaultLayout, typography: () => ({ global: null, zones: Object.fromEntries(TYPO_ZONES.map(([z]) => [z, null])) }), identity: () => validateIdentity({}), selection: () => validateSelection({}), community: () => ({ items: structuredClone(COMMUNITY_BUILTIN) }) };
