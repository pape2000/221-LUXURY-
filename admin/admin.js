/* 221 LUXURY — Gestionnaire v2 (interface). Aucune donnée sensible n'est stockée dans le navigateur :
 * la session repose sur un cookie HttpOnly posé par le serveur. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $('#root');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;
  const fdate = d => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const fday = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'à l’instant'; if (s < 3600) return `il y a ${Math.floor(s / 60)} min`; if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`; return fday(d); };

  // ---------------------------------------------------------------- icons
  const P = {
    overview: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 9h8V3h-8z"/>',
    orders: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    products: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
    variants: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><rect x="15" y="15" width="6" height="6" rx="1"/>',
    categories: '<path d="M3 7h7l2 2h9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    promos: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><path d="m9 15 6-6"/><circle cx="9.5" cy="9.5" r=".5"/><circle cx="14.5" cy="14.5" r=".5"/>',
    labels: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    sections: '<rect x="3" y="3" width="18" height="6" rx="1"/><rect x="3" y="11" width="8" height="10" rx="1"/><rect x="13" y="11" width="8" height="10" rx="1"/>',
    theme: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.6 5.6 0 0 0 22 9.8C22 5.5 17.5 2 12 2z"/>',
    settings: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    details: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M17.9 17.9A10.1 10.1 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    box: '<path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"/>', refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15"/>'
  };
  const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

  // ---------------------------------------------------------------- API
  class ApiError extends Error { constructor(status, body) { super(body?.message || `Erreur ${status}`); this.status = status; this.code = body?.code; this.body = body; } }
  async function api(path, { method = 'GET', body } = {}) {
    const r = await fetch('/api/admin/' + path, { method, credentials: 'same-origin', headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && !path.startsWith('auth/')) { state.authed = false; renderLogin('Votre session a expiré. Saisissez à nouveau votre code.'); throw new ApiError(401, data); }
    if (!r.ok || data.ok === false) throw new ApiError(r.status, data);
    return data.data ?? data;
  }
  const BLOCK_CODES = ['MIGRATION_PENDING', 'SUPABASE_NOT_CONFIGURED', 'SUPABASE_AUTH_FAILED', 'STORE_NOT_FOUND'];
  function blockedHtml(err) {
    const msg = {
      MIGRATION_PENDING: ['Installation complémentaire en attente', "Cette section utilise les nouvelles tables du gestionnaire. Elles sont prêtes mais ne seront créées dans Supabase qu'après votre autorisation."],
      SUPABASE_NOT_CONFIGURED: ['Connexion à la base non autorisée', "Le serveur n'a pas encore d'accès à Supabase sur ce déploiement. Rien n'est simulé : les données réelles s'afficheront dès l'autorisation donnée."],
      SUPABASE_AUTH_FAILED: ['Connexion à la base refusée', 'Supabase refuse MANAGER_SUPABASE_EMAIL / MANAGER_SUPABASE_PASSWORD (Vercel, Preview). Vérifiez ces deux valeurs puis redéployez.'],
      STORE_NOT_FOUND: ['Boutique introuvable', 'Le compte serveur ne possède pas la boutique 221-luxury.']
    }[err.code] || ['Données indisponibles', esc(err.message)];
    return `<div class="blocked">${icon('lock')}<div><h3>${msg[0]}</h3><p>${msg[1]}</p></div></div>`;
  }
  function errorBox(err) { return BLOCK_CODES.includes(err.code) ? blockedHtml(err) : `<div class="blocked">${icon('alert')}<div><h3>Erreur</h3><p>${esc(err.message)}</p></div></div>`; }

  // ---------------------------------------------------------------- UI helpers
  function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3500); }
  const fail = e => { if (e.status !== 401) toast(e.message || 'Erreur inattendue.', true); };
  function confirmBox(title, text, { danger = true, ok = 'Confirmer' } = {}) {
    return new Promise(res => {
      const ov = document.createElement('div'); ov.className = 'overlay'; ov.style.zIndex = 95;
      const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'alertdialog');
      m.innerHTML = `<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="actions"><button class="btn" data-a="no">Annuler</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-a="yes">${esc(ok)}</button></div>`;
      const done = v => { ov.remove(); m.remove(); res(v); };
      ov.onclick = () => done(false); m.onclick = e => { const a = e.target.closest('[data-a]'); if (a) done(a.dataset.a === 'yes'); };
      document.body.append(ov, m); m.querySelector('[data-a=yes]').focus();
    });
  }
  function drawer(title, bodyHtml, footHtml) {
    closeDrawer();
    const ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'drawer-ov'; ov.onclick = closeDrawer;
    const d = document.createElement('aside'); d.className = 'drawer'; d.id = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', title);
    d.innerHTML = `<header><h2>${esc(title)}</h2><button class="icon-btn" style="margin-left:auto" data-close aria-label="Fermer">${icon('x')}</button></header><div class="body">${bodyHtml}</div>${footHtml ? `<footer>${footHtml}</footer>` : ''}`;
    d.querySelector('[data-close]').onclick = closeDrawer;
    document.body.append(ov, d);
    return d;
  }
  function closeDrawer() { $('#drawer')?.remove(); $('#drawer-ov')?.remove(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  const loadingHtml = (n = 4) => `<div class="card">${Array.from({ length: n }, () => '<div class="skeleton" style="margin:12px 0"></div>').join('')}</div>`;
  const empty = (title, text, ic = 'box') => `<div class="empty">${icon(ic)}<h3>${esc(title)}</h3><div>${esc(text)}</div></div>`;
  const badge = (cls, text) => `<span class="badge b-${esc(cls)}">${esc(text)}</span>`;
  const sw = (name, checked, label) => `<label class="switch"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}> ${esc(label)}</label>`;
  const field = (label, input, help) => `<div class="field"><label>${esc(label)}</label>${input}${help ? `<div class="help">${esc(help)}</div>` : ''}</div>`;
  const inp = (name, value, attrs = '') => `<input type="text" name="${name}" value="${esc(value ?? '')}" ${attrs}>`;
  const num = (name, value, attrs = '') => `<input type="number" name="${name}" value="${value ?? ''}" ${attrs}>`;
  const sel = (name, value, opts) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  function formData(form) {
    const o = {};
    for (const el of form.querySelectorAll('[name]')) {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
      else o[el.name] = el.value;
    }
    return o;
  }
  async function busy(btn, fn) { const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>'; try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = t; } }

  const STATUS = { pending: 'En attente', confirmed: 'Confirmée', shipped: 'Expédiée', completed: 'Terminée', cancelled: 'Annulée' };
  const PAY = { unpaid: 'Non payé', paid: 'Payé', refunded: 'Remboursé' };
  const MAIL = { queued: 'E-mail en attente', sent: 'E-mail envoyé', failed: 'E-mail échoué', skipped: 'Sans e-mail' };
  const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'completed', 'cancelled'], shipped: ['completed', 'cancelled'], completed: [], cancelled: [] };

  // ---------------------------------------------------------------- state & routing
  const state = { authed: false, charts: [], cache: {} };
  const PAGES = [
    ['overview', 'Vue d’ensemble', 'overview'], ['orders', 'Commandes', 'orders'], ['products', 'Produits', 'products'], ['variants', 'Variantes', 'variants'],
    ['categories', 'Catégories', 'categories'], ['promos', 'Codes promo', 'promos'], ['labels', 'Étiquettes', 'labels'], ['sections', 'Sections', 'sections'],
    ['theme', 'Couleurs et personnalisation', 'theme'], ['settings', 'Paramètres', 'settings'], ['details', 'Détails', 'details']
  ];
  const route = () => { const [p, ...rest] = location.hash.replace(/^#\/?/, '').split('/'); return { page: PAGES.some(x => x[0] === p) ? p : 'overview', sub: rest[0] || null }; };

  function shell() {
    root.innerHTML = `<div class="app">
      <aside class="sidebar" aria-label="Navigation principale">
        <div class="brand">221 LUXURY<small>Gestionnaire</small></div>
        <nav class="nav">${PAGES.map(([k, l, ic], i) => `<a href="#/${k}" data-page="${k}">${icon(ic)}<span>${esc(l)}</span><span class="num">${String(i + 1).padStart(2, '0')}</span></a>`).join('')}</nav>
        <div class="sidebar-foot"><a class="btn btn-ghost" href="/" target="_blank" rel="noopener">${icon('eye')}<span>Voir le site</span></a><button class="btn btn-ghost" id="logout">${icon('logout')}<span>Déconnexion</span></button><div class="meta">Version 2.0.0</div></div>
      </aside>
      <div class="main"><header class="topbar"><button class="icon-btn menu-toggle" id="menu" aria-label="Menu">${icon('menu')}</button><div><h1 id="title"></h1><div class="sub" id="subtitle"></div></div><div class="actions" id="actions"></div></header><main class="content" id="page"></main></div>
    </div>`;
    $('#logout').onclick = async () => { if (!await confirmBox('Se déconnecter ?', 'Votre session sera fermée sur cet appareil.', { danger: false, ok: 'Se déconnecter' })) return; await api('auth/logout', { method: 'POST' }).catch(() => {}); state.authed = false; renderLogin(); };
    $('#menu').onclick = () => document.body.classList.toggle('nav-open');
    $('.nav').onclick = () => document.body.classList.remove('nav-open');
  }

  function header(title, sub, actions = '') { if (!$('#title')) return; $('#title').textContent = title; $('#subtitle').textContent = sub || ''; $('#actions').innerHTML = actions; document.title = `${title} — 221 LUXURY`; }

  async function navigate() {
    if (!state.authed) return;
    closeDrawer();
    state.charts.forEach(c => c.destroy()); state.charts = [];
    const { page, sub } = route();
    $$('.nav a').forEach(a => { a.classList.toggle('active', a.dataset.page === page); a.toggleAttribute('aria-current', a.dataset.page === page); });
    // Conteneur propre à chaque navigation : une page encore en chargement ne peut plus écrire dans la suivante.
    const navId = state.navId = (state.navId || 0) + 1;
    const el = document.createElement('div'); el.innerHTML = loadingHtml(); el.dataset.page = page;
    $('#page').replaceChildren(el);
    try { await VIEWS[page](el, sub); } catch (e) { if (e.status !== 401 && navId === state.navId) el.innerHTML = errorBox(e); }
    el.dataset.ready = '1';
    $('#page').focus?.();
  }
  window.addEventListener('hashchange', navigate);

  // ---------------------------------------------------------------- login
  function renderLogin(message) {
    closeDrawer();
    root.innerHTML = `<main class="login"><form class="login-card" id="loginForm" autocomplete="off" novalidate>
      <div class="brand">221 LUXURY<small>Espace d’administration</small></div>
      <h1>Accès sécurisé</h1><p>Saisissez votre code d’accès pour ouvrir le gestionnaire.</p>
      <label class="sr-only" for="code">Code d’accès</label>
      <input class="code-input" id="code" name="code" type="password" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" required maxlength="64" autofocus>
      <div class="login-error" id="loginErr" role="alert">${esc(message || '')}</div>
      <button class="btn btn-primary btn-block" type="submit">Accéder au gestionnaire</button>
      <div class="login-foot">Connexion chiffrée · Session limitée dans le temps</div></form></main>`;
    $('#loginForm').onsubmit = async e => {
      e.preventDefault();
      const code = $('#code').value.trim();
      if (code.length < 8) { $('#loginErr').textContent = 'Saisissez le code complet.'; return; }
      const btn = e.submitter || $('#loginForm button');
      await busy(btn, async () => {
        try { await api('auth/login', { method: 'POST', body: { code } }); state.authed = true; await startApp(); }
        catch (err) { $('#loginErr').textContent = err.message; $('#code').select(); }
      });
    };
  }

  async function applyManagerTheme() {
    try {
      const t = (await api('theme')).manager;
      if (t) applyTokens(t);
    } catch { /* thème par défaut */ }
  }
  const MANAGER_VAR = { primary: '--primary', secondary: '--secondary', background: '--background', surface: '--surface', nav: '--nav', nav_text: '--nav-text', button_bg: '--button-bg', button_text: '--button-text', card: '--card', active: '--active', text: '--text', text_muted: '--text-muted' };
  function applyTokens(t) { for (const [k, v] of Object.entries(MANAGER_VAR)) { if (t[k]) document.documentElement.style.setProperty(v, t[k]); else document.documentElement.style.removeProperty(v); } }

  async function startApp() { shell(); applyManagerTheme(); await navigate(); }

  // ================================================================ VIEWS
  const VIEWS = {};

  // ---------------------------------------------------------------- A. Vue d'ensemble
  VIEWS.overview = async (el) => {
    const period = state.period || 'day';
    header('Vue d’ensemble', 'Pilotage en temps réel de 221 LUXURY', `<div class="seg" id="period">${[['day', 'Jours'], ['week', 'Semaines'], ['month', 'Mois']].map(([k, l]) => `<button data-p="${k}" class="${k === period ? 'on' : ''}">${l}</button>`).join('')}</div><button class="btn btn-sm" id="refresh">${icon('refresh')}<span>Actualiser</span></button>`);
    $('#period').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { state.period = b.dataset.p; navigate(); } };
    $('#refresh').onclick = () => navigate();
    const d = await api('overview?period=' + period);
    const v = d.visits, s = d.sales;
    const trend = v.trend == null ? 'Pas de mois précédent comparable' : `<span class="${v.trend >= 0 ? 'trend-up' : 'trend-down'}">${v.trend >= 0 ? '▲' : '▼'} ${Math.abs(v.trend)} %</span> vs mois précédent`;
    const hasData = d.series.visits.some(Boolean) || d.series.orders.some(Boolean);
    el.innerHTML = `
      <div class="section-title">Visites</div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">Aujourd’hui</div><div class="value">${v.today.toLocaleString('fr-FR')}</div><div class="hint">visites</div></div>
        <div class="card kpi"><div class="label">Cette semaine</div><div class="value">${v.week.toLocaleString('fr-FR')}</div><div class="hint">depuis lundi</div></div>
        <div class="card kpi"><div class="label">Ce mois-ci</div><div class="value">${v.month.toLocaleString('fr-FR')}</div><div class="hint">${trend}</div></div>
        <div class="card kpi"><div class="label">Taux de conversion</div><div class="value">${s.conversionRate == null ? '—' : s.conversionRate + ' %'}</div><div class="hint">${s.conversionRate == null ? 'Pas encore de visites mesurées' : 'commandes / visites sur la période'}</div></div>
      </div>
      <div class="section-title">Performances commerciales</div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">Commandes</div><div class="value">${s.total}</div><div class="hint">${s.cancelled} annulée(s)</div></div>
        <div class="card kpi"><div class="label">En attente</div><div class="value">${s.pending}</div><div class="hint">${s.confirmed} confirmée(s) · ${s.shipped} expédiée(s)</div></div>
        <div class="card kpi"><div class="label">Terminées</div><div class="value">${s.completed}</div><div class="hint">${s.abandonedCarts} panier(s) abandonné(s)</div></div>
        <div class="card kpi"><div class="label">Chiffre d’affaires</div><div class="value" style="font-size:28px">${money(s.revenue)}</div><div class="hint">encaissé ou terminé · ${money(s.pipeline)} commandé</div></div>
      </div>
      <div class="section-title">Produits les plus vendus</div>
      <div class="card">${d.topProducts.length ? `<div class="top3">${d.topProducts.map((p, i) => `<div class="item"><div class="rank">${i + 1}</div>${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : '<div class="thumb" style="width:68px;height:68px"></div>'}<div><div>${esc(p.name)}</div><div class="muted small">${p.quantity} vendu(s) · ${money(p.revenue)}</div></div></div>`).join('')}</div>` : empty('Aucune vente enregistrée', 'Le classement apparaîtra dès les premières commandes enregistrées en base.')}</div>
      <div class="grid g-2" style="margin-top:16px">
        <div class="card"><div class="card-head"><h2>Visites</h2></div>${hasData ? '<div class="chart-box"><canvas id="cVisits" aria-label="Graphique des visites"></canvas></div>' : empty('Pas encore de données', 'Les visites sont mesurées dès l’activation du suivi sur le site.')}</div>
        <div class="card"><div class="card-head"><h2>Commandes et chiffre d’affaires</h2></div>${hasData ? '<div class="chart-box"><canvas id="cSales" aria-label="Graphique des ventes"></canvas></div>' : empty('Pas encore de données', 'Les commandes du site public alimenteront ce graphique.')}</div>
      </div>
      <div class="grid g-2" style="margin-top:16px">
        <div class="card"><div class="card-head"><h2>Dernières commandes</h2><div class="right"><a class="btn btn-sm" href="#/orders">Tout voir</a></div></div>${d.recentOrders.length ? `<ul class="feed">${d.recentOrders.map(o => `<li>${badge(o.status, STATUS[o.status])}<span>${money(o.total)}</span><time>${ago(o.created_at)}</time></li>`).join('')}</ul>` : empty('Aucune commande', 'Les nouvelles commandes apparaîtront ici.', 'orders')}</div>
        <div class="card"><div class="card-head"><h2>Activité récente</h2><div class="right"><a class="btn btn-sm" href="#/details">Journal</a></div></div>${d.activity.length ? `<ul class="feed">${d.activity.map(a => `<li><span>${esc(a.description)}</span><time>${ago(a.created_at)}</time></li>`).join('')}</ul>` : empty('Aucune activité', 'Les modifications apparaîtront ici.', 'details')}</div>
      </div>`;
    if (hasData) await drawCharts(d.series);
  };

  async function waitChart() { for (let i = 0; i < 40 && !window.Chart; i++) await new Promise(r => setTimeout(r, 100)); return window.Chart; }
  async function drawCharts(sr) {
    const Chart = await waitChart(); if (!Chart) return;
    const css = getComputedStyle(document.documentElement);
    const gold = css.getPropertyValue('--primary').trim() || '#c9a96e', muted = css.getPropertyValue('--text-muted').trim() || '#8f877b', grid = 'rgba(255,255,255,.06)';
    Chart.defaults.color = muted; Chart.defaults.font.family = 'Jost, sans-serif';
    const base = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { labels: { boxWidth: 10, usePointStyle: true } } }, scales: { x: { grid: { color: grid } }, y: { grid: { color: grid }, beginAtZero: true, ticks: { precision: 0 } } } };
    state.charts.push(new Chart($('#cVisits'), { type: 'line', data: { labels: sr.labels, datasets: [{ label: 'Visites', data: sr.visits, borderColor: gold, backgroundColor: gold + '22', fill: true, cubicInterpolationMode: 'monotone', pointRadius: 2 }] }, options: base }));
    state.charts.push(new Chart($('#cSales'), { type: 'bar', data: { labels: sr.labels, datasets: [{ label: 'Commandes', data: sr.orders, backgroundColor: gold, yAxisID: 'y', borderRadius: 4 }, { label: 'Chiffre d’affaires (FCFA)', data: sr.revenue, type: 'line', borderColor: '#6aa3cf', yAxisID: 'y1', cubicInterpolationMode: 'monotone', pointRadius: 2 }] }, options: { ...base, scales: { ...base.scales, y1: { position: 'right', beginAtZero: true, grid: { display: false }, ticks: { callback: v => Number(v).toLocaleString('fr-FR') } } } } }));
  }

  // ---------------------------------------------------------------- B. Commandes
  VIEWS.orders = async (el, sub) => {
    const tab = sub === 'carts' ? 'carts' : 'list';
    header('Commandes', tab === 'carts' ? 'Paniers abandonnés et récupération' : 'Toutes les commandes du site public');
    el.innerHTML = `<div class="tabs"><button class="${tab === 'list' ? 'on' : ''}" onclick="location.hash='#/orders'">Commandes</button><button class="${tab === 'carts' ? 'on' : ''}" onclick="location.hash='#/orders/carts'">Paniers abandonnés</button></div><div id="ordersBody"></div>`;
    const body = $('#ordersBody');
    if (tab === 'carts') return renderCarts(body);
    const f = state.orderFilters || (state.orderFilters = { q: '', status: '', from: '', to: '' });
    body.innerHTML = `<form class="toolbar" id="of"><div class="search">${icon('search')}<input type="search" name="q" placeholder="N°, client, téléphone, e-mail" value="${esc(f.q)}"></div>
      ${sel('status', f.status, [['', 'Tous les statuts'], ...Object.entries(STATUS)])}
      <input type="date" name="from" value="${esc(f.from)}" aria-label="Du" style="max-width:160px"><input type="date" name="to" value="${esc(f.to)}" aria-label="Au" style="max-width:160px">
      <button class="btn">Filtrer</button></form><div id="ol">${loadingHtml()}</div>`;
    $('#of').onsubmit = e => { e.preventDefault(); Object.assign(f, formData(e.target)); loadOrders(); };
    let timer; $('#of [name=q]').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { f.q = e.target.value; loadOrders(); }, 350); };
    async function loadOrders() {
      const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
      try {
        const rows = await api('orders' + (qs ? '?' + qs : ''));
        $('#ol').innerHTML = rows.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th>Ville</th><th class="num">Total</th><th>Statut</th><th>Paiement</th><th>E-mail</th></tr></thead><tbody>
          ${rows.map(o => `<tr class="click" data-id="${o.id}"><td><strong>${esc(o.order_number)}</strong>${o.promo_code ? `<div class="small muted">${esc(o.promo_code)}</div>` : ''}</td><td>${fdate(o.created_at)}</td><td>${esc(o.customer_name)}<div class="small muted">${esc(o.customer_phone)}</div></td><td>${esc(o.delivery_city || '—')}</td><td class="num">${money(o.total)}</td><td>${badge(o.status, STATUS[o.status])}</td><td>${badge(o.payment_status, PAY[o.payment_status])}</td><td>${badge(o.email_status, MAIL[o.email_status])}</td></tr>`).join('')}
          </tbody></table></div><p class="muted small">${rows.length} commande(s)</p>` : empty('Aucune commande', 'Aucune commande ne correspond à ces critères.', 'orders');
        $$('#ol tr[data-id]').forEach(tr => tr.onclick = () => openOrder(tr.dataset.id, loadOrders));
      } catch (e) { $('#ol').innerHTML = errorBox(e); }
    }
    loadOrders();
  };

  async function openOrder(id, reload) {
    const d = drawer('Commande', loadingHtml(6));
    try {
      const o = await api('orders/' + id);
      const wa = String(o.customer_phone || '').replace(/[^\d]/g, '');
      d.querySelector('header h2').textContent = `Commande ${o.order_number}`;
      d.querySelector('.body').innerHTML = `
        <div class="chips" style="margin-bottom:18px">${badge(o.status, STATUS[o.status])}${badge(o.payment_status, PAY[o.payment_status])}${badge(o.email_status, MAIL[o.email_status])}${o.is_test ? badge('off', 'Test') : ''}</div>
        <div class="grid g-2">
          <div class="card"><h3>Client</h3><dl class="dl"><dt>Nom</dt><dd>${esc(o.customer_name)}</dd><dt>Téléphone</dt><dd><a href="tel:${esc(o.customer_phone)}">${esc(o.customer_phone)}</a>${wa ? ` · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</dd><dt>E-mail</dt><dd>${o.customer_email ? `<a href="mailto:${esc(o.customer_email)}">${esc(o.customer_email)}</a>` : '—'}</dd><dt>Adresse</dt><dd>${esc(o.delivery_address || '—')}<br>${esc(o.delivery_city || '')}</dd></dl></div>
          <div class="card"><h3>Commande</h3><dl class="dl"><dt>Date</dt><dd>${fdate(o.created_at)}</dd><dt>Livraison</dt><dd>${esc(o.delivery_label || '—')}</dd><dt>Paiement</dt><dd>${esc(o.payment_method)}</dd><dt>Code promo</dt><dd>${esc(o.promo_code || '—')}</dd>${o.note ? `<dt>Note</dt><dd>${esc(o.note)}</dd>` : ''}</dl></div>
        </div>
        <div class="section-title">Articles</div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Produit</th><th>Variante</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Total</th></tr></thead><tbody>${(o.mgr_order_items || []).map(i => `<tr><td><div class="cell-prod">${i.image_url ? `<img class="thumb" src="${esc(i.image_url)}" alt="">` : ''}${esc(i.product_name)}</div></td><td>${esc(i.variant_label || '—')}</td><td class="num">${i.quantity}</td><td class="num">${money(i.unit_price)}</td><td class="num">${money(i.line_total)}</td></tr>`).join('')}</tbody></table></div>
        <dl class="dl" style="margin-top:12px;max-width:380px;margin-left:auto"><dt>Sous-total</dt><dd class="num">${money(o.subtotal)}</dd><dt>Livraison</dt><dd class="num">${money(o.shipping_fee)}</dd>${Number(o.discount_amount) ? `<dt>Réduction</dt><dd class="num">− ${money(o.discount_amount)}</dd>` : ''}<dt><strong>Total</strong></dt><dd class="num"><strong>${money(o.total)}</strong></dd></dl>
        ${o.price_check?.issues?.length ? `<div class="blocked" style="margin-top:14px">${icon('alert')}<div><h3>Contrôle des prix</h3><p>${o.price_check.issues.length} écart(s) détecté(s) entre le panier du navigateur et le catalogue : les prix du catalogue ont été appliqués.</p></div></div>` : ''}
        ${o.commission ? `<div class="section-title">Commission</div><div class="card"><dl class="dl"><dt>Bénéficiaire</dt><dd>${esc(o.commission.beneficiary_name || '—')}</dd><dt>Taux</dt><dd>${o.commission.rate_type === 'percent' ? o.commission.rate_value + ' %' : money(o.commission.rate_value)}</dd><dt>Montant</dt><dd>${money(o.commission.amount)}</dd><dt>Statut</dt><dd>${badge(o.commission.status, COMM[o.commission.status])}</dd></dl></div>` : ''}
        <div class="section-title">Historique</div>
        <ul class="feed">${(o.mgr_order_events || []).map(e => `<li><span>${esc(e.description)}</span><time>${fdate(e.created_at)}</time></li>`).join('') || '<li class="muted">Aucun événement.</li>'}</ul>`;
      const next = NEXT[o.status] || [];
      d.querySelector('.body').insertAdjacentHTML('afterend', `<footer>
        <a class="btn" href="/api/admin/orders/${o.id}/invoice" target="_blank" rel="noopener">${icon('print')} Facture</a>
        ${sel('payment_status', o.payment_status, Object.entries(PAY)).replace('<select', '<select style="width:auto" id="paySel"')}
        ${next.map(s => `<button class="btn ${s === 'cancelled' ? 'btn-danger' : 'btn-primary'}" data-st="${s}">${s === 'confirmed' ? 'Confirmer' : s === 'cancelled' ? 'Annuler la commande' : 'Marquer ' + STATUS[s].toLowerCase()}</button>`).join('')}</footer>`);
      d.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
        const st = b.dataset.st;
        if (st === 'cancelled' && !await confirmBox('Annuler cette commande ?', 'La commande sera marquée annulée et toute commission associée sera annulée. Cette action est enregistrée dans l’historique.', { ok: 'Annuler la commande' })) return;
        await busy(b, async () => { try { await api('orders/' + id, { method: 'PATCH', body: { status: st } }); toast('Statut mis à jour.'); reload?.(); openOrder(id, reload); } catch (e) { fail(e); } });
      });
      $('#paySel').onchange = async e => { try { await api('orders/' + id, { method: 'PATCH', body: { payment_status: e.target.value } }); toast('Statut du paiement mis à jour.'); reload?.(); openOrder(id, reload); } catch (er) { fail(er); } };
    } catch (e) { d.querySelector('.body').innerHTML = errorBox(e); }
  }

  async function renderCarts(body) {
    body.innerHTML = loadingHtml();
    try {
      const rows = await api('carts');
      const RS = { open: 'À relancer', contacted: 'Contacté', recovered: 'Récupéré', dismissed: 'Ignoré' };
      body.innerHTML = rows.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Panier</th><th>Créé le</th><th>Dernière activité</th><th>Articles</th><th class="num">Montant estimé</th><th>Coordonnées</th><th>Récupération</th></tr></thead><tbody>
        ${rows.map(c => `<tr><td class="small muted">${esc(c.cart_key.slice(0, 10))}…</td><td>${fdate(c.created_at)}</td><td>${ago(c.last_activity_at)}</td><td>${(c.items || []).map(i => `${esc(i.name)} ×${i.qty}${i.size ? ` <span class="muted">(${esc(i.size)})</span>` : ''}`).join('<br>')}</td><td class="num">${money(c.estimated_total)}</td>
        <td>${c.contact_consent && (c.customer_phone || c.customer_email) ? `${esc(c.customer_name || '')}<div class="small">${c.customer_phone ? `<a href="https://wa.me/${esc(String(c.customer_phone).replace(/[^\d]/g, ''))}" target="_blank" rel="noopener">${esc(c.customer_phone)}</a>` : ''} ${esc(c.customer_email || '')}</div>` : '<span class="muted small">Pas de consentement</span>'}</td>
        <td>${sel('rs', c.recovery_status, Object.entries(RS)).replace('<select', `<select data-id="${c.id}" style="width:auto"`)}</td></tr>`).join('')}</tbody></table></div>
        <p class="muted small">Seuls les paniers inactifs depuis le délai défini dans Paramètres › Gestion des commandes apparaissent. Aucune donnée de paiement n’est collectée ; les coordonnées ne sont visibles qu’avec le consentement du client.</p>` : empty('Aucun panier abandonné', 'Les paniers non finalisés apparaîtront ici.', 'orders');
      $$('select[data-id]', body).forEach(s => s.onchange = async () => { try { await api('carts/' + s.dataset.id, { method: 'PATCH', body: { recovery_status: s.value } }); toast('Statut mis à jour.'); } catch (e) { fail(e); } });
    } catch (e) { body.innerHTML = errorBox(e); }
  }

  // ---------------------------------------------------------------- C. Produits
  VIEWS.products = async (el) => {
    header('Produits', 'Catalogue réel de la boutique', `<button class="btn btn-primary" id="newP">${icon('plus')}<span>Ajouter un produit</span></button>`);
    const [products, cats, labels] = await Promise.all([api('products'), api('categories').catch(() => []), api('labels').catch(() => [])]);
    state.cache.products = products;
    const f = state.prodFilter || (state.prodFilter = { q: '', vis: '' });
    el.innerHTML = `<div class="toolbar"><div class="search">${icon('search')}<input type="search" id="pq" placeholder="Rechercher un produit" value="${esc(f.q)}"></div>${sel('vis', f.vis, [['', 'Tous'], ['pub', 'Publiés'], ['draft', 'Masqués'], ['out', 'En rupture']]).replace('<select', '<select id="pv" style="width:auto"')}</div><div id="pl"></div>`;
    const draw = () => {
      const term = f.q.toLowerCase();
      const list = products.filter(p => (!term || `${p.name} ${p.slug} ${p.category || ''}`.toLowerCase().includes(term)) && (!f.vis || (f.vis === 'pub' ? p.published !== false : f.vis === 'draft' ? p.published === false : isOut(p))));
      $('#pl').innerHTML = list.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Produit</th><th>Catégorie</th><th class="num">Prix</th><th class="num">Stock</th><th>Visibilité</th><th></th></tr></thead><tbody>
        ${list.map(p => `<tr class="click" data-id="${p.id}"><td><div class="cell-prod">${p.cover ? `<img class="thumb" src="${esc(p.cover)}" alt="" loading="lazy">` : '<div class="thumb"></div>'}<div>${esc(p.name)}<div class="small muted">${esc(p.slug)}</div></div></div></td><td>${esc(p.category || (p.categories || [])[0] || '—')}</td><td class="num">${money(p.price)}${p.old_price ? `<div class="small muted"><s>${money(p.old_price)}</s></div>` : ''}</td><td class="num">${stockOf(p)}</td><td>${p.published === false ? badge('off', 'Masqué') : badge('ok', 'Publié')}${isOut(p) ? ' ' + badge('cancelled', 'Rupture') : ''}</td>
        <td class="num"><button class="icon-btn" data-dup="${p.id}" title="Dupliquer">${icon('copy')}</button><button class="icon-btn" data-del="${p.id}" title="Supprimer">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div><p class="muted small">${list.length} / ${products.length} produit(s)</p>` : empty('Aucun produit', 'Aucun produit ne correspond à la recherche.', 'products');
      $$('#pl tr[data-id]').forEach(tr => tr.onclick = e => { if (e.target.closest('button')) return; editProduct(products.find(p => p.id === tr.dataset.id), cats, labels); });
      $$('#pl [data-dup]').forEach(b => b.onclick = async () => { if (!await confirmBox('Dupliquer ce produit ?', 'Une copie masquée (brouillon) sera créée avec ses variantes et photos.', { danger: false, ok: 'Dupliquer' })) return; await busy(b, async () => { try { await api(`products/${b.dataset.dup}/duplicate`, { method: 'POST', body: {} }); toast('Produit dupliqué (masqué).'); navigate(); } catch (e) { fail(e); } }); });
      $$('#pl [data-del]').forEach(b => b.onclick = async () => { const p = products.find(x => x.id === b.dataset.del); if (!await confirmBox(`Supprimer « ${p.name} » ?`, 'Le produit, ses variantes et ses photos seront retirés du site. Cette action est définitive. Pour le cacher temporairement, utilisez plutôt « Masqué ».', { ok: 'Supprimer définitivement' })) return; try { await api('products/' + p.id, { method: 'DELETE' }); toast('Produit supprimé.'); navigate(); } catch (e) { fail(e); } });
    };
    $('#pq').oninput = e => { f.q = e.target.value; draw(); };
    $('#pv').onchange = e => { f.vis = e.target.value; draw(); };
    $('#newP').onclick = () => editProduct(null, cats, labels);
    draw();
  };
  const stockOf = p => { const vs = p.product_variants || []; if (vs.length && vs.some(v => v.stock != null)) return vs.reduce((n, v) => n + (v.stock || 0), 0); return p.stock ?? '—'; };
  const isOut = p => { const vs = p.product_variants || []; return vs.length ? vs.every(v => v.stock != null && v.stock <= 0) : (p.stock != null && p.stock <= 0); };

  function editProduct(p, cats, labels) {
    const isNew = !p; p = p || { name: '', price: '', published: false, categories: [], product_variants: [], images: [], label_ids: [] };
    const allCats = [...new Set([...(cats || []).map(c => c.name), ...(state.cache.products || []).flatMap(x => [x.category, ...(x.categories || [])]).filter(Boolean)])].sort();
    const pc = new Set([...(p.categories || []), p.category].filter(Boolean));
    const d = drawer(isNew ? 'Nouveau produit' : p.name, `<form id="pf">
      <div class="tabs" id="ptabs"><button type="button" class="on" data-t="g">Général</button><button type="button" data-t="v">Prix et variantes</button><button type="button" data-t="m">Photos</button><button type="button" data-t="o">Organisation</button><button type="button" data-t="s">SEO</button><button type="button" data-t="p">Aperçu</button></div>
      <div data-pane="g">${field('Nom du produit', inp('name', p.name, 'required maxlength="200"'))}${field('Identifiant (URL)', inp('slug', p.slug, 'pattern="[a-z0-9-]+" placeholder="généré automatiquement"'), 'Lettres minuscules, chiffres et tirets.')}${field('Description', `<textarea name="description">${esc(p.description || '')}</textarea>`)}${field('Détails', `<textarea name="details">${esc(typeof p.details === 'string' ? p.details : (p.details ? JSON.stringify(p.details) : ''))}</textarea>`)}
        <div class="row">${sw('published', p.published !== false, 'Visible sur le site')}${sw('is_new', !!p.is_new, 'Marquer comme nouveauté')}</div></div>
      <div data-pane="v" hidden><div class="row-3 row">${field('Prix (FCFA)', num('price', p.price, 'min="0" step="1" required'))}${field('Ancien prix', num('old_price', p.old_price, 'min="0" step="1"'), 'Affiché barré.')}${field('Stock', num('stock', p.stock, 'min="0" step="1"'), 'Vide = non suivi.')}</div>
        ${field('Seuil d’alerte de stock', num('stock_threshold', p.stock_threshold, 'min="0"'))}
        <div class="section-title">Tailles / déclinaisons du site</div><div id="vrows"></div><button type="button" class="btn btn-sm" id="addV">${icon('plus')} Ajouter une déclinaison</button>
        <p class="muted small">Les variantes personnalisées (matières, modèles…) se gèrent dans la page Variantes.</p></div>
      <div data-pane="m" hidden>${isNew ? '<p class="muted">Enregistrez d’abord le produit pour ajouter des photos.</p>' : `<div class="img-grid" id="imgs"></div><label class="btn" style="margin-top:14px">${icon('plus')} Ajouter des photos<input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden id="upl"></label><p class="muted small">Les images sont compressées automatiquement avant l’envoi.</p>`}</div>
      <div data-pane="o" hidden>${field('Catégorie principale', `<input type="text" name="category" list="catlist" value="${esc(p.category || '')}"><datalist id="catlist">${allCats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`)}
        ${field('Catégories', `<div class="chips" id="catchips">${allCats.map(c => `<span class="chip ${pc.has(c) ? 'on' : ''}" data-v="${esc(c)}">${esc(c)}</span>`).join('') || '<span class="muted small">Créez des catégories dans la page Catégories.</span>'}</div>`)}
        ${field('Badge (texte affiché par le site actuel)', inp('badge', p.badge, 'maxlength="60"'))}
        ${field('Étiquettes', `<div class="chips" id="labchips">${(labels || []).map(l => `<span class="chip ${(p.label_ids || []).includes(l.id) ? 'on' : ''}" data-v="${l.id}"><span class="label-pv" style="background:${esc(l.bg_color)};color:${esc(l.fg_color)};padding:2px 6px">${esc(l.text)}</span></span>`).join('') || '<span class="muted small">Aucune étiquette (page Étiquettes).</span>'}</div>`)}</div>
      <div data-pane="s" hidden>${field('Titre SEO', inp('seo_title', p.seo?.title, 'maxlength="70"'), '70 caractères maximum.')}${field('Description SEO', `<textarea name="seo_description" maxlength="170">${esc(p.seo?.description || '')}</textarea>`, '170 caractères maximum.')}</div>
      <div data-pane="p" hidden><div id="ppv"></div></div></form>`,
      `${!isNew ? `<a class="btn" href="/#/product?id=${esc(p.slug)}" target="_blank" rel="noopener">${icon('eye')} Voir sur le site</a>` : ''}<button class="btn" data-close2>Annuler</button><button class="btn btn-primary" id="saveP">Enregistrer</button>`);
    const form = $('#pf', d);
    $('#ptabs', d).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; $$('#ptabs button', d).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', d).forEach(x => x.hidden = x.dataset.pane !== b.dataset.t); if (b.dataset.t === 'p') preview(); };
    d.querySelector('[data-close2]').onclick = closeDrawer;
    $$('.chips', d).forEach(c => c.onclick = e => { const ch = e.target.closest('.chip'); if (ch) ch.classList.toggle('on'); });
    const vrows = $('#vrows', d);
    const addRow = (v = {}) => { const r = document.createElement('div'); r.className = 'row'; r.style.cssText = 'grid-template-columns:2fr 1fr 1fr 1fr auto;align-items:end'; r.dataset.id = v.id || ''; r.innerHTML = `${field('Taille / déclinaison', `<input type="text" data-k="size" value="${esc(v.size || '')}">`)}${field('Prix', `<input type="number" data-k="price" min="0" value="${v.price ?? ''}">`)}${field('Ancien prix', `<input type="number" data-k="old_price" min="0" value="${v.old_price ?? ''}">`)}${field('Stock', `<input type="number" data-k="stock" min="0" value="${v.stock ?? ''}">`)}<button type="button" class="icon-btn" style="margin-bottom:14px" title="Retirer">${icon('trash')}</button>`; r.querySelector('button').onclick = () => r.remove(); vrows.appendChild(r); };
    (p.product_variants || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).forEach(addRow);
    $('#addV', d).onclick = () => addRow();
    const collect = () => {
      const o = formData(form);
      const body = { name: o.name, description: o.description, details: o.details, price: o.price, old_price: o.old_price, stock: o.stock, stock_threshold: o.stock_threshold, category: o.category, badge: o.badge, published: o.published, is_new: o.is_new,
        categories: $$('#catchips .chip.on', d).map(c => c.dataset.v), label_ids: $$('#labchips .chip.on', d).map(c => c.dataset.v), seo: { title: o.seo_title, description: o.seo_description } };
      if (o.slug) body.slug = o.slug;
      body.variants = $$('#vrows > .row', d).map(r => { const v = { id: r.dataset.id || undefined }; $$('[data-k]', r).forEach(i => v[i.dataset.k] = i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value.trim()); return v; }).filter(v => v.size);
      return body;
    };
    const preview = () => { const b = collect(); const img = (p.images || [])[0]?.url; $('#ppv', d).innerHTML = `<div style="background:#faf8f4;color:#211d17;padding:26px;border-radius:10px;max-width:320px;font-family:Jost,sans-serif"><div style="aspect-ratio:4/5;background:#ece8e0 ${img ? `url('${esc(img)}') center/cover` : ''}"></div><div style="font-family:'Cormorant Garamond',serif;font-size:22px;margin-top:12px">${esc(b.name || 'Nom du produit')}</div><div>${money(b.price)} ${b.old_price ? `<s style="color:#6b6459">${money(b.old_price)}</s>` : ''}</div><p style="color:#6b6459;font-size:13px">${esc((b.description || '').slice(0, 160))}</p>${b.published ? '' : '<div style="font-size:11px;color:#b5533f;letter-spacing:.1em;text-transform:uppercase">Masqué — non visible publiquement</div>'}</div>`; };
    const drawImgs = () => { const g = $('#imgs', d); if (!g) return; g.innerHTML = (p.images || []).map(i => `<div class="im ${i.is_cover ? 'cover' : ''}"><img src="${esc(i.url)}" alt=""><div class="ops"><button type="button" class="icon-btn" data-cov="${i.id}" title="Définir comme photo principale">${i.is_cover ? '★' : '☆'}</button><button type="button" class="icon-btn" data-rm="${i.id}" title="Retirer">${icon('trash')}</button></div></div>`).join('') || '<p class="muted">Aucune photo.</p>';
      $$('[data-cov]', g).forEach(b => b.onclick = async () => { try { await api(`products/${p.id}/cover`, { method: 'POST', body: { imageId: b.dataset.cov } }); p.images.forEach(i => i.is_cover = i.id === b.dataset.cov); drawImgs(); toast('Photo principale modifiée.'); } catch (e) { fail(e); } });
      $$('[data-rm]', g).forEach(b => b.onclick = async () => { if (!await confirmBox('Retirer cette photo ?', 'La photo ne sera plus affichée pour ce produit.')) return; try { await api(`products/${p.id}/images`, { method: 'DELETE', body: { imageId: b.dataset.rm } }); p.images = p.images.filter(i => i.id !== b.dataset.rm); drawImgs(); toast('Photo retirée.'); } catch (e) { fail(e); } });
    };
    drawImgs();
    $('#upl', d)?.addEventListener('change', async e => {
      for (const file of e.target.files) {
        try { const dataUrl = await compress(file); const img = await api(`products/${p.id}/images`, { method: 'POST', body: { dataUrl } }); p.images = [...(p.images || []), img]; drawImgs(); toast('Photo ajoutée.'); } catch (er) { fail(er); }
      }
      e.target.value = '';
    });
    $('#saveP', d).onclick = async e => {
      if (!form.reportValidity()) return;
      const body = collect();
      await busy(e.currentTarget, async () => { try { const saved = await api(isNew ? 'products' : 'products/' + p.id, { method: isNew ? 'POST' : 'PATCH', body }); toast(isNew ? 'Produit créé (masqué tant que vous ne le publiez pas).' : 'Produit enregistré.'); closeDrawer(); await navigate(); if (isNew) editProduct({ ...saved, label_ids: body.label_ids }, cats, labels); } catch (er) { fail(er); } });
    };
  }
  function compress(file, max = 1600, quality = .85) {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL('image/webp', quality)); }; img.onerror = () => rej(new Error('Image illisible.')); img.src = URL.createObjectURL(file); });
  }

  // ---------------------------------------------------------------- generic list page
  async function crudPage(el, { resource, title, sub, newLabel, columns, form, toBody, afterSave, emptyText, extraQuery = '', order }) {
    header(title, sub, `<button class="btn btn-primary" id="newItem">${icon('plus')}<span>${esc(newLabel)}</span></button>`);
    let rows = await api(resource + extraQuery);
    const draw = () => {
      el.innerHTML = rows.length ? `<div class="table-wrap"><table class="t"><thead><tr>${columns.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr data-id="${r.id}">${columns.map(c => `<td class="${c.num ? 'num' : ''}">${c.html(r)}</td>`).join('')}<td class="num" style="white-space:nowrap">${order ? `<button class="icon-btn" data-mv="-1" data-i="${i}" title="Monter" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button><button class="icon-btn" data-mv="1" data-i="${i}" title="Descendre" ${i === rows.length - 1 ? 'disabled' : ''}>${icon('down')}</button>` : ''}<button class="icon-btn" data-ed="${r.id}" title="Modifier">${icon('edit')}</button><button class="icon-btn" data-rm="${r.id}" title="Supprimer">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : empty('Rien pour le moment', emptyText);
      $$('[data-ed]', el).forEach(b => b.onclick = () => open(rows.find(r => r.id === b.dataset.ed)));
      $$('[data-rm]', el).forEach(b => b.onclick = async () => { const r = rows.find(x => x.id === b.dataset.rm); if (!await confirmBox('Confirmer la suppression', `« ${r.name || r.code || r.value || r.title} » sera supprimé définitivement.`, { ok: 'Supprimer' })) return; try { await api(`${resource}/${r.id}`, { method: 'DELETE' }); rows = rows.filter(x => x.id !== r.id); draw(); toast('Supprimé.'); } catch (e) { fail(e); } });
      $$('[data-mv]', el).forEach(b => b.onclick = async () => { const i = Number(b.dataset.i), j = i + Number(b.dataset.mv); [rows[i], rows[j]] = [rows[j], rows[i]]; try { await Promise.all(rows.map((r, k) => r.sort_order !== k ? api(`${resource}/${r.id}`, { method: 'PATCH', body: { sort_order: k } }).then(() => { r.sort_order = k; }) : null)); draw(); } catch (e) { fail(e); } });
    };
    const open = (r, preset) => {
      const isNew = !r;
      const d = drawer(isNew ? newLabel : 'Modifier', `<form id="cf">${form(r || preset || {})}</form>`, `<button class="btn" data-x>Annuler</button><button class="btn btn-primary" id="saveC">Enregistrer</button>`);
      d.querySelector('[data-x]').onclick = closeDrawer;
      $$('.chips', d).forEach(c => c.onclick = e => { const ch = e.target.closest('.chip'); if (ch) ch.classList.toggle('on'); });
      afterSave?.mount?.(d, r);
      $('#saveC', d).onclick = async e => {
        const f = $('#cf', d); if (!f.reportValidity()) return;
        const body = toBody(formData(f), d, r);
        if (isNew && order) body.sort_order = rows.length;
        await busy(e.currentTarget, async () => { try { const saved = await api(isNew ? resource : `${resource}/${r.id}`, { method: isNew ? 'POST' : 'PATCH', body }); rows = isNew ? [...rows, saved] : rows.map(x => x.id === saved.id ? saved : x); closeDrawer(); draw(); toast('Enregistré.'); } catch (er) { fail(er); } });
      };
    };
    $('#newItem').onclick = () => open(null);
    draw();
    return { open };
  }

  // ---------------------------------------------------------------- D. Variantes
  VIEWS.variants = async (el) => {
    header('Variantes', 'Couleurs, tailles, matières, modèles et caractéristiques personnalisées', `<button class="btn btn-primary" id="newType">${icon('plus')}<span>Nouveau type</span></button>`);
    const KINDS = [['color', 'Couleur'], ['size', 'Taille'], ['dimension', 'Dimension'], ['material', 'Matière'], ['model', 'Modèle'], ['custom', 'Personnalisé']];
    let types = await api('variant-types');
    let current = state.variantType && types.find(t => t.id === state.variantType) ? state.variantType : types[0]?.id;
    const draw = async () => {
      el.innerHTML = `<div class="settings-layout"><div class="card" style="padding:12px"><div class="subnav">${types.map(t => `<button class="${t.id === current ? 'on' : ''}" data-t="${t.id}">${esc(t.name)} <span class="small muted">· ${esc(KINDS.find(k => k[0] === t.kind)?.[1] || '')}</span>${t.is_active ? '' : ' <span class="small muted">(inactif)</span>'}</button>`).join('') || '<p class="muted small" style="padding:8px">Créez un premier type (ex. « Taille », « Matière »).</p>'}</div></div><div id="vals"></div></div>`;
      $$('[data-t]', el).forEach(b => b.onclick = () => { current = state.variantType = b.dataset.t; draw(); });
      const box = $('#vals', el);
      if (!current) { box.innerHTML = empty('Aucun type de variante', 'Commencez par créer un type, puis ajoutez ses valeurs.', 'variants'); return; }
      const t = types.find(x => x.id === current);
      box.innerHTML = `<div class="card"><div class="card-head"><h2>${esc(t.name)}</h2><div class="right"><button class="btn btn-sm" id="edT">${icon('edit')} Type</button><button class="btn btn-sm btn-danger" id="rmT">${icon('trash')}</button><button class="btn btn-sm btn-primary" id="addVal">${icon('plus')} Valeur</button></div></div><div id="vlist">${loadingHtml(3)}</div></div>`;
      $('#edT').onclick = () => typeForm(t);
      $('#rmT').onclick = async () => { if (!await confirmBox(`Supprimer le type « ${t.name} » ?`, 'Toutes ses valeurs et leurs associations aux produits seront supprimées.', { ok: 'Supprimer' })) return; try { await api('variant-types/' + t.id, { method: 'DELETE' }); types = types.filter(x => x.id !== t.id); current = types[0]?.id; draw(); toast('Type supprimé.'); } catch (e) { fail(e); } };
      let values = await api('variant-values?type_id=' + t.id);
      const drawVals = () => {
        $('#vlist').innerHTML = values.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Valeur</th><th class="num">Écart de prix</th><th class="num">Stock</th><th>SKU</th><th>État</th><th></th></tr></thead><tbody>${values.map((v, i) => `<tr><td><div class="cell-prod">${v.hex ? `<span style="width:18px;height:18px;border-radius:50%;background:${esc(v.hex)};border:1px solid var(--border-strong)"></span>` : ''}${v.image_url ? `<img class="thumb" src="${esc(v.image_url)}" alt="">` : ''}${esc(v.value)}</div></td><td class="num">${Number(v.price_delta) ? (v.price_delta > 0 ? '+ ' : '− ') + money(Math.abs(v.price_delta)) : '—'}</td><td class="num">${v.stock ?? '—'}</td><td>${esc(v.sku || '—')}</td><td>${v.is_active ? badge('ok', 'Actif') : badge('off', 'Inactif')}</td><td class="num" style="white-space:nowrap"><button class="icon-btn" data-mv="-1" data-i="${i}" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button><button class="icon-btn" data-mv="1" data-i="${i}" ${i === values.length - 1 ? 'disabled' : ''}>${icon('down')}</button><button class="icon-btn" data-ed="${v.id}">${icon('edit')}</button><button class="icon-btn" data-rm="${v.id}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : empty('Aucune valeur', 'Ajoutez les valeurs de ce type (ex. S, M, L ou Or, Argent).', 'variants');
        $$('#vlist [data-ed]').forEach(b => b.onclick = () => valForm(values.find(v => v.id === b.dataset.ed)));
        $$('#vlist [data-rm]').forEach(b => b.onclick = async () => { if (!await confirmBox('Supprimer cette valeur ?', 'Elle sera retirée de tous les produits associés.', { ok: 'Supprimer' })) return; try { await api('variant-values/' + b.dataset.rm, { method: 'DELETE' }); values = values.filter(v => v.id !== b.dataset.rm); drawVals(); toast('Valeur supprimée.'); } catch (e) { fail(e); } });
        $$('#vlist [data-mv]').forEach(b => b.onclick = async () => { const i = +b.dataset.i, j = i + +b.dataset.mv; [values[i], values[j]] = [values[j], values[i]]; try { await Promise.all(values.map((v, k) => v.sort_order !== k ? api('variant-values/' + v.id, { method: 'PATCH', body: { sort_order: k } }).then(() => { v.sort_order = k; }) : null)); drawVals(); } catch (e) { fail(e); } });
      };
      const valForm = (v) => {
        const isNew = !v; v = v || { is_active: true };
        const d = drawer(isNew ? `Nouvelle valeur — ${t.name}` : 'Modifier la valeur', `<form id="vf">${field('Valeur', inp('value', v.value, 'required maxlength="80"'))}<div class="row">${field('Écart de prix (FCFA)', num('price_delta', v.price_delta ?? 0, 'step="1"'), 'Positif ou négatif, appliqué au prix du produit.')}${field('Stock', num('stock', v.stock, 'min="0"'), 'Vide = non suivi.')}</div><div class="row">${field('Référence SKU', inp('sku', v.sku, 'maxlength="64"'))}${t.kind === 'color' ? field('Couleur', `<div class="color-field"><input type="color" name="hex" value="${esc(v.hex || '#c9a96e')}"></div>`) : ''}</div>${field('Image associée (URL)', `<input type="url" name="image_url" value="${esc(v.image_url || '')}" placeholder="https://…">`)}${sw('is_active', v.is_active !== false, 'Active')}</form>`, `<button class="btn" data-x>Annuler</button><button class="btn btn-primary" id="sv">Enregistrer</button>`);
        d.querySelector('[data-x]').onclick = closeDrawer;
        $('#sv', d).onclick = async e => { const f = $('#vf', d); if (!f.reportValidity()) return; const b = formData(f); b.type_id = t.id; if (isNew) b.sort_order = values.length; if (!b.image_url) b.image_url = null; if (!b.sku) b.sku = null;
          await busy(e.currentTarget, async () => { try { const s = await api(isNew ? 'variant-values' : 'variant-values/' + v.id, { method: isNew ? 'POST' : 'PATCH', body: b }); values = isNew ? [...values, s] : values.map(x => x.id === s.id ? s : x); closeDrawer(); drawVals(); toast('Enregistré.'); } catch (er) { fail(er); } }); };
      };
      $('#addVal').onclick = () => valForm(null);
      drawVals();
    };
    const typeForm = (t) => {
      const isNew = !t; t = t || { kind: 'custom', is_active: true };
      const d = drawer(isNew ? 'Nouveau type de variante' : 'Modifier le type', `<form id="tf">${field('Nom', inp('name', t.name, 'required maxlength="60" placeholder="Ex. Matière"'))}${field('Nature', sel('kind', t.kind, KINDS))}${sw('is_active', t.is_active !== false, 'Actif')}</form>`, `<button class="btn" data-x>Annuler</button><button class="btn btn-primary" id="st">Enregistrer</button>`);
      d.querySelector('[data-x]').onclick = closeDrawer;
      $('#st', d).onclick = async e => { const f = $('#tf', d); if (!f.reportValidity()) return; const b = formData(f); if (isNew) b.sort_order = types.length;
        await busy(e.currentTarget, async () => { try { const s = await api(isNew ? 'variant-types' : 'variant-types/' + t.id, { method: isNew ? 'POST' : 'PATCH', body: b }); types = isNew ? [...types, s] : types.map(x => x.id === s.id ? s : x); current = s.id; closeDrawer(); draw(); toast('Enregistré.'); } catch (er) { fail(er); } }); };
    };
    $('#newType').onclick = () => typeForm(null);
    await draw();
    const ex = document.createElement('div'); el.appendChild(ex); ex.innerHTML = loadingHtml(2);
    try {
      const sum = await api('catalog-summary');
      ex.innerHTML = `<div class="section-title">Couleurs et tailles déjà utilisées par vos produits</div><div class="grid g-2">
        <div class="card"><h2>Couleurs (${sum.colors.length})</h2>${sum.colors.length ? `<ul class="feed">${sum.colors.map(c => `<li><span style="width:16px;height:16px;border-radius:50%;background:${/^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : '#555'};border:1px solid var(--border-strong);flex:none"></span><span>${esc(c.name)} <span class="muted small">${esc(c.hex || '')}</span></span><time>${c.products} produit(s)</time></li>`).join('')}</ul>` : empty('Aucune couleur', '')}</div>
        <div class="card"><h2>Tailles (${sum.sizes.length})</h2>${sum.sizes.length ? `<ul class="feed">${sum.sizes.map(v => `<li><span>${esc(v.size)}</span><span class="muted small">${v.minPrice === v.maxPrice ? money(v.minPrice) : money(v.minPrice) + ' – ' + money(v.maxPrice)}</span><time>${v.products} produit(s)</time></li>`).join('')}</ul>` : empty('Aucune taille', '')}</div></div>
        <p class="muted small">Lu directement dans vos produits Supabase. Ces couleurs et tailles se modifient produit par produit (page Produits) ; les types ci-dessus servent aux nouvelles variantes personnalisées.</p>`;
    } catch (e) { ex.innerHTML = errorBox(e); }
  };

  // ---------------------------------------------------------------- E. Catégories
  VIEWS.categories = async el => {
    const list = document.createElement('div'); const existing = document.createElement('div');
    el.innerHTML = ''; el.append(list, existing);
    const page = await crudPage(list, CATEGORY_PAGE);
    existing.innerHTML = loadingHtml(2);
    try {
      const sum = await api('catalog-summary');
      existing.innerHTML = `<div class="section-title">Catégories utilisées par vos ${sum.products} produits</div><div class="card">${sum.categories.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Catégorie</th><th class="num">Produits</th><th>Fiche</th><th></th></tr></thead><tbody>${sum.categories.map(c => `<tr><td>${esc(c.name)}<div class="small muted">${esc(c.slug)}</div></td><td class="num">${c.products}</td><td>${c.configured ? badge('ok', 'Configurée') : badge('open', 'Sans fiche')}</td><td class="num">${c.configured ? '' : `<button class="btn btn-sm" data-cfg="${esc(c.slug)}" data-name="${esc(c.name)}">Créer la fiche</button>`}</td></tr>`).join('')}</tbody></table></div><p class="muted small">Lu directement dans vos produits Supabase. Créer une fiche ajoute image, description et ordre d’affichage sans modifier les produits.</p>` : empty('Aucune catégorie', 'Vos produits n’ont pas encore de catégorie.')}</div>`;
      $$('[data-cfg]', existing).forEach(b => b.onclick = () => page.open(null, { name: b.dataset.name, slug: b.dataset.cfg, is_active: true }));
    } catch (e) { existing.innerHTML = errorBox(e); }
  };
  const CATEGORY_PAGE = ({
    resource: 'categories', title: 'Catégories', sub: 'Organisation du catalogue affichée sur le site', newLabel: 'Nouvelle catégorie', order: true,
    emptyText: 'Créez vos catégories : elles pourront être affectées aux produits et affichées sur le site.',
    columns: [
      { label: 'Catégorie', html: r => `<div class="cell-prod">${r.image_url ? `<img class="thumb" src="${esc(r.image_url)}" alt="">` : '<div class="thumb"></div>'}<div>${esc(r.name)}<div class="small muted">${esc(r.slug)}</div></div></div>` },
      { label: 'Description', html: r => `<span class="muted small">${esc((r.description || '').slice(0, 90))}</span>` },
      { label: 'Ordre', num: true, html: r => r.sort_order },
      { label: 'État', html: r => r.is_active ? badge('ok', 'Active') : badge('off', 'Désactivée') }
    ],
    form: r => `${field('Nom', inp('name', r.name, 'required maxlength="120"'))}${field('Identifiant (URL)', inp('slug', r.slug, 'pattern="[a-z0-9-]+" placeholder="généré automatiquement"'))}${field('Description', `<textarea name="description">${esc(r.description || '')}</textarea>`)}${field('Image (URL)', `<input type="url" name="image_url" value="${esc(r.image_url || '')}" placeholder="https://…">`)}${sw('is_active', r.is_active !== false, 'Active sur le site')}<p class="muted small" style="margin-top:16px">Avant toute suppression, le gestionnaire vérifie qu’aucun produit n’utilise encore la catégorie.</p>`,
    toBody: b => ({ ...b, slug: b.slug || undefined, image_url: b.image_url || null })
  });

  // ---------------------------------------------------------------- F. Codes promo & commissions
  const COMM = { pending: 'En attente', validated: 'Validée', paid: 'Payée', cancelled: 'Annulée' };
  VIEWS.promos = async (el, sub) => {
    if (sub === 'commissions') {
      header('Codes promo', 'Commissions des ambassadeurs');
      el.innerHTML = `<div class="tabs"><button onclick="location.hash='#/promos'">Codes</button><button class="on">Commissions</button></div><div id="cl">${loadingHtml()}</div>`;
      const rows = await api('commissions');
      const tot = st => rows.filter(r => r.status === st).reduce((n, r) => n + Number(r.amount), 0);
      $('#cl').innerHTML = `<div class="grid g-4" style="margin-bottom:16px">${Object.entries(COMM).map(([k, l]) => `<div class="card kpi"><div class="label">${l}</div><div class="value" style="font-size:24px">${money(tot(k))}</div></div>`).join('')}</div>` + (rows.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Code</th><th>Bénéficiaire</th><th>Commande</th><th class="num">Commande</th><th class="num">Réduction</th><th class="num">Taux</th><th class="num">Commission</th><th>Statut</th></tr></thead><tbody>${rows.map(c => `<tr><td>${fday(c.created_at)}</td><td>${esc(c.mgr_promo_codes?.code)}</td><td>${esc(c.beneficiary_name || '—')}</td><td>${esc(c.mgr_orders?.order_number)} ${badge(c.mgr_orders?.status, STATUS[c.mgr_orders?.status] || '')}</td><td class="num">${money(c.order_amount)}</td><td class="num">${money(c.discount_amount)}</td><td class="num">${c.rate_type === 'percent' ? c.rate_value + ' %' : money(c.rate_value)}</td><td class="num"><strong>${money(c.amount)}</strong></td><td>${sel('st', c.status, Object.entries(COMM)).replace('<select', `<select data-id="${c.id}" style="width:auto"`)}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune commission', 'Associez une commission à un code promo : elle sera calculée automatiquement à chaque commande.', 'promos'));
      $$('#cl select[data-id]').forEach(s => s.onchange = async () => { try { await api('commissions/' + s.dataset.id, { method: 'PATCH', body: { status: s.value } }); toast('Commission mise à jour.'); } catch (e) { fail(e); navigate(); } });
      return;
    }
    const tabs = `<div class="tabs"><button class="on">Codes</button><button onclick="location.hash='#/promos/commissions'">Commissions</button></div>`;
    const products = await api('products').catch(() => []);
    const cats = await api('categories').catch(() => []);
    const wrap = document.createElement('div');
    el.innerHTML = tabs; el.appendChild(wrap);
    const now = Date.now();
    const validity = r => !r.is_active ? badge('off', 'Désactivé') : r.expires_at && new Date(r.expires_at) <= now ? badge('cancelled', 'Expiré') : r.starts_at && new Date(r.starts_at) > now ? badge('pending', 'Programmé') : badge('ok', 'Actif');
    const page = await crudPage(wrap, {
      resource: 'promos', title: 'Codes promo', sub: 'Réductions, limites d’utilisation et commissions', newLabel: 'Nouveau code',
      emptyText: 'Créez votre premier code promotionnel.',
      columns: [
        { label: 'Code', html: r => `<strong>${esc(r.code)}</strong>${r.beneficiary_name ? `<div class="small muted">Ambassadeur : ${esc(r.beneficiary_name)}</div>` : ''}` },
        { label: 'Réduction', html: r => r.discount_type === 'percent' ? `${r.discount_value} %` : money(r.discount_value) },
        { label: 'Validité', html: r => `${r.starts_at ? fday(r.starts_at) : 'Immédiat'} → ${r.expires_at ? fday(r.expires_at) : 'Sans fin'}` },
        { label: 'Limites', html: r => `<span class="small">${r.max_uses ? r.max_uses + ' au total' : 'Illimité'}${r.max_uses_per_customer ? ' · ' + r.max_uses_per_customer + '/client' : ''}${Number(r.min_order_amount) ? ' · min. ' + money(r.min_order_amount) : ''}</span>` },
        { label: 'Commission', html: r => r.commission_type ? (r.commission_type === 'percent' ? r.commission_value + ' %' : money(r.commission_value)) : '—' },
        { label: 'État', html: r => `${validity(r)} <button class="btn btn-sm btn-ghost" data-use="${r.id}">Utilisations</button>` }
      ],
      form: r => {
        const toLocal = d => d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
        return `${field('Code', inp('code', r.code, 'required pattern="[A-Za-z0-9_-]{3,32}" style="text-transform:uppercase"'), '3 à 32 caractères : lettres, chiffres, tirets.')}${field('Description interne', inp('description', r.description))}
        <div class="row">${field('Type de réduction', sel('discount_type', r.discount_type || 'percent', [['percent', 'Pourcentage'], ['fixed', 'Montant fixe (FCFA)']]))}${field('Valeur', num('discount_value', r.discount_value, 'required min="0.01" step="0.01"'))}</div>
        <div class="row">${field('Début', `<input type="datetime-local" name="starts_at" value="${toLocal(r.starts_at)}">`)}${field('Expiration', `<input type="datetime-local" name="expires_at" value="${toLocal(r.expires_at)}">`, 'Un code expiré devient automatiquement inutilisable.')}</div>
        <div class="row-3 row">${field('Utilisations max.', num('max_uses', r.max_uses, 'min="1"'))}${field('Max. par client', num('max_uses_per_customer', r.max_uses_per_customer, 'min="1"'))}${field('Commande minimum', num('min_order_amount', r.min_order_amount ?? 0, 'min="0"'))}</div>
        ${field('Produits concernés', `<div class="chips" id="pchips" style="max-height:150px;overflow:auto">${products.map(p => `<span class="chip ${(r.product_ids || []).includes(p.id) ? 'on' : ''}" data-v="${p.id}">${esc(p.name)}</span>`).join('')}</div>`, 'Aucun sélectionné = tout le catalogue.')}
        ${field('Catégories concernées', `<div class="chips" id="cchips">${cats.map(c => `<span class="chip ${(r.category_slugs || []).includes(c.slug) ? 'on' : ''}" data-v="${esc(c.slug)}">${esc(c.name)}</span>`).join('') || '<span class="muted small">Aucune catégorie.</span>'}</div>`)}
        <div class="section-title">Commission ambassadeur (facultatif)</div>
        <div class="row">${field('Bénéficiaire', inp('beneficiary_name', r.beneficiary_name))}${field('Contact', inp('beneficiary_contact', r.beneficiary_contact))}</div>
        <div class="row">${field('Type de commission', sel('commission_type', r.commission_type || '', [['', 'Aucune'], ['percent', 'Pourcentage'], ['fixed', 'Montant fixe']]))}${field('Valeur', num('commission_value', r.commission_value, 'min="0" step="0.01"'), 'Calculée sur les articles après réduction, hors livraison.')}</div>
        ${sw('is_active', r.is_active !== false, 'Code actif')}`;
      },
      toBody: (b, d) => ({ ...b, code: String(b.code).toUpperCase(), starts_at: b.starts_at ? new Date(b.starts_at).toISOString() : null, expires_at: b.expires_at ? new Date(b.expires_at).toISOString() : null,
        product_ids: $$('#pchips .chip.on', d).map(c => c.dataset.v), category_slugs: $$('#cchips .chip.on', d).map(c => c.dataset.v), commission_type: b.commission_type || null, commission_value: b.commission_type ? b.commission_value : null })
    });
    wrap.addEventListener('click', async e => {
      const b = e.target.closest('[data-use]'); if (!b) return;
      const d = drawer('Utilisations du code', loadingHtml());
      try {
        const u = await api(`promos/${b.dataset.use}/usage`);
        d.querySelector('.body').innerHTML = u.redemptions.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Commande</th><th>Client</th><th class="num">Réduction</th><th>Statut</th></tr></thead><tbody>${u.redemptions.map(x => `<tr><td>${fdate(x.created_at)}</td><td>${esc(x.mgr_orders?.order_number)}</td><td>${esc(x.mgr_orders?.customer_name)}</td><td class="num">${money(x.discount_amount)}</td><td>${badge(x.mgr_orders?.status, STATUS[x.mgr_orders?.status] || '')}</td></tr>`).join('')}</tbody></table></div><p class="muted small">${u.redemptions.length} utilisation(s) · ${u.commissions.length} commission(s)</p>` : empty('Jamais utilisé', 'Aucune commande n’a encore utilisé ce code.', 'promos');
      } catch (er) { d.querySelector('.body').innerHTML = errorBox(er); }
    });
    return page;
  };

  // ---------------------------------------------------------------- G. Étiquettes
  const labelPv = r => `<span class="label-pv" style="${r.style === 'outline' ? `border:1px solid ${esc(r.bg_color)};color:${esc(r.bg_color)}` : r.style === 'gold' ? 'background:linear-gradient(120deg,#f3e3b8,#c9a25f,#96773c);color:#201a10' : `background:${esc(r.bg_color)};color:${esc(r.fg_color)}`}">${esc(r.text)}</span>`;
  VIEWS.labels = el => crudPage(el, {
    resource: 'labels', title: 'Étiquettes', sub: 'Badges affichés sur les cartes produits du site', newLabel: 'Nouvelle étiquette', order: true,
    emptyText: 'Créez des étiquettes comme « Nouveau », « Best-seller » ou « Édition limitée », puis associez-les aux produits.',
    columns: [{ label: 'Aperçu', html: labelPv }, { label: 'Nom', html: r => esc(r.name) }, { label: 'Style', html: r => ({ solid: 'Plein', outline: 'Contour', gold: 'Doré', minimal: 'Minimal' }[r.style]) }, { label: 'État', html: r => r.is_active ? badge('ok', 'Active') : badge('off', 'Inactive') }],
    form: r => `${field('Nom interne', inp('name', r.name, 'required maxlength="60"'))}${field('Texte affiché', inp('text', r.text, 'required maxlength="40"'))}${field('Style', sel('style', r.style || 'solid', [['solid', 'Plein'], ['outline', 'Contour'], ['gold', 'Doré'], ['minimal', 'Minimal']]))}
      <div class="row">${field('Couleur de fond', `<div class="color-field"><input type="color" name="bg_color" value="${esc(r.bg_color || '#17140f')}"></div>`)}${field('Couleur du texte', `<div class="color-field"><input type="color" name="fg_color" value="${esc(r.fg_color || '#f4efe4')}"></div>`)}</div>
      ${sw('is_active', r.is_active !== false, 'Active')}<div class="section-title">Aperçu</div><div id="lpv" style="background:#faf8f4;padding:30px;border-radius:8px"></div>`,
    afterSave: { mount: d => { const f = $('#cf', d); const up = () => { const b = formData(f); $('#lpv', d).innerHTML = labelPv({ ...b, bg_color: b.bg_color, fg_color: b.fg_color, text: b.text || 'Aperçu' }); }; f.oninput = up; up(); } },
    toBody: b => b
  });

  // ---------------------------------------------------------------- H. Sections
  const TPL = [
    ['hero', 'Section Hero', 'Grande image plein écran avec titre, texte et bouton.', ['eyebrow', 'heading', 'text', 'image_url', 'button', 'align']],
    ['slider', 'Slider', 'Diaporama de grandes images avec messages et boutons.', ['slides']],
    ['carousel', 'Carrousel de produits', 'Défilement horizontal de produits choisis.', ['eyebrow', 'heading', 'text', 'products']],
    ['banner', 'Bannière', 'Bandeau promotionnel avec appel à l’action.', ['eyebrow', 'heading', 'text', 'button', 'bg']],
    ['product-grid', 'Grille de produits', 'Sélection de produits en grille.', ['eyebrow', 'heading', 'text', 'products', 'columns']],
    ['categories', 'Catégories', 'Mise en avant des catégories avec images.', ['heading', 'categories']],
    ['popular', 'Produits populaires', 'Vos meilleures ventes mises en avant.', ['eyebrow', 'heading', 'text', 'products', 'columns']],
    ['new-arrivals', 'Nouveautés', 'Les dernières arrivées de la boutique.', ['eyebrow', 'heading', 'text', 'products', 'columns']],
    ['promotions', 'Promotions', 'Sélection de produits en promotion, fond sombre.', ['eyebrow', 'heading', 'text', 'products', 'columns']],
    ['featured-collection', 'Collection mise en avant', 'Une collection éditorialisée.', ['eyebrow', 'heading', 'text', 'products', 'columns']],
    ['text-image', 'Texte et image', 'Bloc en deux colonnes, image à gauche ou à droite.', ['eyebrow', 'heading', 'text', 'image_url', 'image_side', 'button']],
    ['editorial', 'Section éditoriale', 'Texte long avec citation, pour raconter la maison.', ['eyebrow', 'heading', 'text', 'quote']],
    ['custom', 'Section personnalisée (code)', 'HTML et CSS libres, affichés dans un cadre isolé et sécurisé.', ['code']]
  ];
  const thumb = t => {
    const g = '#c9a96e', l = '#3a362f', d = '#1d1b17';
    const m = {
      hero: `<rect width="160" height="90" fill="${d}"/><rect x="14" y="48" width="70" height="8" fill="${g}"/><rect x="14" y="60" width="50" height="4" fill="${l}"/><rect x="14" y="70" width="26" height="8" fill="${g}" opacity=".6"/>`,
      slider: `<rect width="160" height="90" fill="${d}"/><rect x="14" y="54" width="60" height="7" fill="${g}"/><circle cx="72" cy="82" r="2" fill="${g}"/><circle cx="80" cy="82" r="2" fill="${l}"/><circle cx="88" cy="82" r="2" fill="${l}"/><path d="M8 45l-4-4 4-4M152 37l4 4-4 4" stroke="${g}" fill="none"/>`,
      banner: `<rect width="160" height="90" fill="#0e0d0b"/><rect x="8" y="28" width="144" height="34" fill="${d}"/><rect x="16" y="38" width="60" height="6" fill="${g}"/><rect x="118" y="38" width="26" height="12" fill="${g}" opacity=".7"/>`,
      'text-image': `<rect width="160" height="90" fill="#0e0d0b"/><rect x="10" y="12" width="64" height="66" fill="${l}"/><rect x="86" y="30" width="56" height="6" fill="${g}"/><rect x="86" y="42" width="50" height="3" fill="${l}"/><rect x="86" y="48" width="44" height="3" fill="${l}"/>`,
      editorial: `<rect width="160" height="90" fill="#0e0d0b"/><rect x="40" y="16" width="80" height="7" fill="${g}"/>${[30, 36, 42].map(y => `<rect x="34" y="${y}" width="92" height="3" fill="${l}"/>`).join('')}<rect x="40" y="54" width="2" height="18" fill="${g}"/><rect x="46" y="58" width="64" height="4" fill="${l}"/>`,
      categories: `<rect width="160" height="90" fill="#0e0d0b"/><rect x="12" y="10" width="50" height="5" fill="${g}"/>${[12, 49, 86, 123].map(x => `<rect x="${x}" y="22" width="30" height="46" fill="${l}"/><rect x="${x}" y="72" width="20" height="3" fill="${g}" opacity=".6"/>`).join('')}`,
      custom: `<rect width="160" height="90" fill="#0e0d0b"/><text x="80" y="54" text-anchor="middle" fill="${g}" font-family="monospace" font-size="22">&lt;/&gt;</text>`
    };
    const grid = (cols, dark) => `<rect width="160" height="90" fill="${dark ? d : '#0e0d0b'}"/><rect x="12" y="10" width="56" height="5" fill="${g}"/>${Array.from({ length: cols }, (_, i) => { const w = (136 - (cols - 1) * 6) / cols, x = 12 + i * (w + 6); return `<rect x="${x}" y="22" width="${w}" height="48" fill="${l}"/><rect x="${x}" y="74" width="${w * .6}" height="3" fill="${g}" opacity=".6"/>`; }).join('')}`;
    const svg = m[t] || (t === 'carousel' ? grid(4) + `<path d="M152 41l4 4-4 4" stroke="${g}" fill="none"/>` : grid(t === 'featured-collection' ? 3 : 4, t === 'promotions'));
    return `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${svg}</svg>`;
  };
  const PLACEMENTS = [['home_top', 'Accueil — tout en haut'], ['home_after_hero', 'Accueil — après la bannière principale'], ['home_bottom', 'Accueil — en bas'], ['shop_top', 'Boutique — en haut']];

  VIEWS.sections = async (el, sub) => {
    const tab = sub === 'library' ? 'library' : 'mine';
    header('Sections', 'Structure visuelle du site public');
    el.innerHTML = `<div class="tabs"><button class="${tab === 'mine' ? 'on' : ''}" onclick="location.hash='#/sections'">Mes sections</button><button class="${tab === 'library' ? 'on' : ''}" onclick="location.hash='#/sections/library'">Bibliothèque</button></div><div id="sb">${loadingHtml()}</div>`;
    const box = $('#sb');
    let sections = await api('sections');
    if (tab === 'library') {
      box.innerHTML = `<div class="lib">${TPL.map(([k, n, d]) => `<div class="tpl"><div class="pv">${thumb(k)}</div><div class="meta"><h4>${esc(n)}</h4><p>${esc(d)}</p><div style="display:flex;gap:8px"><button class="btn btn-sm" data-prev="${k}">${icon('eye')} Aperçu</button><button class="btn btn-sm btn-primary" data-add="${k}">${icon('plus')} Ajouter au site</button></div></div></div>`).join('')}</div>`;
      $$('[data-prev]', box).forEach(b => b.onclick = () => { const t = TPL.find(x => x[0] === b.dataset.prev); const d = drawer('Aperçu — ' + t[1], `<iframe class="preview-frame" style="height:520px" sandbox="" srcdoc="${esc(previewDoc({ template: t[0], title: t[1], settings: demoSettings(t[0]), custom_html: '<div style="padding:60px;text-align:center;font-family:serif;font-size:28px">Votre HTML ici</div>' }))}"></iframe><p class="muted small">Aperçu avec un contenu d’exemple.</p>`); });
      $$('[data-add]', box).forEach(b => b.onclick = async () => {
        const t = TPL.find(x => x[0] === b.dataset.add);
        await busy(b, async () => { try { const s = await api('sections', { method: 'POST', body: { template: t[0], title: t[1], settings: demoSettings(t[0]), placement: 'home_after_hero', position: sections.length, is_active: false, custom_html: t[0] === 'custom' ? '<div class="bloc">\n  <h2>Titre</h2>\n  <p>Votre contenu.</p>\n</div>' : null, custom_css: t[0] === 'custom' ? '.bloc{padding:60px 20px;text-align:center;font-family:Georgia,serif}' : null } }); toast('Section ajoutée en brouillon. Personnalisez-la puis publiez-la.'); state.openSection = s.id; location.hash = '#/sections'; } catch (e) { fail(e); } });
      });
      return;
    }
    const drawMine = () => {
      if (!sections.length) { box.innerHTML = `<div class="card">${empty('Aucune section', 'Ajoutez des sections prêtes à l’emploi depuis la Bibliothèque.', 'sections')}<div style="text-align:center"><a class="btn btn-primary" href="#/sections/library">Ouvrir la bibliothèque</a></div></div>`; return; }
      box.innerHTML = PLACEMENTS.map(([pk, pl]) => { const list = sections.filter(s => s.placement === pk).sort((a, b) => a.position - b.position); return list.length ? `<div class="section-title">${esc(pl)}</div><div class="card" style="padding:0">${list.map((s, i) => `<div class="sec-row"><div class="pv">${thumb(s.template)}</div><div style="flex:1;min-width:0"><div>${esc(s.title)}</div><div class="small muted">${esc(TPL.find(t => t[0] === s.template)?.[1] || s.template)} · ${s.is_published ? `publiée v${s.version}${s.published_at ? ' le ' + fday(s.published_at) : ''}` : 'jamais publiée'}${s.is_published && new Date(s.updated_at) > new Date(s.published_at) ? ' · <span style="color:var(--warn)">modifications non publiées</span>' : ''}</div></div>
        <div>${s.is_active && s.is_published ? badge('ok', 'En ligne') : s.is_active ? badge('pending', 'À publier') : badge('off', 'Masquée')}</div>
        <div style="white-space:nowrap"><button class="icon-btn" data-mv="-1" data-id="${s.id}" ${i === 0 ? 'disabled' : ''} title="Monter">${icon('up')}</button><button class="icon-btn" data-mv="1" data-id="${s.id}" ${i === list.length - 1 ? 'disabled' : ''} title="Descendre">${icon('down')}</button><button class="icon-btn" data-tg="${s.id}" title="${s.is_active ? 'Masquer' : 'Réactiver'}">${icon(s.is_active ? 'eyeoff' : 'eye')}</button><button class="icon-btn" data-ed="${s.id}" title="Modifier">${icon('edit')}</button><button class="icon-btn" data-rm="${s.id}" title="Supprimer">${icon('trash')}</button></div></div>`).join('')}</div>` : ''; }).join('');
      $$('[data-ed]', box).forEach(b => b.onclick = () => editSection(sections.find(s => s.id === b.dataset.ed)));
      $$('[data-tg]', box).forEach(b => b.onclick = async () => { const s = sections.find(x => x.id === b.dataset.tg); try { const r = await api('sections/' + s.id, { method: 'PATCH', body: { is_active: !s.is_active } }); Object.assign(s, r); drawMine(); toast(r.is_active ? (r.is_published ? 'Section réactivée sur le site.' : 'Section activée : publiez-la pour l’afficher.') : 'Section masquée du site.'); } catch (e) { fail(e); } });
      $$('[data-rm]', box).forEach(b => b.onclick = async () => { const s = sections.find(x => x.id === b.dataset.rm); if (!await confirmBox(`Supprimer « ${s.title} » ?`, 'La section et son historique de versions seront supprimés. Pour la retirer temporairement, masquez-la plutôt.', { ok: 'Supprimer' })) return; try { await api('sections/' + s.id, { method: 'DELETE' }); sections = sections.filter(x => x.id !== s.id); drawMine(); toast('Section supprimée.'); } catch (e) { fail(e); } });
      $$('[data-mv]', box).forEach(b => b.onclick = async () => { const s = sections.find(x => x.id === b.dataset.id); const list = sections.filter(x => x.placement === s.placement).sort((a, c) => a.position - c.position); const i = list.indexOf(s), j = i + Number(b.dataset.mv); [list[i], list[j]] = [list[j], list[i]]; try { await api('sections/reorder', { method: 'POST', body: { ids: list.map(x => x.id) } }); list.forEach((x, k) => x.position = k); drawMine(); toast('Ordre enregistré.'); } catch (e) { fail(e); } });
    };
    const editSection = async (s) => {
      const t = TPL.find(x => x[0] === s.template) || [s.template, s.template, '', []];
      const fields = t[3];
      const st = s.settings || {};
      const products = fields.includes('products') ? await api('products').catch(() => []) : [];
      const cats = fields.includes('categories') ? await api('categories').catch(() => []) : [];
      const btnF = o => `<div class="row">${field('Texte du bouton', `<input type="text" data-s="button_text" value="${esc(o.button_text || '')}">`)}${field('Lien du bouton', `<input type="text" data-s="button_link" value="${esc(o.button_link || '')}" placeholder="#/shop ou https://…">`)}</div>`;
      const parts = {
        eyebrow: () => field('Sur-titre', `<input type="text" data-s="eyebrow" value="${esc(st.eyebrow || '')}">`),
        heading: () => field('Titre affiché', `<input type="text" data-s="heading" value="${esc(st.heading || '')}">`),
        text: () => field('Texte', `<textarea data-s="text">${esc(st.text || '')}</textarea>`, 'Laissez une ligne vide pour créer un nouveau paragraphe.'),
        image_url: () => field('Image (URL https)', `<input type="url" data-s="image_url" value="${esc(st.image_url || '')}">`),
        button: () => btnF(st),
        align: () => field('Alignement', `<select data-s="align">${[['left', 'Gauche'], ['center', 'Centré']].map(([v, l]) => `<option value="${v}" ${st.align === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`),
        image_side: () => field('Position de l’image', `<select data-s="image_side">${[['left', 'À gauche'], ['right', 'À droite']].map(([v, l]) => `<option value="${v}" ${st.image_side === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`),
        bg: () => field('Couleur de fond', `<div class="color-field"><input type="color" data-s="bg" value="${esc(st.bg || '#17140f')}"></div>`),
        quote: () => field('Citation', `<input type="text" data-s="quote" value="${esc(st.quote || '')}">`),
        columns: () => field('Colonnes', `<select data-s="columns">${[2, 3, 4].map(n => `<option ${Number(st.columns || 4) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`),
        products: () => field('Produits affichés', `<div class="chips" id="spc" style="max-height:180px;overflow:auto">${products.filter(p => p.published !== false).map(p => `<span class="chip ${(st.product_slugs || []).includes(p.slug) ? 'on' : ''}" data-v="${esc(p.slug)}">${esc(p.name)}</span>`).join('')}</div>`, 'Dans l’ordre de sélection.'),
        categories: () => field('Catégories', `<div class="chips" id="scc">${cats.map(c => `<span class="chip ${(st.category_slugs || []).includes(c.slug) ? 'on' : ''}" data-v="${esc(c.slug)}">${esc(c.name)}</span>`).join('') || '<span class="muted small">Aucune catégorie active.</span>'}</div>`, 'Aucune sélection = toutes les catégories actives.'),
        slides: () => `<div id="slides"></div><button type="button" class="btn btn-sm" id="addSl">${icon('plus')} Ajouter une diapositive</button>`,
        code: () => `${field('HTML', `<textarea class="code" id="chtml" spellcheck="false">${esc(s.custom_html || '')}</textarea>`, 'Les scripts, iframes, formulaires et attributs « on… » sont supprimés à l’enregistrement.')}${field('CSS', `<textarea class="code" id="ccss" spellcheck="false" style="min-height:140px">${esc(s.custom_css || '')}</textarea>`)}${field('Hauteur d’affichage (px)', `<input type="number" data-s="height" min="80" max="2000" value="${st.height || 420}">`)}`
      };
      const d = drawer('Modifier la section', `<form id="sf"><div class="row">${field('Titre (interne)', inp('title', s.title, 'required maxlength="160"'))}${field('Emplacement', sel('placement', s.placement, PLACEMENTS))}</div>${fields.map(f => parts[f] ? parts[f]() : '').join('')}</form>
        <div class="section-title">Prévisualisation</div><iframe id="spv" class="preview-frame" style="height:420px" sandbox="" title="Prévisualisation"></iframe><div id="vers"></div>`,
        `<button class="btn" id="verB">Versions</button>${s.is_published ? '<button class="btn" id="unpub">Retirer du site</button>' : ''}<button class="btn" id="saveS">Enregistrer le brouillon</button><button class="btn btn-primary" id="pubS">Enregistrer et publier</button>`);
      $$('.chips', d).forEach(c => c.onclick = e => { const ch = e.target.closest('.chip'); if (!ch) return; ch.classList.toggle('on'); c.dataset.order = JSON.stringify([...JSON.parse(c.dataset.order || JSON.stringify($$('.chip.on', c).map(x => x.dataset.v))).filter(v => v !== ch.dataset.v), ...(ch.classList.contains('on') ? [ch.dataset.v] : [])]); refresh(); });
      const slidesBox = $('#slides', d);
      const addSlide = (sl = {}) => { const r = document.createElement('div'); r.className = 'card'; r.style.marginBottom = '10px'; r.innerHTML = `${field('Image (URL https)', `<input type="url" data-k="image_url" value="${esc(sl.image_url || '')}">`)}${field('Titre', `<input type="text" data-k="heading" value="${esc(sl.heading || '')}">`)}${field('Texte', `<textarea data-k="text" style="min-height:60px">${esc(sl.text || '')}</textarea>`)}<div class="row">${field('Bouton', `<input type="text" data-k="button_text" value="${esc(sl.button_text || '')}">`)}${field('Lien', `<input type="text" data-k="button_link" value="${esc(sl.button_link || '')}">`)}</div><button type="button" class="btn btn-sm btn-danger">Retirer</button>`; r.querySelector('.btn-danger').onclick = () => { r.remove(); refresh(); }; slidesBox.appendChild(r); };
      if (slidesBox) { (st.slides || []).forEach(addSlide); $('#addSl', d).onclick = () => { addSlide(); refresh(); }; }
      const collect = () => {
        const settings = { ...st };
        $$('[data-s]', d).forEach(i => settings[i.dataset.s] = i.type === 'number' ? Number(i.value) : i.value);
        const ord = c => c ? (c.dataset.order ? JSON.parse(c.dataset.order) : $$('.chip.on', c).map(x => x.dataset.v)) : undefined;
        if ($('#spc', d)) settings.product_slugs = ord($('#spc', d));
        if ($('#scc', d)) settings.category_slugs = ord($('#scc', d));
        if (slidesBox) settings.slides = $$('.card', slidesBox).map(r => Object.fromEntries($$('[data-k]', r).map(i => [i.dataset.k, i.value])));
        const f = formData($('#sf', d));
        return { title: f.title, placement: f.placement, settings, custom_html: $('#chtml', d)?.value ?? s.custom_html, custom_css: $('#ccss', d)?.value ?? s.custom_css };
      };
      const productsMap = Object.fromEntries(products.map(p => [p.slug, { slug: p.slug, name: p.name, price: p.price, old_price: p.old_price, image: p.cover }]));
      let tm; const refresh = () => { clearTimeout(tm); tm = setTimeout(() => { $('#spv', d).srcdoc = previewDoc({ template: s.template, ...collect() }, { products: productsMap, categories: cats }); }, 250); };
      $('#sf', d).addEventListener('input', refresh); refresh();
      const save = async (publish, btn) => busy(btn, async () => {
        try { const r = await api('sections/' + s.id, { method: 'PATCH', body: collect() }); Object.assign(s, r);
          if (publish) { if (!s.is_active) await api('sections/' + s.id, { method: 'PATCH', body: { is_active: true } }); const p = await api(`sections/${s.id}/publish`, { method: 'POST', body: { publish: true } }); toast(`Section publiée (version ${p.version}).`); } else toast('Brouillon enregistré. Publiez pour mettre en ligne.');
          sections = await api('sections'); closeDrawer(); drawMine(); } catch (e) { fail(e); }
      });
      $('#saveS', d).onclick = e => save(false, e.currentTarget);
      $('#pubS', d).onclick = async e => { const b = e.currentTarget; if (await confirmBox('Publier cette section ?', 'Elle sera visible immédiatement sur le site public à l’emplacement choisi.', { danger: false, ok: 'Publier' })) save(true, b); };
      $('#unpub', d)?.addEventListener('click', async e => { if (!await confirmBox('Retirer du site ?', 'La section restera dans vos brouillons.', { ok: 'Retirer' })) return; await busy(e.currentTarget, async () => { try { await api(`sections/${s.id}/publish`, { method: 'POST', body: { publish: false } }); sections = await api('sections'); closeDrawer(); drawMine(); toast('Section retirée du site.'); } catch (er) { fail(er); } }); });
      $('#verB', d).onclick = async () => { try { const v = await api(`sections/${s.id}/versions`); $('#vers', d).innerHTML = `<div class="section-title">Versions publiées</div>` + (v.length ? `<ul class="feed">${v.map(x => `<li><span>Version ${x.version}</span><button class="btn btn-sm" data-rv="${x.version}" type="button">Restaurer dans le brouillon</button><time>${fdate(x.created_at)}</time></li>`).join('')}</ul>` : '<p class="muted">Aucune version publiée.</p>'); $$('[data-rv]', d).forEach(b => b.onclick = async () => { const snap = v.find(x => x.version === Number(b.dataset.rv)).snapshot; if (!await confirmBox('Restaurer cette version ?', 'Le brouillon actuel sera remplacé. Publiez ensuite pour la remettre en ligne.', { danger: false, ok: 'Restaurer' })) return; try { await api('sections/' + s.id, { method: 'PATCH', body: { title: snap.title, settings: snap.settings, custom_html: snap.custom_html, custom_css: snap.custom_css } }); sections = await api('sections'); closeDrawer(); editSection(sections.find(x => x.id === s.id)); toast('Version restaurée dans le brouillon.'); } catch (e) { fail(e); } }); } catch (e) { fail(e); } };
    };
    drawMine();
    if (state.openSection) { const target = sections.find(x => x.id === state.openSection); state.openSection = null; if (target) editSection(target); }
  };
  function demoSettings(t) {
    return {
      hero: { eyebrow: 'Collection', heading: 'L’exigence comme signature', text: 'Une sélection de pièces d’exception.', button_text: 'Découvrir', button_link: '#/shop', align: 'left' },
      slider: { slides: [{ heading: 'Nouvelle collection', text: 'Disponible maintenant.', button_text: 'Voir', button_link: '#/shop' }] },
      banner: { heading: 'Livraison offerte à Dakar', text: 'Pour toute commande ce week-end.', button_text: 'J’en profite', button_link: '#/shop' },
      'text-image': { heading: 'Le savoir-faire', text: 'Chaque pièce est sélectionnée avec soin.', image_side: 'left' },
      editorial: { eyebrow: 'La maison', heading: 'Notre histoire', text: 'Racontez ici l’histoire de 221 LUXURY.', quote: 'Le luxe est une exigence.' },
      categories: { heading: 'Nos univers' },
      custom: { height: 420 }
    }[t] || { heading: 'Sélection', columns: 4, product_slugs: [] };
  }
  function previewDoc(section, ctx = {}) {
    const S = window.LUX221Sections;
    const html = S ? S.render(section, ctx) : '<p>Moteur de rendu indisponible.</p>';
    return `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Jost:wght@300;400;500&display=swap" rel="stylesheet"><style>:root{--ink:#17140f;--paper:#faf8f4;--paper-2:#fff;--stone:#ece8e0;--gold-1:#e9d29c;--gold-2:#c9a25f;--gold-3:#96773c;--gold-grad:linear-gradient(120deg,#f3e3b8,#c9a25f 35%,#96773c 65%,#e9d29c);--text-on-dark:#f4efe4;--text-on-dark-dim:#bdb6a8;--text-on-light:#211d17;--text-on-light-dim:#6b6459;--font-display:'Cormorant Garamond',serif;--font-sans:Jost,sans-serif}body{margin:0;background:var(--paper)}.btn{display:inline-block;padding:.9rem 1.6rem;text-decoration:none;font-size:.75rem;letter-spacing:.2em;text-transform:uppercase}.btn-solid{background:var(--gold-grad);color:#201a10}${S ? S.css : ''}</style></head><body>${html}</body></html>`;
  }

  // ---------------------------------------------------------------- I. Couleurs et personnalisation
  const THEME_FIELDS = {
    public: [['primary', 'Couleur principale (or)', '#c9a25f'], ['secondary', 'Couleur secondaire', '#e9d29c'], ['highlight', 'Mise en avant', '#96773c'], ['button_bg', 'Fond des boutons', '#c9a25f'], ['button_text', 'Texte des boutons', '#201a10'], ['text', 'Texte principal', '#211d17'], ['text_muted', 'Texte secondaire', '#6b6459'], ['background', 'Arrière-plan', '#faf8f4'], ['background_alt', 'Arrière-plan alterné', '#f1e6d2'], ['card', 'Cartes', '#ffffff'], ['border', 'Bordures', '#ddd7cb']],
    manager: [['primary', 'Couleur principale', '#c9a96e'], ['secondary', 'Couleur secondaire', '#e8c87a'], ['background', 'Fond général', '#0b0a09'], ['surface', 'Surfaces', '#131210'], ['nav', 'Navigation', '#0f0e0c'], ['nav_text', 'Texte de navigation', '#b8b0a4'], ['button_bg', 'Boutons', '#c9a96e'], ['button_text', 'Texte des boutons', '#17140f'], ['card', 'Cartes', '#191714'], ['active', 'Élément actif', '#c9a96e'], ['text', 'Texte', '#f0ece4'], ['text_muted', 'Texte secondaire', '#8f877b']]
  };
  const PRESETS = {
    public: { 'Champagne (actuel)': {}, 'Ivoire et noir': { primary: '#b08d57', secondary: '#d9c39a', highlight: '#7a5f35', button_bg: '#17140f', button_text: '#f4efe4', background: '#fbfaf7', background_alt: '#efebe3' }, 'Rose poudré': { primary: '#b9877a', secondary: '#e8cfc6', highlight: '#8a5a4f', button_bg: '#b9877a', button_text: '#ffffff', background: '#fbf7f5', background_alt: '#f3e6e1' }, 'Émeraude': { primary: '#2f6b55', secondary: '#c9b27c', highlight: '#1f4a3b', button_bg: '#2f6b55', button_text: '#ffffff', background: '#f8f8f4', background_alt: '#e7ece6' } },
    manager: { 'Noir et or (actuel)': {}, 'Graphite': { background: '#121417', surface: '#181b1f', card: '#1e2227', nav: '#0e1013', primary: '#d4b27a', active: '#d4b27a', button_bg: '#d4b27a' }, 'Clair': { background: '#f6f4ef', surface: '#ffffff', card: '#ffffff', nav: '#17140f', nav_text: '#cfc6b6', text: '#1d1a15', text_muted: '#6b6459', primary: '#96773c', active: '#e9d29c', button_bg: '#17140f', button_text: '#f4efe4' } }
  };
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  VIEWS.theme = async (el, sub) => {
    const scope = sub === 'manager' ? 'manager' : 'public';
    header('Couleurs et personnalisation', 'Le site public et le gestionnaire se personnalisent séparément');
    const saved = await api('theme');
    const defs = THEME_FIELDS[scope];
    let tokens = { ...Object.fromEntries(defs.map(([k, , dft]) => [k, dft])), ...(saved[scope] || {}) };
    el.innerHTML = `<div class="tabs"><button class="${scope === 'public' ? 'on' : ''}" onclick="location.hash='#/theme'">Site public</button><button class="${scope === 'manager' ? 'on' : ''}" onclick="location.hash='#/theme/manager'">Gestionnaire</button></div>
      <div class="grid g-2"><div class="card"><div class="card-head"><h2>Palette</h2></div><div class="chips" id="presets" style="margin-bottom:18px">${Object.keys(PRESETS[scope]).map(n => `<span class="chip" data-p="${esc(n)}">${esc(n)}</span>`).join('')}</div><form id="tform">${defs.map(([k, l]) => `<div class="field"><label>${esc(l)}</label><div class="color-field"><input type="color" name="${k}" value="${esc(tokens[k])}"><input type="text" data-hex="${k}" value="${esc(tokens[k])}" maxlength="7" style="max-width:120px;font-family:monospace"></div></div>`).join('')}</form><div id="cwarn"></div></div>
      <div class="card"><div class="card-head"><h2>Aperçu immédiat</h2></div><div id="tpv"></div></div></div>`;
    $('#actions').innerHTML = `<button class="btn" id="resetT">Réinitialiser</button><button class="btn btn-primary" id="saveT">Enregistrer</button>`;
    const form = $('#tform');
    const pv = () => {
      const t = tokens;
      if (scope === 'public') $('#tpv').innerHTML = `<div class="theme-preview" style="background:${t.background};color:${t.text};font-family:Jost,sans-serif"><div style="padding:14px 18px;border-bottom:1px solid ${t.border};display:flex;justify-content:space-between;font-family:'Cormorant Garamond',serif;letter-spacing:.3em">221 LUXURY<span style="font-family:Jost;letter-spacing:0;font-size:12px;color:${t.text_muted}">Boutique · Panier</span></div><div style="padding:26px 18px;background:${t.background_alt}"><div style="font-size:10px;letter-spacing:.3em;color:${t.highlight}">NOUVELLE COLLECTION</div><div style="font-family:'Cormorant Garamond',serif;font-size:30px;margin:6px 0">L’exigence comme signature</div><span style="display:inline-block;background:${t.button_bg};color:${t.button_text};padding:10px 18px;font-size:11px;letter-spacing:.2em">DÉCOUVRIR</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:18px">${[1, 2].map(() => `<div style="background:${t.card};border:1px solid ${t.border};padding:10px"><div style="aspect-ratio:1;background:${t.background_alt}"></div><div style="font-family:'Cormorant Garamond',serif;font-size:18px;margin-top:8px">Chaîne Cubaine</div><div style="color:${t.primary}">45 000 FCFA</div><div style="color:${t.text_muted};font-size:12px">Or 18 carats</div></div>`).join('')}</div></div>`;
      else { applyTokens(t); $('#tpv').innerHTML = `<div class="theme-preview" style="display:grid;grid-template-columns:110px 1fr;min-height:260px;background:${t.background}"><div style="background:${t.nav};padding:14px 10px;color:${t.nav_text};font-size:12px"><div style="color:${t.text};letter-spacing:.2em;margin-bottom:14px">221</div><div style="color:${t.active};margin-bottom:8px">● Vue d’ensemble</div><div style="margin-bottom:8px">Commandes</div><div>Produits</div></div><div style="padding:16px;background:${t.surface}"><div style="background:${t.card};border:1px solid rgba(255,255,255,.08);padding:14px;border-radius:8px;color:${t.text}"><div style="font-size:11px;color:${t.text_muted}">CHIFFRE D’AFFAIRES</div><div style="font-family:'Cormorant Garamond',serif;font-size:28px;color:${t.primary}">1 250 000 FCFA</div></div><span style="display:inline-block;margin-top:14px;background:${t.button_bg};color:${t.button_text};padding:8px 14px;border-radius:6px;font-size:12px">Bouton</span></div></div><p class="muted small">L’aperçu est appliqué en direct à ce gestionnaire ; il ne sera conservé qu’après enregistrement.</p>`; }
      const pairs = scope === 'public' ? [['text', 'background', 'Texte / arrière-plan'], ['button_text', 'button_bg', 'Texte / boutons'], ['text_muted', 'background', 'Texte secondaire / arrière-plan']] : [['text', 'background', 'Texte / fond'], ['button_text', 'button_bg', 'Texte / boutons'], ['nav_text', 'nav', 'Navigation']];
      const weak = pairs.filter(([a, b]) => contrast(t[a], t[b]) < 4.5);
      $('#cwarn').innerHTML = weak.length ? `<div class="blocked">${icon('alert')}<div><h3>Lisibilité insuffisante</h3><p>${weak.map(w => `${w[2]} : contraste ${contrast(t[w[0]], t[w[1]]).toFixed(1)}:1 (4,5:1 recommandé)`).join('<br>')}</p></div></div>` : '';
    };
    form.oninput = e => { if (e.target.type === 'color') { tokens[e.target.name] = e.target.value; $(`[data-hex=${e.target.name}]`).value = e.target.value; } else if (e.target.dataset.hex && /^#[0-9a-f]{6}$/i.test(e.target.value)) { tokens[e.target.dataset.hex] = e.target.value.toLowerCase(); form.querySelector(`[name=${e.target.dataset.hex}]`).value = e.target.value; } pv(); };
    $('#presets').onclick = e => { const c = e.target.closest('[data-p]'); if (!c) return; tokens = { ...Object.fromEntries(defs.map(([k, , dft]) => [k, dft])), ...PRESETS[scope][c.dataset.p] }; defs.forEach(([k]) => { form.querySelector(`[name=${k}]`).value = tokens[k]; $(`[data-hex=${k}]`).value = tokens[k]; }); pv(); };
    $('#resetT').onclick = async () => { if (!await confirmBox('Réinitialiser les couleurs ?', `Les couleurs d’origine du ${scope === 'public' ? 'site public' : 'gestionnaire'} seront rétablies et enregistrées.`, { ok: 'Réinitialiser' })) return; try { await api('theme/' + scope, { method: 'PUT', body: { tokens: {} } }); if (scope === 'manager') applyTokens({}); toast('Couleurs d’origine rétablies.'); navigate(); } catch (e) { fail(e); } };
    $('#saveT').onclick = async e => busy(e.currentTarget, async () => { try { await api('theme/' + scope, { method: 'PUT', body: { tokens } }); toast(scope === 'public' ? 'Couleurs du site enregistrées : elles s’appliquent au prochain chargement du site.' : 'Couleurs du gestionnaire enregistrées.'); } catch (er) { fail(er); } });
    pv();
    window.addEventListener('hashchange', function restore() { window.removeEventListener('hashchange', restore); if (scope === 'manager') applyManagerTheme(); }, { once: true });
  };

  // ---------------------------------------------------------------- J. Paramètres
  const SETTINGS_TABS = [['security', 'Sécurité et sessions'], ['notifications', 'Notifications'], ['store', 'Informations de la boutique'], ['shipping', 'Livraison'], ['orders', 'Gestion des commandes'], ['stock', 'Réglages des stocks'], ['seo', 'Référencement SEO'], ['integrations', 'Intégrations'], ['general', 'Préférences générales']];
  VIEWS.settings = async (el, sub) => {
    const tab = SETTINGS_TABS.some(t => t[0] === sub) ? sub : 'security';
    header('Paramètres', SETTINGS_TABS.find(t => t[0] === tab)[1]);
    el.innerHTML = `<div class="settings-layout"><div class="card" style="padding:10px"><nav class="subnav">${SETTINGS_TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" onclick="location.hash='#/settings/${k}'">${esc(l)}</button>`).join('')}</nav></div><div id="sp">${loadingHtml()}</div></div>`;
    const box = $('#sp');
    try { await SETTINGS[tab](box); } catch (e) { box.innerHTML = errorBox(e); }
  };
  async function settingsForm(box, key, title, html, note) {
    const all = await api('settings');
    const v = all[key] || {};
    box.innerHTML = `<div class="card"><h2>${esc(title)}</h2><form id="stf">${html(v)}<button class="btn btn-primary" style="margin-top:8px">Enregistrer</button></form>${note ? `<p class="muted small" style="margin-top:14px">${note}</p>` : ''}</div>`;
    $('#stf').onsubmit = async e => { e.preventDefault(); const b = formData(e.target); await busy(e.submitter || e.target.querySelector('button'), async () => { try { await api('settings/' + key, { method: 'PUT', body: b }); toast('Réglages enregistrés.'); } catch (er) { fail(er); } }); };
  }
  async function supabaseCard(box) {
    const c = await api('security/supabase');
    const ok = c.database === 'ok';
    const st = ok ? badge('ok', 'Connectée') : c.database === 'SUPABASE_AUTH_FAILED' ? badge('failed', 'Identifiants refusés') : c.database === 'not_configured' ? badge('off', 'Non configurée') : badge('failed', esc(c.database));
    const d = c.credentials || {};
    box.insertAdjacentHTML('beforeend', `<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Connexion à la base Supabase</h2><div class="right">${st}</div></div>
      <dl class="dl"><dt>Compte serveur</dt><dd>${esc(d.email || '—')}</dd><dt>Mot de passe enregistré</dt><dd>${d.passwordPresent ? 'présent (jamais affiché)' : 'absent'}</dd>
      <dt>Installation complémentaire</dt><dd>${c.migration === 'installed' ? badge('ok', 'Installée') : c.migration === 'unknown' ? '<span class="muted">Non vérifiable sans connexion</span>' : badge('pending', esc(c.migration))}</dd>
      ${d.emailHadSpacesOrCaps || d.passwordHadTrailingNewline || d.passwordHasOuterSpaces || d.passwordLooksQuoted ? `<dt>Anomalies de saisie</dt><dd>${[d.emailHadSpacesOrCaps && 'e-mail avec espaces ou majuscules', d.passwordHadTrailingNewline && 'retour à la ligne final', d.passwordHasOuterSpaces && 'espaces autour du mot de passe', d.passwordLooksQuoted && 'mot de passe entre guillemets'].filter(Boolean).join(', ')}</dd>` : ''}</dl>
      ${ok ? '' : `<div class="section-title">Tester un mot de passe</div><p class="muted small">Le mot de passe saisi est envoyé une seule fois à Supabase pour vérification. Il n’est ni enregistré, ni journalisé, ni réaffiché. 5 essais maximum par 15 minutes.</p>
      <form id="sbt" autocomplete="off"><div class="row" style="grid-template-columns:1fr auto;align-items:end">${field('Mot de passe Supabase du compte ci-dessus', '<input type="password" name="password" required minlength="6" autocomplete="off">')}<button class="btn btn-primary" style="margin-bottom:14px">Tester</button></div></form><div id="sbtr"></div>
      <p class="muted small">Si le test est accepté, enregistrez ce même mot de passe dans Vercel → 221-luxury → Settings → Environment Variables → <code>MANAGER_SUPABASE_PASSWORD</code> (Preview), puis redéployez. Le gestionnaire ne peut pas modifier lui-même une variable Vercel : cela exigerait de lui confier un jeton d’administration Vercel.</p>`}</div>`);
    $('#sbt', box)?.addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      await busy(f.querySelector('button'), async () => {
        try { const r = await api('security/supabase-test', { method: 'POST', body: { password: f.password.value } }); f.reset();
          $('#sbtr', box).innerHTML = r.ok ? `<div class="blocked" style="border-color:rgba(111,174,127,.5);background:rgba(111,174,127,.06)">${icon('lock')}<div><h3>Mot de passe accepté par Supabase</h3><p>Enregistrez-le dans Vercel (MANAGER_SUPABASE_PASSWORD, Preview) puis redéployez.</p></div></div>` : `<div class="blocked">${icon('alert')}<div><h3>Mot de passe refusé</h3><p>Supabase répond « ${esc(r.reason)} ». Si vous l’avez oublié : Supabase → Authentication → Users → ce compte → Send password recovery.</p></div></div>`;
        } catch (er) { f.reset(); fail(er); }
      });
    });
  }
  const SETTINGS = {
    async security(box) {
      box.innerHTML = '';
      await supabaseCard(box);
      const rest = document.createElement('div'); box.appendChild(rest);
      try { await securityDetails(rest); } catch (e) { rest.innerHTML = errorBox(e); }
    },
    async integrations(box) {
      box.innerHTML = '';
      await supabaseCard(box);
      box.insertAdjacentHTML('beforeend', `<div class="card"><h2>Autres services</h2><dl class="dl"><dt>Envoi des e-mails</dt><dd>EmailJS (site public)</dd><dt>Hébergement</dt><dd>Vercel</dd><dt>Stockage des images</dt><dd>Supabase Storage — product-images</dd></dl></div>`);
    },
    general: box => settingsForm(box, 'general', 'Préférences générales', v => field('Éléments par page dans les listes', num('items_per_page', v.items_per_page || 50, 'min="10" max="200"')))
  };
  async function securityDetails(box) {
      const [sessions, attempts, events, all] = await Promise.all([api('security/sessions'), api('security/attempts'), api('activity?security=1&limit=60'), api('settings')]);
      const active = sessions.filter(s => s.active);
      const failed = attempts.filter(a => !a.success);
      box.innerHTML = `<div class="grid g-3"><div class="card kpi"><div class="label">Sessions actives</div><div class="value">${active.length}</div></div><div class="card kpi"><div class="label">Échecs (24 h)</div><div class="value">${failed.filter(a => Date.now() - new Date(a.created_at) < 864e5).length}</div></div><div class="card kpi"><div class="label">Expiration des sessions</div><div class="value" style="font-size:26px">${all.security?.session_ttl_hours || 12} h</div></div></div>
        <div class="card" style="margin-top:16px"><div class="card-head"><h2>Sessions</h2><div class="right"><button class="btn btn-sm" id="revOthers">Déconnecter les autres sessions</button><button class="btn btn-sm btn-danger" id="revAll">Déconnecter toutes les sessions</button></div></div>
        ${sessions.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Appareil</th><th>Navigateur</th><th>Connexion</th><th>Dernière activité</th><th>État</th><th></th></tr></thead><tbody>${sessions.map(s => `<tr><td>${esc(s.device || '—')}</td><td>${esc(s.browser || '—')}</td><td>${fdate(s.created_at)}</td><td>${ago(s.last_seen_at)}</td><td>${s.current ? badge('ok', 'Cette session') : s.active ? badge('confirmed', 'Active') : badge('off', s.revoked_at ? 'Fermée' : 'Expirée')}</td><td class="num">${s.active && !s.current ? `<button class="btn btn-sm" data-rev="${s.id}">Fermer</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune session enregistrée', '')}</div>
        <div class="grid g-2" style="margin-top:16px">
          <div class="card"><h2>Code d’accès</h2><p class="muted">Le code est vérifié uniquement par le serveur. Le renouveler ferme par défaut toutes les autres sessions.</p><form id="rot">${field('Code actuel', '<input type="password" name="currentCode" required autocomplete="off" style="font-family:monospace;letter-spacing:.15em">')}${sw('revokeOthers', true, 'Fermer les autres sessions')}<div style="margin-top:12px"><button class="btn btn-primary">Générer un nouveau code</button></div></form><div id="newCode"></div></div>
          <div class="card"><h2>Expiration des sessions</h2><form id="ttl">${field('Durée maximale d’une session (heures)', num('session_ttl_hours', all.security?.session_ttl_hours || 12, 'min="1" max="168" required'), 'S’applique aux prochaines connexions.')}<button class="btn btn-primary">Enregistrer</button></form></div>
        </div>
        <div class="grid g-2" style="margin-top:16px">
          <div class="card"><h2>Historique des connexions</h2>${attempts.length ? `<ul class="feed">${attempts.slice(0, 40).map(a => `<li>${a.success ? badge('ok', 'Réussie') : badge('failed', 'Refusée')}<span class="small">${esc(a.device || '')} · ${esc(a.browser || '')}</span><time>${fdate(a.created_at)}</time></li>`).join('')}</ul>` : empty('Aucune tentative', '')}</div>
          <div class="card"><h2>Événements de sécurité</h2>${events.length ? `<ul class="feed">${events.map(a => `<li><span>${esc(a.description)}</span><time>${fdate(a.created_at)}</time></li>`).join('')}</ul>` : empty('Aucun événement', '')}</div>
        </div>`;
      $$('[data-rev]', box).forEach(b => b.onclick = async () => { if (!await confirmBox('Fermer cette session ?', 'L’appareil concerné devra saisir à nouveau le code.', { ok: 'Fermer' })) return; try { await api('security/sessions', { method: 'POST', body: { id: b.dataset.rev } }); toast('Session fermée.'); navigate(); } catch (e) { fail(e); } });
      $('#revOthers').onclick = async () => { if (!await confirmBox('Déconnecter les autres sessions ?', 'Toutes les sessions sauf celle-ci seront fermées.', { ok: 'Déconnecter' })) return; try { await api('security/sessions', { method: 'POST', body: { all: true, keepCurrent: true } }); toast('Autres sessions fermées.'); navigate(); } catch (e) { fail(e); } };
      $('#revAll').onclick = async () => { if (!await confirmBox('Déconnecter toutes les sessions ?', 'Vous serez également déconnecté de cet appareil.', { ok: 'Tout déconnecter' })) return; try { await api('security/sessions', { method: 'POST', body: { all: true } }); state.authed = false; renderLogin('Toutes les sessions ont été fermées.'); } catch (e) { fail(e); } };
      $('#ttl').onsubmit = async e => { e.preventDefault(); try { await api('settings/security', { method: 'PUT', body: formData(e.target) }); toast('Durée enregistrée.'); } catch (er) { fail(er); } };
      $('#rot').onsubmit = async e => { e.preventDefault(); if (!await confirmBox('Renouveler le code d’accès ?', 'L’ancien code cessera immédiatement de fonctionner. Notez le nouveau code : il ne sera affiché qu’une seule fois.', { ok: 'Renouveler' })) return; await busy(e.submitter, async () => { try { const r = await api('security/rotate', { method: 'POST', body: formData(e.target) }); e.target.reset(); $('#newCode').innerHTML = `<div class="code-reveal">${esc(r.code)}</div><p class="muted small">Copiez ce code et conservez-le dans un endroit sûr (gestionnaire de mots de passe). Il ne sera plus jamais affiché.</p>`; } catch (er) { fail(er); } }); };
  }
  Object.assign(SETTINGS, {
    async notifications(box) {
      box.innerHTML = `<div class="card"><h2>Notifications des commandes</h2><dl class="dl"><dt>Envoi des e-mails</dt><dd>EmailJS (configuré dans le site public)</dd><dt>Adresse de réception</dt><dd>221luxury@gmail.com</dd><dt>Ordre de traitement</dt><dd>La commande est d’abord enregistrée en base, puis l’e-mail est envoyé. Le résultat de l’envoi est visible sur chaque commande.</dd></dl><p class="muted small" style="margin-top:14px">L’adresse de réception est définie dans le modèle EmailJS du site actuel. Elle n’est pas modifiable ici pour ne pas créer un réglage sans effet réel.</p></div>`;
    },
    store: box => settingsForm(box, 'store', 'Informations de la boutique', v => `${field('Nom commercial', inp('name', v.name || '221 LUXURY'))}<div class="row">${field('Téléphone', inp('phone', v.phone || '+221 77 846 21 57'))}${field('WhatsApp', inp('whatsapp', v.whatsapp))}</div>${field('E-mail', `<input type="email" name="email" value="${esc(v.email || '221luxury@gmail.com')}">`)}${field('Adresse', inp('address', v.address || 'Dakar, Sénégal'))}${field('Mentions légales (NINEA, RCCM…)', inp('legal', v.legal))}`, 'Ces informations figurent sur les factures.'),
    async shipping(box) {
      await settingsForm(box, 'shipping', 'Livraison', v => ['dakar', 'banlieue', 'pickup'].map(k => `<div class="row">${field('Libellé', inp(k + '_label', v[k + '_label']))}${field('Tarif (FCFA)', num(k + '_price', v[k + '_price'], 'min="0" step="1"'))}</div>`).join(''), 'Les tarifs sont appliqués par le serveur lors de l’enregistrement des commandes et affichés sur le site public.');
    },
    orders: box => settingsForm(box, 'orders', 'Gestion des commandes', v => field('Un panier est considéré abandonné après (minutes)', num('abandoned_after_minutes', v.abandoned_after_minutes || 60, 'min="15" max="10080"'))),
    stock: box => settingsForm(box, 'stock', 'Réglages des stocks', v => field('Seuil global de stock faible', num('low_stock_threshold', v.low_stock_threshold ?? 3, 'min="0"'), 'Utilisé dans la page Détails pour signaler les produits à réapprovisionner.')),
    seo: box => settingsForm(box, 'seo', 'Référencement SEO', v => `${field('Titre de la page d’accueil', inp('site_title', v.site_title, 'maxlength="70"'), '70 caractères maximum.')}${field('Description', `<textarea name="meta_description" maxlength="170">${esc(v.meta_description || '')}</textarea>`, '170 caractères maximum.')}`, 'Le SEO de chaque produit se règle dans sa fiche (onglet SEO).'),
  });

  // ---------------------------------------------------------------- K. Détails
  VIEWS.details = async (el) => {
    header('Détails', 'Informations essentielles sur 221 LUXURY', `<button class="btn btn-sm" id="rf">${icon('refresh')}<span>Actualiser</span></button>`);
    $('#rf').onclick = () => navigate();
    const [d, log] = await Promise.all([api('details'), api('activity?limit=200').catch(() => [])]);
    const g = d.general, c = d.catalog, m = d.commerce, sv = d.services;
    const sort = rows => rows.sort((a, b) => a[0].localeCompare(b[0], 'fr'));
    const block = (title, rows, note) => `<div class="card"><h2>${esc(title)}</h2>${rows ? `<dl class="dl">${sort(rows).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}${note ? `<p class="muted small" style="margin-top:12px">${note}</p>` : ''}</div>`;
    const na = '<span class="muted">Installation en attente</span>';
    const ok = v => v ? badge('ok', 'Opérationnel') : badge('failed', 'Indisponible');
    el.innerHTML = `<div class="grid g-2">
      ${block('Activité commerciale', m ? [['Commandes en attente', m.pending], ['Commandes terminées', m.completed], ['Codes promo actifs', m.activePromos], ['Commissions en attente', `${m.pendingCommissions} · ${money(m.pendingCommissionsAmount)}`], ['Montant total des commandes', money(m.amount)], ['Nombre total de commandes', m.orders], ['Paniers abandonnés', m.abandonedCarts]] : null, m ? '' : 'Disponible après l’installation complémentaire de la base.')}
      ${block('Catalogue', c ? [['Catégories', c.categories ?? na], ['Étiquettes', c.labels ?? na], ['Produits actifs', c.active], ['Produits désactivés', c.inactive], ['Produits en rupture de stock', c.outOfStock], ['Produits en stock faible', c.lowStock], ['Sections', c.sections ?? na], ['Total des produits', c.products], ['Variantes (tailles)', c.variants], ['Variantes personnalisées', c.customVariants ?? na]] : null, c ? '' : 'Le catalogue sera lu dès que la connexion serveur à la base sera autorisée.')}
      ${block('État technique', [['Base de données', ok(sv.database === 'ok') + (sv.database !== 'ok' ? ` <span class="muted small">${esc(sv.database)}</span>` : '')], ['Disponibilité du site', d.site?.ok ? `${badge('ok', 'Opérationnel')} <span class="muted small">HTTP ${d.site.status} · ${d.site.ms} ms · vérifié ${fdate(d.site.checkedAt)}</span>` : `${badge('failed', 'Injoignable')} <span class="muted small">${esc(d.site?.status || d.site?.error || '')}</span>`], ['Installation complémentaire', sv.migration === 'installed' ? badge('ok', 'Installée') : badge('pending', 'En attente')], ['Sauvegardes', badge('pending', 'Non vérifiées')], ['Synchronisation du catalogue', sv.database === 'ok' ? 'Lecture directe de la base (temps réel)' : na]], esc(d.backups.note))}
      ${block('Informations générales', [['Adresse du site', `<a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.url.replace('https://', ''))}</a>`], ['Dernière activité enregistrée', g.lastActivity ? fdate(g.lastActivity) : '—'], ['Déploiement', `${esc(g.deployment)}${g.branch ? ' · ' + esc(g.branch) : ''} · ${esc(g.environment)}`], ['Nom du site', esc(g.name)], ['Statut du site', d.site?.ok ? badge('ok', 'En ligne') : badge('failed', 'Hors ligne ou injoignable')], ['Version du gestionnaire', esc(g.managerVersion)]])}
    </div>
    <div class="card" style="margin-top:16px"><div class="card-head"><h2>Historique et journal</h2><div class="right"><div class="search" style="min-width:200px">${icon('search')}<input type="search" id="lq" placeholder="Filtrer le journal"></div></div></div><div id="logl"></div></div>`;
    const drawLog = (t = '') => { const rows = log.filter(l => !t || l.description.toLowerCase().includes(t.toLowerCase())); $('#logl').innerHTML = rows.length ? `<ul class="feed">${rows.map(l => `<li><span>${esc(l.description)}</span><time>${fdate(l.created_at)}</time></li>`).join('')}</ul>` : empty('Journal vide', 'Les modifications effectuées dans le gestionnaire apparaîtront ici.', 'details'); };
    $('#lq').oninput = e => drawLog(e.target.value); drawLog();
  };

  // ---------------------------------------------------------------- boot
  (async () => {
    window.__LUX221_RENDER_ONLY__ = true;
    const s = document.createElement('script'); s.src = '/221-luxury-v2-bridge.js?v=2.0.0'; document.head.appendChild(s);
    try { const st = await api('auth/status'); state.authed = st.authenticated; if (!st.configured && !st.authenticated) return renderLogin('L’accès par code n’est pas encore configuré sur ce déploiement.'); }
    catch { state.authed = false; }
    if (state.authed) startApp(); else renderLogin();
  })();
})();
