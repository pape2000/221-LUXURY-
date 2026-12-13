// 221 LUXURY — calculs commerciaux purs (testables sans base de données).
// Les prix sont TOUJOURS recalculés côté serveur à partir du catalogue enregistré.

export const DEFAULT_DELIVERY_MODES = {
  dakar: { label: 'Livraison à Dakar', price: 2000 },
  banlieue: { label: 'Livraison hors Dakar', price: 3000 },
  pickup: { label: 'Retrait en boutique', price: 0 }
};

export const round = n => Math.round((Number(n) || 0) * 100) / 100;

export function personalizationTiers(product) {
  const p = product?.personalization;
  if (!p || p.enabled !== true || !Array.isArray(p.tiers)) return [];
  return p.tiers
    .map(t => ({ letters: Math.max(1, parseInt(t.letters) || 0), price: Math.max(0, parseInt(t.price) || 0) }))
    .filter(t => t.letters > 0)
    .sort((a, b) => a.letters - b.letters);
}

// Reproduit la règle du site public (getLineUnitPrice) à partir des données de la base.
export function unitPriceFor(product, line) {
  const tiers = personalizationTiers(product);
  if (line.personalization && tiers.length) {
    const tier = tiers.find(t => t.letters === Array.from(String(line.personalization)).length);
    if (tier) return tier.price;
  }
  const variants = Array.isArray(product.product_variants) ? product.product_variants : [];
  if (line.size) {
    const v = variants.find(v => String(v.size || '').trim().toLowerCase() === String(line.size).trim().toLowerCase());
    if (v && Number(v.price) > 0) return Number(v.price);
  }
  return Number(product.price) || 0;
}

// Options obligatoires (couleur, taille) : une seule option possible → retenue d'office ;
// plusieurs → le client doit avoir choisi ; une taille épuisée ou inconnue est refusée.
const norm = v => String(v ?? '').trim().toLowerCase();
export function checkOptions(product, line) {
  const out = { color: line.color || null, size: line.size || null, problems: [] };
  const colors = Array.isArray(product.product_colors) ? product.product_colors : [];
  if (colors.length === 1 && !out.color) out.color = colors[0].hex || colors[0].name || null;
  else if (colors.length > 1) {
    if (!out.color) out.problems.push({ option: 'color', reason: 'MISSING' });
    else if (!colors.some(c => norm(c.hex) === norm(out.color) || norm(c.name) === norm(out.color))) out.problems.push({ option: 'color', reason: 'UNKNOWN' });
  }
  const seen = new Map();
  for (const v of Array.isArray(product.product_variants) ? product.product_variants : []) {
    const k = norm(v.size); if (!k) continue;
    const prev = seen.get(k);
    const avail = v.stock == null || Number(v.stock) > 0;
    seen.set(k, { size: v.size, available: (prev?.available || false) || avail });
  }
  const sizes = [...seen.values()];
  if (sizes.length) {
    const available = sizes.filter(x => x.available);
    if (!out.size) {
      if (sizes.length === 1 && available.length === 1) out.size = available[0].size;
      else out.problems.push({ option: 'size', reason: available.length ? 'MISSING' : 'SOLD_OUT' });
    } else {
      const hit = seen.get(norm(out.size));
      if (!hit) out.problems.push({ option: 'size', reason: 'UNKNOWN' });
      else if (!hit.available) out.problems.push({ option: 'size', reason: 'SOLD_OUT' });
      else out.size = hit.size;
    }
  }
  return out;
}

export function priceLines(products, lines) {
  const bySlug = new Map(products.map(p => [String(p.slug), p]));
  const priced = [];
  const issues = [];
  for (let raw of lines) {
    const qty = Math.min(99, Math.max(1, parseInt(raw.qty) || 0));
    const product = bySlug.get(String(raw.id || raw.slug || ''));
    if (!product) { issues.push({ id: raw.id, reason: 'PRODUCT_NOT_FOUND' }); continue; }
    if (product.published === false) { issues.push({ id: raw.id, reason: 'PRODUCT_UNPUBLISHED' }); continue; }
    const opt = checkOptions(product, raw);
    if (opt.problems.length) issues.push({ id: raw.id, name: product.name, reason: 'OPTION_REQUIRED', problems: opt.problems });
    raw = { ...raw, color: opt.color, size: opt.size };
    const unit = round(unitPriceFor(product, raw));
    if (raw.clientUnitPrice != null && round(raw.clientUnitPrice) !== unit) {
      issues.push({ id: raw.id, reason: 'CLIENT_PRICE_MISMATCH', client: round(raw.clientUnitPrice), server: unit });
    }
    priced.push({
      product,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      categories: [].concat(product.categories || [], product.category ? [product.category] : []).map(String),
      color: raw.color || null,
      colorName: ((product.product_colors || []).find(c => norm(c.hex) === norm(raw.color) || norm(c.name) === norm(raw.color)) || {}).name || null,
      size: raw.size || null,
      personalization: raw.personalization || null,
      qty,
      unit,
      total: round(unit * qty)
    });
  }
  return { priced, issues, subtotal: round(priced.reduce((s, l) => s + l.total, 0)) };
}

// Vérifie un code promo. `usage` = { total, byCustomer } déjà enregistrés.
export function evaluatePromo(promo, { priced, subtotal }, usage = { total: 0, byCustomer: 0 }, now = new Date()) {
  if (!promo) return { ok: false, reason: 'INVALID', message: 'Code promo invalide.' };
  if (!promo.is_active) return { ok: false, reason: 'INACTIVE', message: 'Ce code promo est désactivé.' };
  if (promo.starts_at && new Date(promo.starts_at) > now) return { ok: false, reason: 'NOT_STARTED', message: "Ce code promo n'est pas encore valable." };
  if (promo.expires_at && new Date(promo.expires_at) <= now) return { ok: false, reason: 'EXPIRED', message: 'Ce code promo a expiré.' };
  if (promo.max_uses && usage.total >= promo.max_uses) return { ok: false, reason: 'MAX_USES', message: "Ce code promo a atteint sa limite d'utilisation." };
  if (promo.max_uses_per_customer && usage.byCustomer >= promo.max_uses_per_customer) return { ok: false, reason: 'MAX_PER_CUSTOMER', message: 'Vous avez déjà utilisé ce code promo.' };
  if (Number(promo.min_order_amount) > 0 && subtotal < Number(promo.min_order_amount)) {
    return { ok: false, reason: 'MIN_AMOUNT', message: `Montant minimum de commande : ${Number(promo.min_order_amount).toLocaleString('fr-FR')} FCFA.` };
  }
  const productIds = promo.product_ids || [];
  const cats = (promo.category_slugs || []).map(s => String(s).toLowerCase());
  const restricted = productIds.length > 0 || cats.length > 0;
  const eligible = restricted
    ? priced.filter(l => productIds.includes(l.productId) || l.categories.some(c => cats.includes(c.toLowerCase())))
    : priced;
  const base = round(eligible.reduce((s, l) => s + l.total, 0));
  if (base <= 0) return { ok: false, reason: 'NOT_ELIGIBLE', message: "Aucun article de votre panier n'est concerné par ce code." };
  const raw = promo.discount_type === 'percent' ? base * Number(promo.discount_value) / 100 : Number(promo.discount_value);
  const discount = Math.round(Math.min(base, Math.max(0, raw)));
  return { ok: true, discount, eligibleBase: base, message: 'Code promo appliqué.' };
}

export function computeCommission(promo, orderAmount, discount) {
  if (!promo || !promo.commission_type || promo.commission_value == null) return null;
  const value = Number(promo.commission_value) || 0;
  // Commission calculée sur le montant des articles après réduction (hors livraison).
  const base = Math.max(0, round(orderAmount - discount));
  const amount = promo.commission_type === 'percent' ? Math.round(base * value / 100) : Math.round(value);
  return { rate_type: promo.commission_type, rate_value: value, order_amount: round(orderAmount), discount_amount: round(discount), amount: Math.max(0, amount) };
}

export function orderTotals({ subtotal, shipping, discount }) {
  return { subtotal: round(subtotal), shipping: round(shipping), discount: round(discount), total: round(Math.max(0, subtotal + shipping - discount)) };
}

// Statuts de commande autorisés et transitions.
export const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'completed', 'cancelled'];
export const ORDER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'completed', 'cancelled'],
  shipped: ['completed', 'cancelled'],
  completed: [],
  cancelled: []
};
export function canTransition(from, to) {
  return (ORDER_TRANSITIONS[from] || []).includes(to);
}

// Une commission suit la commande : annulée/remboursée => commission annulée (sauf déjà payée, à traiter manuellement).
export function commissionStatusAfter(order, current) {
  if (current === 'paid') return 'paid';
  if (order.status === 'cancelled' || order.payment_status === 'refunded') return 'cancelled';
  if (order.status === 'completed' && current === 'pending') return 'validated';
  return current;
}
