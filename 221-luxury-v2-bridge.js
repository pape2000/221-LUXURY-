/* 221 LUXURY — Pont entre le gestionnaire v2 et le site public.
 * Rôle : appliquer couleurs, étiquettes, sections, réglages de livraison/SEO ; enregistrer commandes,
 * paniers abandonnés et visites ; vérifier les codes promo côté serveur.
 * Principe de sécurité : si l'API est indisponible ou la base non installée, le site garde EXACTEMENT
 * son comportement actuel (aucune fonctionnalité existante n'est retirée).
 */
(function () {
  'use strict';
  if (window.__LUX221_V2_BRIDGE__) return;
  window.__LUX221_V2_BRIDGE__ = true;

  // ------------------------------------------------------------------ rendu des sections
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { u = String(u || '').trim(); return /^(https:\/\/|\/|#)/.test(u) ? u : ''; };
  var money = function (n) { return Math.round(Number(n) || 0).toLocaleString('fr-FR') + ' FCFA'; };
  var btn = function (s) { return s.button_text && safeUrl(s.button_link) ? '<a class="btn btn-solid" href="' + esc(safeUrl(s.button_link)) + '">' + esc(s.button_text) + '</a>' : ''; };
  var paras = function (t) { return String(t || '').split(/\n{2,}/).filter(Boolean).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join(''); };

  var BASE_CSS = '.lux2{padding:clamp(3rem,7vw,6rem) clamp(1.2rem,5vw,4rem);font-family:var(--font-sans,Jost,sans-serif);color:var(--text-on-light,#211d17);background:var(--paper,#faf8f4)}' +
    '.lux2 .lux2-in{max-width:1320px;margin:0 auto}.lux2 h2{font-family:var(--font-display,serif);font-weight:400;font-size:clamp(2rem,4vw,3.2rem);margin:.2em 0 .4em;line-height:1.05}' +
    '.lux2 .eyebrow2{font-size:.72rem;letter-spacing:.32em;text-transform:uppercase;color:var(--gold-3,#96773c)}.lux2 p{color:var(--text-on-light-dim,#6b6459);line-height:1.7;max-width:62ch}' +
    '.lux2-dark{background:var(--ink,#17140f);color:var(--text-on-dark,#f4efe4)}.lux2-dark p{color:var(--text-on-dark-dim,#bdb6a8)}.lux2-center{text-align:center}.lux2-center p{margin-inline:auto}' +
    '.lux2-hero{position:relative;min-height:62vh;display:grid;align-items:end;background-size:cover;background-position:center}.lux2-hero::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(23,20,15,.1),rgba(23,20,15,.75))}.lux2-hero .lux2-in{position:relative;width:100%}' +
    '.lux2-track{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(240px,1fr);gap:1.2rem;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:.6rem}.lux2-track>*{scroll-snap-align:start}' +
    '.lux2-slides{grid-auto-columns:100%}.lux2-slide{min-height:56vh;background-size:cover;background-position:center;position:relative;display:grid;align-items:end;padding:clamp(1.5rem,4vw,3rem)}.lux2-slide::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent,rgba(23,20,15,.7))}.lux2-slide>div{position:relative;color:#f4efe4}.lux2-slide p{color:#e9e2d4}' +
    '.lux2-grid{display:grid;gap:1.4rem;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr))}@media(max-width:900px){.lux2-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '.lux2-card{display:block;text-decoration:none;color:inherit}.lux2-card .im{aspect-ratio:4/5;background:var(--stone,#ece8e0) center/cover}.lux2-card h3{font-family:var(--font-display,serif);font-weight:400;font-size:1.25rem;margin:.8rem 0 .2rem}.lux2-card .pr{font-size:.9rem}.lux2-card .pr s{color:var(--text-on-light-dim,#6b6459);margin-left:.5rem}' +
    '.lux2-banner{display:flex;gap:2rem;align-items:center;justify-content:space-between;flex-wrap:wrap}.lux2-split{display:grid;gap:clamp(1.5rem,4vw,4rem);grid-template-columns:1fr 1fr;align-items:center}.lux2-split .im{aspect-ratio:4/5;background:var(--stone,#ece8e0) center/cover}.lux2-split.rev .im{order:2}@media(max-width:800px){.lux2-split{grid-template-columns:1fr}.lux2-split.rev .im{order:0}}' +
    '.lux2 blockquote{font-family:var(--font-display,serif);font-size:clamp(1.4rem,2.6vw,2rem);font-style:italic;border-left:2px solid var(--gold-2,#c9a25f);margin:2rem 0;padding-left:1.4rem}' +
    '.lux2-custom iframe{width:100%;border:0;display:block}.lux2 .btn{margin-top:1.2rem}';

  function productCards(s, products) {
    var list = (s.product_slugs || []).map(function (slug) { return products && products[slug]; }).filter(Boolean);
    if (!list.length) return '<p style="opacity:.6">Aucun produit sélectionné.</p>';
    return list.map(function (p) {
      return '<a class="lux2-card" href="#/product?id=' + encodeURIComponent(p.slug) + '"><div class="im" style="background-image:url(\'' + esc(safeUrl(p.image)) + '\')"></div><h3>' + esc(p.name) + '</h3><div class="pr">' + money(p.price) + (p.old_price ? '<s>' + money(p.old_price) + '</s>' : '') + '</div></a>';
    }).join('');
  }

  var R = {
    hero: function (s) { return '<section class="lux2 lux2-dark lux2-hero" style="background-image:url(\'' + esc(safeUrl(s.image_url)) + '\')"><div class="lux2-in' + (s.align === 'center' ? ' lux2-center' : '') + '">' + (s.eyebrow ? '<span class="eyebrow2">' + esc(s.eyebrow) + '</span>' : '') + '<h2>' + esc(s.heading) + '</h2>' + paras(s.text) + btn(s) + '</div></section>'; },
    slider: function (s) { return '<section class="lux2 lux2-dark" style="padding:0"><div class="lux2-track lux2-slides">' + (s.slides || []).slice(0, 8).map(function (x) { return '<div class="lux2-slide" style="background-image:url(\'' + esc(safeUrl(x.image_url)) + '\')"><div><h2>' + esc(x.heading) + '</h2>' + paras(x.text) + btn(x) + '</div></div>'; }).join('') + '</div></section>'; },
    banner: function (s) { var bg = /^#[0-9a-f]{6}$/i.test(s.bg || '') ? s.bg : ''; return '<section class="lux2 lux2-dark" ' + (bg ? 'style="background:' + bg + '"' : '') + '><div class="lux2-in lux2-banner"><div>' + (s.eyebrow ? '<span class="eyebrow2">' + esc(s.eyebrow) + '</span>' : '') + '<h2>' + esc(s.heading) + '</h2>' + paras(s.text) + '</div>' + btn(s) + '</div></section>'; },
    'text-image': function (s) { return '<section class="lux2"><div class="lux2-in lux2-split' + (s.image_side === 'right' ? ' rev' : '') + '"><div class="im" style="background-image:url(\'' + esc(safeUrl(s.image_url)) + '\')"></div><div>' + (s.eyebrow ? '<span class="eyebrow2">' + esc(s.eyebrow) + '</span>' : '') + '<h2>' + esc(s.heading) + '</h2>' + paras(s.text) + btn(s) + '</div></div></section>'; },
    editorial: function (s) { return '<section class="lux2"><div class="lux2-in" style="max-width:820px">' + (s.eyebrow ? '<span class="eyebrow2">' + esc(s.eyebrow) + '</span>' : '') + '<h2>' + esc(s.heading) + '</h2>' + paras(s.text) + (s.quote ? '<blockquote>' + esc(s.quote) + '</blockquote>' : '') + '</div></section>'; },
    categories: function (s, ctx) { var cats = (ctx.categories || []).filter(function (c) { return !(s.category_slugs || []).length || s.category_slugs.indexOf(c.slug) >= 0; }); return '<section class="lux2"><div class="lux2-in"><h2>' + esc(s.heading || 'Nos catégories') + '</h2><div class="lux2-grid" style="--cols:' + Math.min(4, Math.max(2, cats.length || 2)) + '">' + cats.map(function (c) { return '<a class="lux2-card" href="#/shop?cat=' + encodeURIComponent(c.slug) + '"><div class="im" style="background-image:url(\'' + esc(safeUrl(c.image_url)) + '\')"></div><h3>' + esc(c.name) + '</h3></a>'; }).join('') + '</div></div></section>'; },
    custom: function (s) {
      // Bloc personnalisé : iframe SANS scripts (sandbox vide) => aucune exécution de code possible.
      var doc = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}' + String(s.custom_css || '').replace(/<\//g, '<\\/') + '</style></head><body>' + String(s.custom_html || '') + '</body></html>';
      return '<section class="lux2-custom"><iframe sandbox="" referrerpolicy="no-referrer" loading="lazy" title="' + esc(s.title || 'Section') + '" style="height:' + Math.min(2000, Math.max(80, Number(s.settings && s.settings.height) || 420)) + 'px" srcdoc="' + esc(doc) + '"></iframe></section>';
    }
  };
  ['product-grid', 'carousel', 'popular', 'new-arrivals', 'promotions', 'featured-collection'].forEach(function (t) {
    R[t] = function (s, ctx) {
      var inner = productCards(s, ctx.products);
      var body = t === 'carousel' ? '<div class="lux2-track">' + inner + '</div>' : '<div class="lux2-grid" style="--cols:' + (Number(s.columns) || 4) + '">' + inner + '</div>';
      return '<section class="lux2' + (t === 'promotions' ? ' lux2-dark' : '') + '"><div class="lux2-in">' + (s.eyebrow ? '<span class="eyebrow2">' + esc(s.eyebrow) + '</span>' : '') + '<h2>' + esc(s.heading) + '</h2>' + paras(s.text) + body + '</div></section>';
    };
  });

  function renderSection(section, ctx) {
    var fn = R[section.template];
    if (!fn) return '';
    var settings = Object.assign({}, section.settings || {}, section.template === 'custom' ? { custom_html: section.custom_html, custom_css: section.custom_css, title: section.title } : {});
    try { return fn(settings, ctx || {}); } catch (e) { return ''; }
  }

  window.LUX221Sections = { render: renderSection, css: BASE_CSS, templates: Object.keys(R) };
  if (window.__LUX221_RENDER_ONLY__) return;

  // ------------------------------------------------------------------ intégration au site public
  var API = '/api/shop/';
  function post(path, body, timeoutMs) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000) : null;
    return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl && ctrl.signal, credentials: 'same-origin', keepalive: path !== 'order' })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .finally(function () { if (t) clearTimeout(t); });
  }
  function ls(key, val) { try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; } }
  function rid(n) { var a = new Uint8Array(n || 16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function cartLines() {
    try {
      return (typeof readCart === 'function' ? readCart() : []).map(function (l) {
        var unit = null;
        try { if (typeof getLineUnitPrice === 'function' && typeof getProductById === 'function') unit = getLineUnitPrice(Object.assign({}, l, { product: getProductById(l.id) })); } catch (e) {}
        return { id: l.id, qty: l.qty, size: l.size || null, color: l.color || null, personalization: l.personalization || null, unitPrice: unit };
      });
    } catch (e) { return []; }
  }
  function cartKey() { var k = ls('221luxury_v2_cart_key'); if (!k) { k = 'c' + rid(12); ls('221luxury_v2_cart_key', k); } return k; }

  var config = null;

  // 1. Visites (agrégées, aucune donnée personnelle)
  try {
    if (!sessionStorage.getItem('221luxury_v2_visit')) {
      sessionStorage.setItem('221luxury_v2_visit', '1');
      var today = new Date().toISOString().slice(0, 10);
      var first = ls('221luxury_v2_visit_day') !== today;
      ls('221luxury_v2_visit_day', today);
      post('visit', { firstToday: first }, 4000).catch(function () {});
    }
  } catch (e) {}

  // 2. Couleurs du site
  var THEME_MAP = { primary: ['--gold-2'], secondary: ['--gold-1'], highlight: ['--gold-3'], text: ['--text-on-light', '--ink'], text_muted: ['--text-on-light-dim'], background: ['--paper'], background_alt: ['--champagne', '--stone'], card: ['--paper-2'], border: ['--line-on-light'] };
  function applyTheme(t) {
    if (!t) return;
    var css = ':root{';
    Object.keys(THEME_MAP).forEach(function (k) { if (/^#[0-9a-f]{6}$/i.test(t[k] || '')) THEME_MAP[k].forEach(function (v) { css += v + ':' + t[k] + ';'; }); });
    css += '}';
    if (/^#[0-9a-f]{6}$/i.test(t.button_bg || '')) css += '.btn-solid{background:' + t.button_bg + '!important;}';
    if (/^#[0-9a-f]{6}$/i.test(t.button_text || '')) css += '.btn-solid{color:' + t.button_text + '!important;}';
    var el = document.getElementById('lux221-v2-theme') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'lux221-v2-theme' }));
    el.textContent = css;
  }

  // 3. Étiquettes sur les cartes produits
  function decorateCards(root) {
    if (!config || !config.labels) return;
    (root || document).querySelectorAll('.product-card .media-link[href*="id="]').forEach(function (a) {
      var media = a.closest('.product-media');
      if (!media || media.querySelector('.lux2-labels')) return;
      var id = decodeURIComponent((a.getAttribute('href').split('id=')[1] || '').split('&')[0]);
      var labels = config.labels[id];
      if (!labels || !labels.length) return;
      var box = document.createElement('div');
      box.className = 'lux2-labels';
      box.style.cssText = 'position:absolute;left:10px;bottom:10px;display:flex;flex-wrap:wrap;gap:4px;z-index:2;pointer-events:none';
      labels.sort(function (x, y) { return x.order - y.order; }).forEach(function (l) {
        var s = document.createElement('span');
        var outline = l.style === 'outline', gold = l.style === 'gold';
        s.textContent = l.text;
        s.style.cssText = 'font:500 10px/1 var(--font-sans,sans-serif);letter-spacing:.14em;text-transform:uppercase;padding:5px 8px;' +
          (gold ? 'background:var(--gold-grad);color:#201a10;' : outline ? 'background:transparent;border:1px solid ' + l.bg + ';color:' + l.bg + ';' : 'background:' + l.bg + ';color:' + l.fg + ';');
        box.appendChild(s);
      });
      media.appendChild(box);
    });
  }

  // 4. Sections publiées
  function mountSections() {
    if (!config || !config.sections || !config.sections.length) return;
    var home = document.getElementById('view-home');
    var shop = document.getElementById('view-shop');
    if (!document.getElementById('lux221-v2-sections-css')) {
      var st = document.createElement('style'); st.id = 'lux221-v2-sections-css'; st.textContent = BASE_CSS; document.head.appendChild(st);
    }
    var ctx = { products: config.products || {}, categories: config.categories || [] };
    var groups = {};
    config.sections.forEach(function (s) { if (layoutIds['c:' + s.id]) return; (groups[s.placement] = groups[s.placement] || []).push(s); });
    Object.keys(groups).forEach(function (placement) {
      var anchor, where;
      if (placement === 'shop_top') { anchor = shop; where = 'afterbegin'; }
      else if (placement === 'home_top') { anchor = home; where = 'afterbegin'; }
      else if (placement === 'home_bottom') { anchor = home; where = 'beforeend'; }
      else { anchor = home && home.querySelector('.hero'); where = 'afterend'; }
      if (!anchor) return;
      var id = 'lux221-v2-' + placement;
      var old = document.getElementById(id); if (old) old.remove();
      var wrap = document.createElement('div');
      wrap.id = id;
      wrap.innerHTML = groups[placement].sort(function (a, b) { return a.position - b.position; }).map(function (s) { return renderSection(s, ctx); }).join('');
      anchor.insertAdjacentElement(where, wrap);
    });
  }

  // 5. Livraison et SEO
  var DELIVERY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1" y="7" width="14" height="10" rx="1"/><path d="M15 10h4l3 3v4h-7z"/><circle cx="6" cy="19" r="1.6"/><circle cx="18" cy="19" r="1.6"/></svg>';
  var PICKUP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 9l1.4-5h15.2L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9.5 20v-6h5v6"/></svg>';
  function applyDelivery() {
    try {
      var list = config && config.deliveryModes;
      if (!list || !list.length || typeof DELIVERY_MODES !== 'object') return;
      list.forEach(function (m) { DELIVERY_MODES[m.key] = { label: m.label, price: Number(m.price) || 0 }; });
      var box = document.getElementById('deliveryOptions');
      if (!box) return;
      var sig = JSON.stringify(list);
      if (box.dataset.lux2 === sig) return;
      box.dataset.lux2 = sig;
      var current = (typeof selectedDeliveryMode !== 'undefined') ? selectedDeliveryMode : null;
      box.innerHTML = list.map(function (m) {
        var price = Number(m.price) ? money(m.price).replace(/\u202f/g, ' ') : 'Gratuit';
        return '<label class="delivery-card' + (m.key === current ? ' is-active' : '') + '" data-mode="' + esc(m.key) + '">' +
          '<input type="radio" name="deliveryMode" value="' + esc(m.key) + '" onchange="selectDeliveryMode(this)"' + (m.key === current ? ' checked' : '') + '>' +
          '<span class="delivery-icon">' + (/retrait|boutique|pickup/i.test(m.key + ' ' + m.label) ? PICKUP_ICON : DELIVERY_ICON) + '</span>' +
          '<span class="delivery-info"><span class="delivery-title">' + esc(m.label) + '</span>' + (m.description ? '<span class="delivery-desc">' + esc(m.description) + '</span>' : '') + '</span>' +
          '<span class="delivery-price">' + esc(price) + '</span></label>';
      }).join('');
      if (current && !list.some(function (m) { return m.key === current; })) { try { selectedDeliveryMode = null; } catch (e) {} }
    } catch (e) {}
  }
  function applySeo(seo) {
    if (!seo) return;
    if (seo.meta_description) { var m = document.querySelector('meta[name="description"]'); if (m) m.setAttribute('content', seo.meta_description); }
    if (seo.site_title && (!location.hash || location.hash === '#/' || location.hash === '#')) document.title = seo.site_title;
  }

  // 6. Codes promo vérifiés par le serveur (repli sur le comportement actuel si l'API est indisponible)
  var originalApplyPromo = window.applyPromo;
  if (typeof originalApplyPromo === 'function') {
    window.applyPromo = function () {
      var input = document.getElementById('promoCode');
      var code = input ? input.value.trim().toUpperCase() : '';
      if (!code) return originalApplyPromo.apply(this, arguments);
      var self = this, args = arguments;
      post('promo', { code: code, lines: cartLines() }, 6000).then(function (r) {
        if (!r || !r.ok) return originalApplyPromo.apply(self, args); // base non installée => ancien fonctionnement
        var d = r.data;
        if (d.reason === 'INVALID' && code === 'LUXURY10') return originalApplyPromo.apply(self, args); // code historique conservé
        try { promoDiscount = d.ok ? d.discount : 0; } catch (e) {}
        window.__LUX221_PROMO__ = d.ok ? code : null;
        if (typeof showToast === 'function') showToast(d.message);
        if (typeof renderCartPage === 'function') renderCartPage();
      }).catch(function () { originalApplyPromo.apply(self, args); });
    };
  }

  // 6 bis. Bouton « Confirmer la commande » : correction de la cause du blocage.
  // Cause : le site copie chaque photo produit dans un canvas avant l'e-mail. Les photos venant
  // désormais de Supabase Storage (autre domaine), le canvas est « contaminé » : toDataURL lève une
  // erreur dans onload, la promesse ne se résout jamais et la commande reste bloquée sans message.
  function absoluteHttp(src) { try { var u = new URL(src, location.href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; } }
  function safeCompressProductImg(src, maxH) {
    maxH = maxH || 90;
    return new Promise(function (resolve) {
      if (!src) { resolve(''); return; }
      var done = false;
      var fallback = absoluteHttp(src); // l'e-mail affiche alors la photo d'origine
      var finish = function (v) { if (done) return; done = true; clearTimeout(timer); resolve(v); };
      var timer = setTimeout(function () { finish(fallback); }, 4000);
      try {
        var img = new Image();
        var u = new URL(src, location.href);
        if (u.origin !== location.origin && /^https?:$/.test(u.protocol)) img.crossOrigin = 'anonymous';
        img.onload = function () {
          try {
            var h = maxH, w = Math.max(1, Math.round(img.naturalWidth * (maxH / (img.naturalHeight || maxH))));
            var c = document.createElement('canvas'); c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            finish(c.toDataURL('image/jpeg', 0.4));
          } catch (e) { finish(fallback); }
        };
        img.onerror = function () { finish(fallback); };
        img.src = src;
      } catch (e) { finish(fallback); }
    });
  }
  function hardenCheckout() {
    if (typeof window.submitOrder !== 'function' || window.submitOrder.__lux221) return false;
    window.compressProductImg = safeCompressProductImg;
    var originalSubmit = window.submitOrder;
    var inFlight = false;
    var guarded = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (inFlight) return false; // double clic : un seul envoi
      var btn = document.getElementById('submitOrderBtn');
      var label = btn ? btn.textContent : '';
      inFlight = true;
      if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Envoi en cours…'; }
      var run;
      try { run = Promise.resolve(originalSubmit.call(this, e)); } catch (err) { run = Promise.reject(err); }
      var slow = setTimeout(function () {
        if (typeof window.showOrderError === 'function') window.showOrderError('L’envoi prend plus de temps que prévu, merci de patienter sans fermer la page…');
      }, 25000);
      run.catch(function (err) {
        try { console.error('[221 LUXURY] commande non envoyée', err); } catch (x) {}
        if (typeof window.showOrderError === 'function') window.showOrderError('La commande n’a pas pu être envoyée. Merci de réessayer, ou de nous écrire sur WhatsApp.');
      }).then(function () {
        clearTimeout(slow);
        inFlight = false;
        var b = document.getElementById('submitOrderBtn');
        if (b && document.body.contains(b)) { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = label; }
      });
      return false;
    };
    guarded.__lux221 = true;
    window.submitOrder = guarded;
    return true;
  }
  if (!hardenCheckout()) { var hTries = 0; var hIv = setInterval(function () { if (hardenCheckout() || ++hTries > 40) clearInterval(hIv); }, 250); }

  // 7. Commandes : enregistrement en base AVANT l'envoi de l'e-mail
  function wrapEmail() {
    if (!window.emailjs || window.emailjs.__lux221Wrapped || typeof window.emailjs.send !== 'function') return false;
    var originalSend = window.emailjs.send.bind(window.emailjs);
    window.emailjs.send = function (service, template, params) {
      var m = /\((221-\d{6,12})\)/.exec((params && params.email_subject) || '');
      if (!m) return originalSend.apply(null, arguments);
      var orderNumber = m[1];
      var key = 'o' + orderNumber.replace(/[^0-9]/g, '') + rid(4);
      var v = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
      var payload = {
        idempotencyKey: key, orderNumber: orderNumber, cartKey: ls('221luxury_v2_cart_key'),
        customer: { name: v('custName'), phone: v('custPhone'), email: v('custEmail'), address: v('custAddress'), city: v('custCity'), note: v('custNote') },
        deliveryMode: typeof selectedDeliveryMode !== 'undefined' ? selectedDeliveryMode : null,
        lines: cartLines(), promoCode: window.__LUX221_PROMO__ || (document.getElementById('promoCode') || {}).value || null,
        clientTotal: (function () { try { return cartSubtotal() + DELIVERY_MODES[selectedDeliveryMode].price - promoDiscount; } catch (e) { return null; } })()
      };
      var args = arguments;
      // Enregistrement en base ; une seconde tentative avec la MÊME clé d'idempotence en cas de coupure réseau (aucun doublon possible).
      var save = function () { return post('order', payload, 9000).catch(function () { return { ok: false, network: true }; }); };
      return save().then(function (r) { return r && r.ok ? r : (r && r.network ? save() : r); }).then(function (saved) {
        window.__LUX221_LAST_ORDER__ = saved;
        // option obligatoire manquante : la commande n'est pas enregistrée, l'e-mail n'est pas envoyé
        if (saved && saved.ok === false && saved.code === 'OPTION_REQUIRED') return Promise.reject({ status: 400, text: saved.message });
        return originalSend.apply(null, args).then(function (res) {
          if (saved && saved.ok) post('order-email', { idempotencyKey: key, status: 'sent' }, 4000).catch(function () {});
          return res;
        }, function (err) {
          if (saved && saved.ok) post('order-email', { idempotencyKey: key, status: 'failed' }, 4000).catch(function () {});
          throw err;
        });
      });
    };
    window.emailjs.__lux221Wrapped = true;
    return true;
  }
  if (!wrapEmail()) { var tries = 0; var iv = setInterval(function () { if (wrapEmail() || ++tries > 40) clearInterval(iv); }, 250); }

  // 8. Paniers abandonnés (contenu du panier ; coordonnées uniquement avec consentement explicite)
  var cartTimer = null;
  function syncCart() {
    clearTimeout(cartTimer);
    cartTimer = setTimeout(function () {
      var consent = !!(document.getElementById('lux2Consent') || {}).checked;
      var v = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
      post('cart', { cartKey: cartKey(), lines: cartLines(), consent: consent, contact: consent ? { name: v('custName'), phone: v('custPhone'), email: v('custEmail') } : null }, 5000).catch(function () {});
    }, 1500);
  }
  var originalWriteCart = window.writeCart;
  if (typeof originalWriteCart === 'function') {
    window.writeCart = function () { var r = originalWriteCart.apply(this, arguments); syncCart(); return r; };
  }
  function addConsent() {
    var form = document.querySelector('#checkoutForm form');
    if (!form || document.getElementById('lux2Consent')) return;
    var submit = form.querySelector('#submitOrderBtn');
    var holder = submit && submit.parentElement;
    if (!holder) return;
    var label = document.createElement('label');
    label.style.cssText = 'display:flex;gap:.6rem;align-items:flex-start;font-size:.78rem;color:var(--text-on-light-dim);margin:0 0 1rem;cursor:pointer';
    label.innerHTML = '<input type="checkbox" id="lux2Consent" style="margin-top:.2rem"> <span>J’accepte que 221 LUXURY me recontacte au sujet de mon panier si ma commande n’est pas finalisée.</span>';
    holder.insertAdjacentElement('beforebegin', label);
    label.querySelector('input').addEventListener('change', syncCart);
    ['custName', 'custPhone', 'custEmail'].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener('change', function () { if (document.getElementById('lux2Consent').checked) syncCart(); }); });
  }

  // 9. Documents du site : mise en page de l'accueil, polices d'écriture, détails du site web.
  //    Gérés depuis le gestionnaire (Sections, Couleurs et personnalisation › Polices, Détails du site web).
  //    Règle : un champ vide conserve le texte d'origine du site (et sa traduction anglaise).
  var PREVIEW = /[?&]apercu=1(&|$)/.test(location.search);
  function setText(el, value) {
    if (!el || value == null || value === '') return;
    if (el.dataset.luxText === value) return; // déjà appliqué (le texte affiché peut être sa traduction anglaise)
    el.textContent = value; // nouveaux nœuds : la traduction automatique ne réécrit pas ce texte
    el.dataset.luxText = value;
  }
  function setLink(a, text, href) {
    if (!a) return;
    if (text) setText(a, text);
    var h = safeUrl(href);
    if (h && a.getAttribute('href') !== h) a.setAttribute('href', h);
  }
  var BLOCK_TEXT = { promo: '.promo-band p', maison: '.split-copy p.lede' };
  function applyBlockContent(id, el, c) {
    if (!c) return;
    setText(el.querySelector('.eyebrow'), c.eyebrow);
    if (id !== 'hero') setText(el.querySelector('h2, .display-2'), c.heading);
    if (id !== 'hero') setText(el.querySelector(BLOCK_TEXT[id] || 'p.lede'), c.text);
    if (id === 'hero') {
      var hb = el.querySelectorAll('.hero-cta .btn');
      setLink(hb[0], c.button_text, c.button_link); setLink(hb[1], c.button2_text, c.button2_link);
    } else if (c.button_text || c.button_link) {
      setLink(el.querySelector('.text-center a.btn, .promo-band a.btn'), c.button_text, c.button_link);
    }
    if (id === 'maison') { var stats = el.querySelector('.split-stats'); if (stats) stats.classList.toggle('lux-off', c.show_stats === false); }
    if (id === 'strip' && c.items && c.items.length) {
      var track = el.querySelector('.strip-track');
      var sig = JSON.stringify(c.items);
      if (track && track.dataset.luxSig !== sig) {
        track.innerHTML = c.items.concat(c.items).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
        track.dataset.luxSig = sig;
      }
    }
    if (id === 'pourquoi') return renderArtists(el, c);
    if (id === 'livraison') return renderAssure(el, c);
    if (id === 'vitrine') return renderSelection(el);
    if (id === 'communaute') return renderCommunity(el);
    return true;
  }
  function renderArtists(el, c) {
    var list = (c.artists || []).filter(function (a) { return a.active && a.validated && a.photo; });
    var box = el.querySelector('#luxWhyList');
    if (!box) return false;
    var sig = JSON.stringify(list);
    if (box.dataset.luxSig !== sig) {
      box.innerHTML = list.map(function (a, i) {
        var link = a.link_text && safeUrl(a.link_url) ? '<a class="btn btn-solid" href="' + esc(safeUrl(a.link_url)) + '">' + esc(a.link_text) + '</a>' : '';
        return '<article class="lux-artist ' + (a.layout === 'image-right' ? 'image-right' : 'image-left') + '" data-artist="' + esc(a.id) + '">' +
          '<figure class="lux-artist-visual"><div class="lux-artist-photo"><img src="' + esc(safeUrl(a.photo)) + '" alt="' + esc(a.name) + '" loading="lazy" decoding="async"></div>' +
          (safeUrl(a.photo_small) ? '<div class="lux-artist-small"><img src="' + esc(safeUrl(a.photo_small)) + '" alt="" loading="lazy" decoding="async"></div>' : '') + '</figure>' +
          '<div class="lux-artist-copy"><span class="lux-artist-index">' + String(i + 1).padStart(2, '0') + ' / ' + String(list.length).padStart(2, '0') + '</span>' +
          '<h3 class="lux-artist-name">' + esc(a.name) + '</h3>' + (a.role ? '<span class="lux-artist-role">' + esc(a.role) + '</span>' : '') +
          (a.description ? '<p class="lux-artist-desc">' + esc(a.description).replace(/\n/g, '<br>') + '</p>' : '') +
          (a.style ? '<div class="lux-artist-style"><span>Son univers</span><p>' + esc(a.style) + '</p></div>' : '') + link + '</div></article>';
      }).join('');
      box.dataset.luxSig = sig;
    }
    return list.length > 0;
  }
  function priceText(n) {
    n = Number(n) || 0;
    if (!n) return 'Gratuit';
    try { if (typeof window.__221LuxuryMoney === 'function') return window.__221LuxuryMoney(n); } catch (e) {}
    return money(n);
  }
  var ig = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".6"/></svg>';
  function iconSvg(key) { var p = config && config.site && config.site.icons && config.site.icons[key]; return p ? '<svg viewBox="0 0 24 24">' + p + '</svg>' : ''; }
  function renderAssure(el, c) {
    var head = el.querySelector('.lux-assure-head');
    if (head) {
      head.hidden = !(c.eyebrow || c.heading);
      setText(head.querySelector('.eyebrow'), c.eyebrow); setText(head.querySelector('h2'), c.heading);
    }
    var list = el.querySelector('#luxAssureList');
    if (list && Array.isArray(c.items)) {
      var sig = JSON.stringify(c.items);
      if (list.dataset.luxSig !== sig) {
        list.innerHTML = c.items.map(function (x) { return '<li class="lux-assure-item"><span class="lux-assure-icon" aria-hidden="true">' + iconSvg(x.icon) + '</span>' + (x.title ? '<strong>' + esc(x.title) + '</strong>' : '') + (x.text ? '<span class="lux-assure-text">' + esc(x.text) + '</span>' : '') + '</li>'; }).join('');
        list.style.setProperty('--lux-assure-cols', String(Math.min(4, Math.max(1, c.items.length))));
        list.dataset.luxSig = sig;
      }
      return c.items.length > 0;
    }
    return true;
  }
  function stars(r) {
    var out = '';
    for (var i = 1; i <= 5; i++) {
      var fill = r >= i ? 1 : r >= i - .5 ? .5 : 0;
      out += '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ls' + i + '-' + fill + '"><stop offset="' + (fill * 100) + '%" stop-color="currentColor"/><stop offset="' + (fill * 100) + '%" stop-color="transparent"/></linearGradient></defs><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="url(#ls' + i + '-' + fill + ')" stroke="currentColor" stroke-width="1.2"/></svg>';
    }
    return out;
  }
  function fdateShort(d) { try { return new Date(d + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return d; } }
  // ------------------------------------------------------------------ carrousel (Sélection, Communauté)
  // Défilement natif (fluide, tactile, accrochage par diapositive) + flèches, glisser à la souris, clavier, indicateurs.
  // Le nombre d'éléments visibles vient de --lc-n (ordinateur / tablette / téléphone).
  function carousel(root, o) {
    o = o || {};
    var vp = root.querySelector(o.viewport || '.lc-viewport'), track = root.querySelector(o.track || '.lc-track');
    if (!vp || !track) return null;
    if (root.__lc) { root.__lc.update(); return root.__lc; }
    var prev = root.querySelector(o.prev || '.lc-prev'), next = root.querySelector(o.next || '.lc-next'), dotsBox = o.dots || root.querySelector('.lc-dots');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var slides = function () { return Array.prototype.filter.call(track.children, function (c) { return c.nodeType === 1; }); };
    var step = function () { var a = slides(); if (a.length < 2) return a[0] ? a[0].getBoundingClientRect().width : 1; return a[1].offsetLeft - a[0].offsetLeft; };
    var gap = function () { var a = slides(); return a.length < 2 ? 0 : a[1].offsetLeft - a[0].offsetLeft - a[0].getBoundingClientRect().width; };
    var visible = function () { return Math.max(1, Math.floor((vp.clientWidth + gap()) / step() + .02)); };
    var pages = function () { return Math.max(1, slides().length - visible() + 1); };
    var current = function () { if (vp.scrollLeft >= vp.scrollWidth - vp.clientWidth - 2 && vp.scrollLeft > 0) return pages() - 1; return Math.min(pages() - 1, Math.max(0, Math.round(vp.scrollLeft / step()))); };
    var go = function (i, smooth) {
      var n = pages(); i = i < 0 ? n - 1 : i >= n ? 0 : i; // boucle aux extrémités
      vp.scrollTo({ left: i * step(), behavior: smooth === false || reduce ? 'auto' : 'smooth' });
    };
    var paint = function () {
      var n = pages(), c = current(), fits = vp.scrollWidth <= vp.clientWidth + 2;
      root.classList.toggle('lc-fits', fits);
      if (dotsBox) {
        if (dotsBox.children.length !== (fits ? 0 : n)) {
          dotsBox.innerHTML = fits ? '' : Array.apply(null, Array(n)).map(function (_, k) { return '<button type="button" role="tab" aria-label="' + (k + 1) + ' / ' + n + '"></button>'; }).join('');
          Array.prototype.forEach.call(dotsBox.children, function (b, k) { b.onclick = function () { go(k); pause(); }; });
        }
        Array.prototype.forEach.call(dotsBox.children, function (b, k) { b.classList.toggle('on', k === c); b.setAttribute('aria-selected', k === c ? 'true' : 'false'); });
      }
    };
    var raf = 0;
    vp.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
    if (prev) prev.addEventListener('click', function () { go(current() - 1); pause(); });
    if (next) next.addEventListener('click', function () { go(current() + 1); pause(); });
    vp.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(current() + (e.key === 'ArrowLeft' ? -1 : 1)); pause(); } });
    // glisser à la souris (le tactile utilise le défilement natif)
    var drag = null, moved = false;
    vp.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { x: e.clientX, left: vp.scrollLeft }; moved = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!moved && Math.abs(dx) > 6) { moved = true; root.classList.add('lc-dragging'); try { vp.setPointerCapture(e.pointerId); } catch (er) {} }
      if (moved) { vp.scrollLeft = drag.left - dx; e.preventDefault(); }
    });
    var end = function () {
      if (!drag) return;
      var was = moved, from = drag.left; drag = null; root.classList.remove('lc-dragging');
      if (was) { var st = step(), d = vp.scrollLeft - from; var i = Math.round(from / st) + (Math.abs(d) > st * .18 ? (d > 0 ? 1 : -1) * Math.max(1, Math.round(Math.abs(d) / st)) : 0); go(Math.max(0, Math.min(pages() - 1, i))); pause(); }
    };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    vp.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    vp.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // lecture automatique facultative (galerie), suspendue au survol, au toucher et après une action
    var timer = null, hold = 0;
    var tick = function () { if (document.hidden || hold > Date.now() || root.matches(':hover') || root.contains(document.activeElement) || root.classList.contains('lc-fits')) return; var r = root.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; go(current() + 1); };
    var pause = function () { hold = Date.now() + 9000; };
    if (o.autoplay && !reduce) timer = setInterval(tick, o.autoplay);
    vp.addEventListener('touchstart', pause, { passive: true });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { go(current(), false); paint(); }, 120); });
    root.__lc = { update: function () { paint(); if (current() > pages() - 1) go(pages() - 1, false); }, go: go };
    paint();
    return root.__lc;
  }
  function renderSelection(el) {
    var sel = (config && config.site && config.site.selection) || {};
    var items = sel.items || [];
    var box = el.querySelector('#luxSelList'), car = el.querySelector('#luxSelCar');
    if (!box || !car) return false;
    // titre, petit texte et nombre d'éléments visibles : réglés dans Produits › Sections › Sélection
    setText(el.querySelector('.eyebrow'), sel.eyebrow); setText(el.querySelector('h2'), sel.heading);
    var eb = el.querySelector('.eyebrow'); if (eb) eb.hidden = sel.eyebrow === ''; var h2 = el.querySelector('h2'); if (h2) h2.hidden = sel.heading === '';
    var lp = el.querySelector('p.lede'); if (lp) { setText(lp, sel.text); lp.hidden = !sel.text; }
    var pv = sel.per_view || {};
    car.style.setProperty('--lc-d', String(pv.desktop || 3)); car.style.setProperty('--lc-t', String(pv.tablet || 2)); car.style.setProperty('--lc-m', String(pv.mobile || 1));
    var sig = JSON.stringify(items) + '|' + priceText(1000) + '|' + document.documentElement.lang;
    if (box.dataset.luxSig !== sig) {
      box.innerHTML = items.map(function (x, k) {
        var p = x.product;
        var prod = p ? '<a class="lux-sel-product" href="#/product?id=' + encodeURIComponent(p.slug) + '" aria-label="Voir le produit ' + esc(p.name) + '" draggable="false">' + (safeUrl(p.image) ? '<img src="' + esc(safeUrl(p.image)) + '" alt="" loading="lazy" decoding="async" draggable="false">' : '<span class="ph"></span>') + '<span style="min-width:0"><b>' + esc(p.name) + '</b>' + (p.info ? '<span>' + esc(p.info) + '</span>' : '') + '</span><em>' + esc(priceText(p.price)) + (p.old_price && p.old_price > p.price ? '<s>' + esc(priceText(p.old_price)) + '</s>' : '') + '</em></a>' : '';
        return '<article class="lux-sel-card lc-slide" data-item="' + esc(x.id) + '" aria-label="' + (k + 1) + ' / ' + items.length + '"><figure class="lux-sel-photo"><img src="' + esc(safeUrl(x.photo)) + '" alt="' + esc(x.name || '') + '" loading="' + (k < 4 ? 'eager' : 'lazy') + '" decoding="async" draggable="false"></figure><div class="lux-sel-body">' +
          ((x.name || x.date) ? '<div class="lux-sel-meta"><span class="lux-sel-name">' + esc(x.name || '') + '</span>' + (x.date ? '<span class="lux-sel-date">' + esc(fdateShort(x.date)) + '</span>' : '') + '</div>' : '') +
          (x.rating ? '<div class="lux-stars" aria-label="' + x.rating + ' sur 5">' + stars(x.rating) + '<small>' + String(x.rating).replace('.', ',') + '/5' + (x.reviews ? ' · ' + x.reviews + ' avis' : '') + '</small></div>' : '') +
          (x.comment ? '<p class="lux-sel-comment">' + esc(x.comment).replace(/\n/g, '<br>') + '</p>' : '') + prod + '</div></article>';
      }).join('');
      box.dataset.luxSig = sig;
      if (car.__lc) car.__lc.go(0, false);
    }
    if (items.length) setTimeout(function () { carousel(car); }, 0);
    return items.length > 0;
  }
  // Galerie existante « Suivez-nous @221__luxury » : mêmes photos et même présentation, alimentées par
  // Produits › Sections › Communauté. Sans réponse de l'API, la galerie d'origine reste telle quelle.
  function renderCommunity(el) {
    var com = config && config.site && config.site.community;
    var root = el.querySelector('.community-carousel');
    if (!com || !root) return true;
    var items = com.items || [];
    var track = root.querySelector('.carousel-track');
    if (!root.__luxOwn) {
      // reprise du carrousel d'origine : on remplace la piste et les flèches pour détacher l'ancien défilement automatique
      var nt = document.createElement('div'); nt.className = 'carousel-track lc-track'; nt.id = 'communityTrack';
      track.replaceWith(nt); track = nt;
      root.querySelectorAll('.carousel-btn').forEach(function (b) {
        var c = b.cloneNode(true);
        if (!c.querySelector('svg')) c.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="' + (c.classList.contains('carousel-prev') ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>';
        b.replaceWith(c);
      });
      root.querySelector('.carousel-viewport').classList.add('lc-viewport');
      root.classList.add('lux-car', 'lux-com-car');
      var dots = document.createElement('div'); dots.className = 'lc-dots'; root.after(dots);
      root.__luxOwn = true;
    }
    var sig = JSON.stringify(items);
    if (track.dataset.luxSig !== sig) {
      var ok = function (u) { return /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?(\?[^\s<>"']*)?$/.test(u || '') ? u : ''; };
      track.innerHTML = items.map(function (x) {
        var url = ok(x.instagram);
        var inner = '<img src="' + esc(safeUrl(x.photo)) + '" alt="' + esc((x.name ? x.name + ' — ' : '') + '221 LUXURY communauté') + '" loading="lazy" decoding="async" draggable="false"><span class="handle">' + esc(x.name || '@221__luxury') + '</span>' + (x.description ? '<span class="lux-com-desc">' + esc(x.description) + '</span>' : '');
        return url ? '<a class="community-tile lc-slide" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" draggable="false">' + inner + '</a>' : '<div class="community-tile lc-slide">' + inner + '</div>';
      }).join('');
      track.dataset.luxSig = sig;
      if (root.__lc) root.__lc.go(0, false);
    }
    var dotsEl = root.nextElementSibling && root.nextElementSibling.classList.contains('lc-dots') ? root.nextElementSibling : null;
    if (items.length) setTimeout(function () { carousel(root, { prev: '.carousel-prev', next: '.carousel-next', dots: dotsEl, autoplay: 4200 }); }, 0);
    return items.length > 0;
  }
  // Apparence propre à chaque section (polices, tailles, épaisseur, espacements, alignement, couleurs).
  var TITLE_SEL = ':is(h2,.display-2,.lux-artist-name,.promo-band h2,.lux2 h2)';
  var TEXT_SEL = ':is(p,.lede,.lux-sel-comment,.lux-assure-text,.lux-artist-desc,.split-stats span)';
  function blockCss(b) {
    var st = b.style || {}, sel = '[data-lux-block="' + String(b.id).replace(/["\\]/g, '') + '"]', css = '';
    var stacks = (config.site && config.site.fonts && config.site.fonts.stacks) || {};
    var safe = function (v) { return String(v).replace(/[;{}<>]/g, ''); };
    var t = [], x = [];
    if (st.title_font && stacks[st.title_font]) t.push('font-family:' + safe(stacks[st.title_font]) + '!important');
    if (st.title_weight) t.push('font-weight:' + Number(st.title_weight) + '!important');
    if (st.title_color) t.push('color:' + safe(st.title_color) + '!important');
    if (st.letter != null) t.push('letter-spacing:' + Number(st.letter) + 'em!important');
    if (st.title_scale) css += sel + ' :is(h2,.display-2){font-size:calc(clamp(2.2rem,4.6vw,3.8rem)*' + Number(st.title_scale) + ')!important}' + sel + ' .lux-artist-name{font-size:calc(clamp(2.6rem,6vw,5rem)*' + Number(st.title_scale) + ')!important}' + sel + ' .lux-assure-item strong{font-size:calc(.8rem*' + Number(st.title_scale) + ')!important}';
    if (st.text_font && stacks[st.text_font]) x.push('font-family:' + safe(stacks[st.text_font]) + '!important');
    if (st.text_weight) x.push('font-weight:' + Number(st.text_weight) + '!important');
    if (st.text_color) x.push('color:' + safe(st.text_color) + '!important');
    if (st.text_scale) x.push('font-size:calc(.95rem*' + Number(st.text_scale) + ')!important');
    if (t.length) css += sel + ' ' + TITLE_SEL + ',' + sel + ' .lux-assure-item strong{' + t.join(';') + '}';
    if (x.length) css += sel + ' ' + TEXT_SEL + '{' + x.join(';') + '}';
    if (st.eyebrow_color) css += sel + ' .eyebrow{color:' + safe(st.eyebrow_color) + '!important}';
    if (st.background) css += sel + ',' + sel + ' .lux-delivery-items li{background:' + safe(st.background) + '!important}';
    if (st.spacing) css += sel + '{padding-top:calc(clamp(3.6rem,7vw,6.5rem)*' + Number(st.spacing) + ')!important;padding-bottom:calc(clamp(3.6rem,7vw,6.5rem)*' + Number(st.spacing) + ')!important}';
    if (st.align === 'left') css += sel + ' .section-head{text-align:left!important}' + sel + ' .section-head .lede{margin-inline:0!important;text-align:left!important}' + sel + ' .section-head .gold-stroke{margin-inline:0!important}';
    if (st.align === 'center') css += sel + ' :is(.section-head,.split-copy,.promo-band,.lux-delivery-head){text-align:center!important}' + sel + ' :is(.split-copy,.promo-band) p{margin-inline:auto!important}';
    return css;
  }
  function applyBlockStyles(layout) {
    var css = (layout && layout.blocks || []).map(blockCss).join('');
    var el = document.getElementById('lux221-block-styles') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'lux221-block-styles' }));
    if (el.textContent !== css) el.textContent = css;
    var f = config.site && config.site.fonts && config.site.fonts.css;
    var link = document.getElementById('lux221-block-fonts');
    if (f && /^https:\/\/fonts\.googleapis\.com\/css2\?/.test(f)) {
      if (!link) { link = document.createElement('link'); link.id = 'lux221-block-fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      if (link.getAttribute('href') !== f) link.setAttribute('href', f);
    }
  }
  function toneOf(el) {
    var t = el.matches('.lux-custom-block') ? el.firstElementChild : el;
    return t && (t.matches('.tone-dark, .hero, .lux2-dark')) ? 'dark' : t && t.matches('.tone-light') ? 'grey' : 'light';
  }
  function markSeams(home) {
    var prev = null;
    Array.prototype.forEach.call(home.children, function (el) {
      if (el.classList.contains('lux-off') || el.hidden || el.matches('script, style')) return;
      if (!el.firstElementChild && !el.matches('section, .strip')) return;
      var tone = toneOf(el);
      el.classList.toggle('lux-seam', !!prev && prev === tone && !el.matches('.strip'));
      prev = tone;
    });
  }
  var layoutIds = {};
  function applyLayout(layout) {
    var home = document.getElementById('view-home');
    if (!home || !layout || !Array.isArray(layout.blocks)) return;
    var custom = {};
    (config.sections || []).forEach(function (s) { custom['c:' + s.id] = s; });
    var ctx = { products: config.products || {}, categories: config.categories || [] };
    var ordered = [];
    layoutIds = {};
    layout.blocks.forEach(function (b) {
      var el;
      if (b.id.indexOf('c:') === 0) {
        var sec = custom[b.id];
        if (!sec || sec.placement === 'shop_top') return;
        layoutIds[b.id] = true;
        el = home.querySelector('[data-lux-block="' + b.id + '"]');
        var html = renderSection(sec, ctx);
        if (!el) { el = document.createElement('div'); el.className = 'lux-custom-block'; el.setAttribute('data-lux-block', b.id); }
        if (el.dataset.luxSig !== html) { el.innerHTML = html; el.dataset.luxSig = html; }
        el.classList.toggle('lux-off', ISOLATE ? ISOLATE !== b.id : b.visible === false);
      } else {
        el = home.querySelector('[data-lux-block="' + b.id + '"]');
        if (!el) return;
        var shown = applyBlockContent(b.id, el, b.content);
        if (b.id === 'pourquoi' || b.id === 'vitrine') el.hidden = false;
        el.classList.toggle('lux-off', ISOLATE ? (ISOLATE !== b.id || shown === false) : (b.visible === false || shown === false));
        if (ISOLATE === b.id && shown === false) emptyNotice(el, b.id);
      }
      if (ISOLATE && ISOLATE !== b.id) el.classList.add('lux-off');
      ordered.push(el);
    });
    var current = Array.prototype.filter.call(home.children, function (c) { return c.hasAttribute('data-lux-block'); });
    var same = ordered.length === current.length && ordered.every(function (el, i) { return current[i] === el; });
    if (!same) {
      ordered.forEach(function (el) { home.appendChild(el); });
      home.querySelectorAll('video').forEach(function (v) { try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} });
    }
    markSeams(home);
    applyBlockStyles(layout);
  }
  // Aperçu isolé d'une section (gestionnaire) : /?apercu=1&seul=<section>
  var ISOLATE = PREVIEW ? ((location.search.match(/[?&]seul=([a-z0-9:-]{2,60})/) || [])[1] || '') : '';
  if (ISOLATE) document.documentElement.classList.add('lux-isolate');
  function emptyNotice(el, id) {
    var home = document.getElementById('view-home'); if (!home || document.getElementById('luxEmptyNotice')) return;
    var n = document.createElement('p'); n.id = 'luxEmptyNotice';
    n.style.cssText = 'margin:0;padding:80px 24px;text-align:center;font:400 15px/1.6 Arial,sans-serif;color:#5e5e5b;background:#fff';
    n.textContent = 'Cette section n’a pas encore de contenu actif : elle reste invisible sur le site public.';
    home.insertBefore(n, home.firstChild);
  }
  // Le gestionnaire (même domaine) envoie le brouillon en cours : rendu réel immédiat, rien n'est enregistré.
  if (PREVIEW) window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'lux221:preview' || !config || !config.site) return;
    var d = e.data;
    if (d.block && d.block.id) {
      var blocks = config.site.layout.blocks;
      var i = blocks.findIndex(function (b) { return b.id === d.block.id; });
      if (i >= 0) blocks[i] = d.block; else blocks.push(d.block);
    }
    if (d.fonts) config.site.fonts = d.fonts;
    if (d.icons) config.site.icons = Object.assign({}, config.site.icons, d.icons);
    if (d.selection) config.site.selection = d.selection;
    if (d.community) config.site.community = d.community;
    if ('counter' in d) mountCounter(d.counter, true);
    var n = document.getElementById('luxEmptyNotice'); if (n) n.remove();
    applySite();
  });
  function applyTypography(t) {
    var style = document.getElementById('lux221-fonts-vars') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'lux221-fonts-vars' }));
    if (!t || !t.vars) { style.textContent = ''; return; }
    var css = ':root{' + Object.keys(t.vars).filter(function (k) { return /^--lux-font-[a-z-]+$/.test(k); }).map(function (k) { return k + ':' + String(t.vars[k]).replace(/[;{}<>]/g, ''); }).join(';') + '}';
    if (t.vars['--lux-font-global']) css += ':root{--font-display:var(--lux-font-global);--font-sans:var(--lux-font-global);}';
    style.textContent = css;
    var link = document.getElementById('lux221-fonts-css');
    if (t.css && /^https:\/\/fonts\.googleapis\.com\/css2\?/.test(t.css)) {
      if (!link) { link = document.createElement('link'); link.id = 'lux221-fonts-css'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      if (link.getAttribute('href') !== t.css) link.setAttribute('href', t.css); // en cas d'échec : polices de secours déclarées dans chaque pile
    } else if (link) link.remove();
  }
  var ORIGINAL_TITLE = document.title;
  function applyIdentity(id) {
    if (!id) return;
    var name = id.site_name;
    var title = id.tab_title || (name ? ORIGINAL_TITLE.replace(/221 LUXURY/g, name) : '');
    if (title && document.title !== title) document.title = title;
    if (name) {
      var og = document.querySelector('meta[property="og:site_name"]'); if (og) og.setAttribute('content', name);
      document.querySelectorAll('.brand[aria-label]').forEach(function (a) { var v = name + ' — Accueil'; if (a.getAttribute('aria-label') !== v) a.setAttribute('aria-label', v); });
    }
    document.querySelectorAll('.brand-logo-img').forEach(function (img) {
      var want = safeUrl(img.closest('.footer-brand') ? (id.logo_footer_url || id.logo_url) : id.logo_url);
      if (want && img.getAttribute('src') !== want) img.setAttribute('src', want);
      if (name && img.alt !== name) img.alt = name;
    });
    var fav = safeUrl(id.favicon_url);
    if (fav) document.querySelectorAll('link[rel~="icon"]').forEach(function (l) { if (l.getAttribute('href') !== fav) l.setAttribute('href', fav); });
    var hero = document.querySelector('[data-lux-block="hero"]');
    if (hero) {
      var h1 = hero.querySelector('.display-1');
      if (h1 && (id.slogan || id.slogan_accent)) {
        var sig = (id.slogan || '') + '|' + (id.slogan_accent || '');
        if (h1.dataset.luxSig !== sig) {
          var main = id.slogan || (h1.firstChild && h1.firstChild.nodeType === 3 ? h1.firstChild.nodeValue : '');
          h1.innerHTML = esc(main) + (id.slogan_accent ? '<br><span class="italic-serif">' + esc(id.slogan_accent) + '</span>' : '');
          h1.dataset.luxSig = sig;
        }
      }
      setText(hero.querySelector('p.lede'), id.presentation);
    }
    setText(document.querySelector('.footer-brand p'), id.footer_description);
    var copy = document.querySelector('.footer-bottom > span');
    if (copy && id.copyright_name && copy.firstChild && copy.firstChild.nodeType === 3) {
      var text = '© ' + new Date().getFullYear() + ' ' + id.copyright_name + '. Tous droits réservés. Développé par ';
      if (copy.dataset.luxText !== text) { copy.replaceChild(document.createTextNode(text), copy.firstChild); copy.dataset.luxText = text; }
    }
    var track = document.querySelector('.announce-track');
    if (track && id.announcements && id.announcements.length) {
      var asig = JSON.stringify(id.announcements);
      if (track.dataset.luxSig !== asig) {
        track.innerHTML = id.announcements.concat(id.announcements).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
        track.dataset.luxSig = asig;
      }
    }
  }
  function previewBar(allowed) {
    if (!PREVIEW || ISOLATE || document.getElementById('luxPreviewBar')) return;
    var bar = document.createElement('div');
    bar.id = 'luxPreviewBar'; bar.className = 'lux-preview-bar';
    var exit = location.pathname + location.hash;
    bar.innerHTML = allowed
      ? '<b>Aperçu</b><span>Modifications non publiées : seul vous les voyez.</span><a href="' + esc(exit) + '" style="text-decoration:underline">Quitter l’aperçu</a>'
      : '<b>Aperçu indisponible</b><span>Ouvrez l’aperçu depuis le gestionnaire, dans ce navigateur.</span>';
    document.body.appendChild(bar);
  }
  // Pièces populaires : produits portant une étiquette « Populaire » ou « Best-seller » (au moins 4), sinon tout le catalogue.
  if (typeof window.renderProductGrid === 'function' && !window.renderProductGrid.__lux221) {
    var originalGrid = window.renderProductGrid;
    window.renderProductGrid = function (containerId, products) {
      if (containerId === 'homeGrid' && Array.isArray(products)) {
        var pop = products.filter(function (p) { return /popul|best/i.test(String(p && p.badge || '')); });
        if (pop.length >= 4) products = pop;
      }
      return originalGrid.apply(this, [containerId, products].concat(Array.prototype.slice.call(arguments, 2)));
    };
    window.renderProductGrid.__lux221 = true;
  }
  function applySite() {
    if (!config || !config.site) return;
    try { applyLayout(config.site.layout); } catch (e) { try { console.warn('[221 LUXURY] mise en page', e); } catch (x) {} }
    try { applyIdentity(config.site.identity); } catch (e) {}
  }

  // ------------------------------------------------------------------ compteur de visites (Paramètres › Compteur de visites)
  // Mode réel : chiffre mesuré (visites enregistrées), actualisé chaque minute. Mode indicatif : valeur qui varie entre
  // les bornes choisies, toujours accompagnée de la mention « Indicatif » (jamais présentée comme une mesure).
  var counterTimer = null, counterPoll = null;
  function counterVisibility(el) { el.hidden = /^#\/(cart|checkout)/.test(location.hash) && innerWidth < 760; }
  function mountCounter(c, force) {
    var el = document.getElementById('lux221Counter');
    clearInterval(counterTimer); clearInterval(counterPoll);
    if (!c) { if (el) el.remove(); return; }
    if (!force) { try { if (sessionStorage.getItem('221luxury_counter_closed') === '1') return; } catch (e) {} }
    if (!el) { el = document.createElement('aside'); el.id = 'lux221Counter'; document.body.appendChild(el); window.addEventListener('hashchange', function () { var x = document.getElementById('lux221Counter'); if (x) counterVisibility(x); }); }
    var ind = c.mode === 'indicative';
    el.className = 'lux-counter ' + (ind ? 'is-indicative' : 'is-real');
    el.setAttribute('aria-label', ind ? 'Compteur indicatif (valeur non mesurée)' : 'Compteur de visites');
    el.title = ind ? 'Valeur indicative, non mesurée' : 'Chiffre calculé à partir des visites enregistrées sur la boutique';
    el.innerHTML = '<span class="lc-dot" aria-hidden="true"></span>' + (c.label ? '<span class="lc-label">' + esc(c.label) + '</span>' : '') +
      '<strong class="lc-num">–</strong><span class="lc-text">' + esc(c.text || '') + '</span>' + (ind ? '<em class="lc-ind">Indicatif</em>' : '') +
      '<button type="button" class="lc-close" aria-label="Masquer le compteur">×</button>';
    var num = el.querySelector('.lc-num');
    var set = function (v) { var t = Math.max(0, Math.round(Number(v) || 0)).toLocaleString('fr-FR'); if (num.textContent === t) return; num.classList.remove('lc-tick'); void num.offsetWidth; num.textContent = t; num.classList.add('lc-tick'); };
    if (ind) {
      var lo = Math.min(c.min, c.max), hi = Math.max(c.min, c.max), f = Math.max(3, Number(c.frequency) || 20) * 1000;
      // même valeur pour tous les visiteurs à un instant donné, toujours dans [min ; max]
      var calc = function () { var b = Math.floor(Date.now() / f) | 0; var h = Math.imul(b ^ (b >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = (h ^ (h >>> 16)) >>> 0; return lo + (h % (hi - lo + 1)); };
      set(calc()); counterTimer = setInterval(function () { set(calc()); }, Math.min(f, 3000));
    } else {
      set(c.value);
      if (!force) counterPoll = setInterval(function () {
        if (document.hidden) return;
        fetch(API + 'counter', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) { if (r && r.ok && r.data && r.data.mode === 'real') set(r.data.value); }).catch(function () {});
      }, 60000);
    }
    el.querySelector('.lc-close').onclick = function () { try { sessionStorage.setItem('221luxury_counter_closed', '1'); } catch (e) {} clearInterval(counterTimer); clearInterval(counterPoll); el.remove(); };
    counterVisibility(el);
  }
  window.__lux221CounterValue = function () { var n = document.querySelector('#lux221Counter .lc-num'); return n ? n.textContent : null; };

  // ------------------------------------------------------------------ démarrage
  function boot() {
    addConsent();
    fetch(API + 'config' + (PREVIEW ? '?preview=1' : ''), { credentials: 'same-origin', cache: PREVIEW ? 'no-store' : 'default' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.ok) return;
      config = r.data;
      applyTheme(config.theme);
      applyTypography(config.site && config.site.typography);
      applyDelivery();
      applySeo(config.seo);
      applySite();
      mountSections();
      decorateCards();
      previewBar(config.site && config.site.preview);
      try { mountCounter(config.counter); } catch (e) {}
      document.documentElement.dataset.lux221V2 = config.pending ? 'pending' : 'ready';
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; decorateCards(); addConsent(); applyDelivery(); applySite(); });
      }).observe(document.body, { childList: true, subtree: true });
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
