import { state, init, login, logout, saveTx, deleteTx, saveConfig, defaultCategories } from './store.js';
import { ACCOUNTS, parseAmount, euro, balances, sum, nextMonth, prevMonth } from './logic.js';

const $ = s => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => new Date().toLocaleDateString('sv-SE');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const monthName = m => new Date(m + '-15').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
const dayName = d => new Date(d + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });

let view = 'home', month = today().slice(0, 7);
let query = '', fcat = '', facc = '';

const ICONS = {
  cibo: 'M7 3v7a2 2 0 0 0 4 0V3M9 3v18M17 21V3c-2.5 1.5-3.5 4.5-3.5 9H17',
  trasporti: 'M6 16V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10H6zM6 11h12M9 13.5h.01M15 13.5h.01M8 16l-2 4M16 16l2 4',
  abbonamenti: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  musica: 'M9 18V5l11-2v13M9 18a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0M20 16a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0',
  cultura: 'M12 6C10 4.5 7 4 3 4.5v14c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5v-14c-4-.5-7 0-9 1.5zM12 6v14',
  acquisti: 'M5 8h14l-1 13H6L5 8zM8.5 10V7a3.5 3.5 0 0 1 7 0v3',
  altro: 'M6 12h.01M12 12h.01M18 12h.01',
  entrate: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  tr: 'M4 8h15l-4-4M20 16H5l4 4',
  tag: 'M4 4h7l9 9-7 7-9-9V4zM8.5 8.5h.01',
};
const icon = c => `<span class="ico" style="--c:${esc(c?.color || '#8a93a8')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[c?.id] || ICONS.tag}"/></svg></span>`;

const txs = () => Object.values(state.txs).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const cats = () => state.config.categories;
const findCat = id => cats().find(c => c.id === id);
const label = t => {
  if (t.type === 'tr') return `${ACCOUNTS[t.account]} → ${ACCOUNTS[t.to]}`;
  const c = findCat(t.cat), s = c?.subs.find(x => x.id === t.sub);
  return s ? s.name : c ? c.name : 'Senza categoria';
};

function render() {
  const focused = document.activeElement?.id;
  $('.dock').hidden = !state.ready || !state.config;
  if (!state.ready) return void (app.innerHTML = '<section class="glass wide">Caricamento…</section>');
  if (!state.config) return renderSetup();
  if (month < state.config.start.slice(0, 7)) month = state.config.start.slice(0, 7);
  const error = state.error ? `<section class="glass wide error">Errore di sincronizzazione: ${esc(state.error)}</section>` : '';
  app.innerHTML = error + { home, list, cats: catsView, settings }[view]();
  if (focused) document.getElementById(focused)?.focus();
}

const loginBox = () => state.cloud && !state.user
  ? `<section class="glass wide"><h2>Sincronizzazione</h2><p>Accedi per vedere gli stessi dati su telefono e computer.</p><div class="chips"><button class="primary" data-act="login">Accedi con Google</button></div></section>` : '';

function renderSetup() {
  // Ridisegna se cambia l'accesso o compare un errore, altrimenti non toccare ciò che stai scrivendo.
  const key = `${state.user?.uid || ''}|${state.error}`;
  if ($('#setup')?.dataset.key === key) return;
  const error = state.error ? `<section class="glass wide error">Errore di sincronizzazione: ${esc(state.error)}</section>` : '';
  app.innerHTML = error + loginBox() + `<section class="glass wide"><h2>Saldi di partenza</h2>
  <form id="setup" data-key="${esc(key)}">
    <label>Data di partenza<input name="start" type="date" value="2026-12-26" required></label>
    ${Object.entries(ACCOUNTS).map(([k, n]) => `<label>${n} (€)<input name="${k}" inputmode="decimal" placeholder="0,00"></label>`).join('')}
    <p class="error" role="alert"></p>
    <button class="primary">Inizia</button>
  </form></section>`;
  $('#setup').onsubmit = e => {
    e.preventDefault();
    const f = e.target, initial = {};
    for (const k in ACCOUNTS) {
      const v = parseAmount(f[k].value || '0');
      if (v === null) return void (f.querySelector('.error').textContent = `Importo non valido: ${ACCOUNTS[k]}`);
      initial[k] = v;
    }
    saveConfig({ start: f.start.value, initial, categories: defaultCategories() });
  };
}

const monthBar = () => `<div class="glass month wide">
  <button data-act="prev" aria-label="Mese precedente" ${month <= state.config.start.slice(0, 7) ? 'disabled' : ''}>‹</button>
  <b>${monthName(month)}</b>
  <button data-act="next" aria-label="Mese successivo">›</button></div>`;

const txRow = t => {
  const cls = t.type === 'in' ? 'in' : t.type === 'out' ? 'out' : '';
  const sign = t.type === 'in' ? '+' : t.type === 'out' ? '−' : '';
  const who = t.type === 'tr' ? 'Trasferimento' : ACCOUNTS[t.account];
  return `<button class="row" data-edit="${esc(t.id)}">${icon(t.type === 'tr' ? { id: 'tr', color: '#4c7dff' } : findCat(t.cat))}<span class="grow">${esc(label(t))}<br><small class="muted">${dayName(t.date)} · ${who}${t.note ? ' · ' + esc(t.note) : ''}</small></span><b class="${cls}">${sign}${euro(t.amount)}</b></button>`;
};

// Risparmio = entrate meno uscite del mese (gli spostamenti non contano). Sei mesi, senza andare prima della partenza.
function savings(all) {
  const start = state.config.start.slice(0, 7);
  let first = month;
  for (let i = 0; i < 5 && first > start; i++) first = prevMonth(first);
  const months = [first];
  while (months.length < 6) months.push(nextMonth(months.at(-1)));
  const saved = m => all.filter(t => t.date.startsWith(m) && t.type !== 'tr').reduce((a, t) => a + (t.type === 'in' ? t.amount : -t.amount), 0);
  const values = months.map(saved), max = Math.max(1, ...values.map(Math.abs)), negative = values.some(v => v < 0), positive = !negative || values.some(v => v > 0);
  const short = c => (c > 0 ? '+' : c < 0 ? '−' : '') + Math.round(Math.abs(c) / 100).toLocaleString('it-IT');
  const now = saved(month);
  const bar = (v, show) => show ? `<i style="height:${Math.max(3, Math.abs(v) / max * 70)}px"></i>` : '';
  return `<section class="glass wide"><h2>Risparmio del mese</h2>
    <div class="big ${now < 0 ? 'out' : 'in'}">${now > 0 ? '+' : now < 0 ? '−' : ''}${euro(Math.abs(now))}</div>
    <div class="trend${negative ? ' negative' : ''}">${months.map((m, i) => {
      const v = values[i];
      return `<div class="${m === month ? 'on' : ''}"><small class="${v < 0 ? 'out' : v > 0 ? 'in' : 'muted'}">${v ? short(v) : ''}</small>
        ${positive ? `<span class="up">${bar(v, v > 0)}</span>` : '<span class="zero"></span>'}${negative ? `<span class="down">${bar(v, v < 0)}</span>` : ''}
        <small>${new Date(m + '-15').toLocaleDateString('it-IT', { month: 'short' })}</small></div>`;
    }).join('')}</div></section>`;
}

// Spese rapide: quelle ripetute almeno 3 volte negli ultimi 90 giorni, con l'importo più frequente.
function frequent(all) {
  const since = new Date(Date.parse(today()) - 90 * 864e5).toISOString().slice(0, 10);
  const groups = {};
  for (const t of all) if (t.type === 'out' && t.date >= since && findCat(t.cat)) (groups[`${t.cat}|${t.sub}`] ||= []).push(t);
  return Object.values(groups).filter(g => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 4).map(g => {
    const count = a => g.filter(t => t.amount === a).length;
    const amount = g.reduce((best, t) => count(t.amount) > count(best) ? t.amount : best, g[0].amount);
    return { ...g[0], amount };
  });
}

function quick(all) {
  const items = month === today().slice(0, 7) ? frequent(all) : [];
  return items.length ? `<section class="glass wide"><h2>Spese rapide</h2><div class="quick">${items.map(t =>
    `<button data-quick="${esc(t.id)}">${icon(findCat(t.cat))}<span>${esc(label(t))}<b>${euro(t.amount)}</b></span></button>`).join('')}</div></section>` : '';
}

const progress = (value, max, color) => `<span class="bar"><i style="width:${Math.min(100, Math.max(0, value / max * 100))}%;background:${esc(color)}"></i></span>`;

function goalCard(total) {
  const g = state.config.goal;
  if (!g) return '<section class="glass wide"><h2>Obiettivo</h2><div class="chips"><button data-act="goal">+ Imposta un obiettivo</button></div></section>';
  const left = g.amount - total;
  return `<section class="glass wide"><h2>Obiettivo: ${esc(g.name)}</h2><div class="big">${euro(Math.max(0, Math.min(total, g.amount)))} <span class="muted">di ${euro(g.amount)}</span></div>
    ${progress(total, g.amount, '#6b5cf4')}<p class="muted center">${left > 0 ? `Mancano ${euro(left)}` : 'Raggiunto'}</p><div class="chips"><button data-act="goal">Modifica</button></div></section>`;
}

function home() {
  const all = txs(), inMonth = all.filter(t => t.date.startsWith(month));
  const opening = balances(state.config.initial, all, month + '-01');
  const now = balances(state.config.initial, all, nextMonth(month) + '-01');
  const total = type => inMonth.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
  const spent = total('out');

  const groups = cats().filter(c => !c.income).map(c => {
    const list = inMonth.filter(t => t.type === 'out' && t.cat === c.id);
    const bySub = {};
    list.forEach(t => bySub[label(t)] = (bySub[label(t)] || 0) + t.amount);
    return { ...c, value: list.reduce((a, t) => a + t.amount, 0), bySub };
  }).filter(c => c.value || c.budget).sort((a, b) => b.value - a.value);
  const known = groups.reduce((a, g) => a + g.value, 0);
  if (spent > known) groups.push({ name: 'Senza categoria', color: '#777', value: spent - known, bySub: {} });

  let at = 0;
  const slices = groups.filter(g => g.value).map(g => `${g.color} ${at / spent * 100}% ${(at += g.value) / spent * 100}%`).join(',');

  return monthBar() + loginBox() + `
  <section class="glass wide hero"><h2>Saldo</h2><div class="total">${euro(sum(now))}</div>
    <p class="muted">Inizio mese: ${euro(sum(opening))}</p></section>
  <div class="accounts wide">${Object.entries(ACCOUNTS).map(([k, n]) => `<div class="glass"><span class="muted">${n}</span><b>${euro(now[k])}</b></div>`).join('')}</div>
  ${quick(all)}
  <div class="two wide">
    <section class="glass"><h2>Entrate</h2><div class="big in">${euro(total('in'))}</div></section>
    <section class="glass"><h2>Uscite</h2><div class="big out">${euro(spent)}</div></section></div>
  ${savings(all)}
  ${goalCard(sum(now))}
  <section class="glass"><h2>Spese per categoria</h2>${spent ? `<div class="ring"><div class="donut" style="background:conic-gradient(${slices})"></div><p><b>${euro(spent)}</b><small class="muted">spesi</small></p></div>` : groups.length ? '' : '<p class="muted">Nessuna spesa in questo mese.</p>'}${
    groups.map(g => `<details><summary class="row">${icon(g)}<span class="grow">${esc(g.name)}${spent && g.value ? ` <small class="muted">${Math.round(g.value / spent * 100)}%</small>` : ''}${g.budget ? progress(g.value, g.budget, g.value > g.budget ? '#c0262f' : g.color) +
      `<small class="${g.value > g.budget ? 'out' : 'muted'}">${g.value > g.budget ? `Sforato di ${euro(g.value - g.budget)}` : `Restano ${euro(g.budget - g.value)} di ${euro(g.budget)}`}</small>` : ''}</span><b>${euro(g.value)}</b></summary>${Object.entries(g.bySub).map(([n, v]) => `<div class="row sub"><span>${esc(n)}</span><b>${euro(v)}</b></div>`).join('')}</details>`).join('')}</section>
  <section class="glass"><h2>Ultimi movimenti</h2>${inMonth.slice(0, 5).map(txRow).join('') || '<p class="muted">Tocca + per aggiungere il primo.</p>'}</section>`;
}

function results() {
  const q = query.trim().toLowerCase(), filtering = q || fcat || facc;
  const found = txs().filter(t => (filtering || t.date.startsWith(month))
    && (!fcat || t.cat === fcat) && (!facc || t.account === facc || t.to === facc)
    && (!q || `${label(t)} ${findCat(t.cat)?.name || ''} ${t.note || ''} ${euro(t.amount)}`.toLowerCase().includes(q)));
  const days = [...new Set(found.map(t => t.date))];
  const head = filtering ? `<p class="muted center">${found.length} ${found.length === 1 ? 'risultato' : 'risultati'} in tutti i mesi</p>` : '';
  return head + (days.map(d => {
    const list = found.filter(t => t.date === d);
    const net = list.reduce((a, t) => a + (t.type === 'in' ? t.amount : t.type === 'out' ? -t.amount : 0), 0);
    return `<section class="glass day"><header><h2>${new Date(d + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      <span class="${net > 0 ? 'in' : net < 0 ? 'out' : 'muted'}">${net > 0 ? '+' : net < 0 ? '−' : ''}${euro(Math.abs(net))}</span></header>${list.map(txRow).join('')}</section>`;
  }).join('') || '<section class="glass"><p class="muted">Nessun movimento.</p></section>');
}

function list() {
  const chip = (attr, value, on, text) => `<button data-${attr}="${esc(value)}" class="${value === on ? 'on' : ''}">${text}</button>`;
  return monthBar() + `<div class="wide filters"><input id="q" type="search" placeholder="Cerca per nome, nota o importo" value="${esc(query)}">
    <div class="scroll">${chip('fcat', '', fcat, 'Tutte')}${cats().map(c => chip('fcat', c.id, fcat, esc(c.name))).join('')}</div>
    <div class="scroll">${chip('facc', '', facc, 'Tutti i conti')}${Object.entries(ACCOUNTS).map(([k, n]) => chip('facc', k, facc, n)).join('')}</div></div>
    <div class="wide stack" id="results">${results()}</div>`;
}

function yearCard() {
  const year = month.slice(0, 4), inYear = txs().filter(t => t.date.startsWith(year));
  const total = type => inYear.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
  const income = total('in'), spent = total('out'), saved = income - spent;
  const groups = cats().filter(c => !c.income).map(c => ({ ...c, value: inYear.filter(t => t.type === 'out' && t.cat === c.id).reduce((a, t) => a + t.amount, 0) }))
    .filter(c => c.value).sort((a, b) => b.value - a.value);
  return `<section class="glass wide"><h2>Riepilogo ${year}</h2>
    <div class="row"><span>Entrate</span><b class="in">${euro(income)}</b></div>
    <div class="row"><span>Uscite</span><b class="out">${euro(spent)}</b></div>
    <div class="row"><span>Risparmio</span><b>${saved < 0 ? '−' : ''}${euro(Math.abs(saved))}</b></div>
    ${groups.map(g => `<div class="row">${icon(g)}<span class="grow">${esc(g.name)}${progress(g.value, groups[0].value, g.color)}</span><b>${euro(g.value)}</b></div>`).join('')}</section>`;
}

function catsView() {
  const card = c => `<section class="glass cat"><button class="head" data-cat="${esc(c.id)}" aria-label="Modifica ${esc(c.name)}">${icon(c)}<b>${esc(c.name)}</b><span class="muted">Modifica ›</span></button>
    <div class="chips">${c.subs.map(s => `<button data-cat="${esc(c.id)}" data-sub="${esc(s.id)}">${esc(s.name)}</button>`).join('')}<button class="add" data-cat="${esc(c.id)}" data-sub="">+ Aggiungi</button></div></section>`;
  const group = (title, income) => `<h2 class="group wide">${title}</h2>` + cats().filter(c => c.income === income).map(card).join('');
  return group('Uscite', false) + '<button class="primary wide" data-cat="">Nuova categoria di spesa</button>' + group('Entrate', true);
}

function settings() {
  const c = state.config;
  return yearCard() + loginBox() + (state.user ? `<section class="glass wide"><h2>Account</h2><p>${esc(state.user.email)}</p><div class="chips"><button data-act="logout">Esci</button></div></section>` : '')
    + (!state.cloud ? '<section class="glass wide"><h2>Sincronizzazione non configurata</h2><p class="muted">I dati restano solo su questo dispositivo. Segui LEGGIMI.md.</p></section>' : '')
    + `<section class="glass wide"><h2>Saldi di partenza (${dayName(c.start)})</h2>
    ${Object.entries(ACCOUNTS).map(([k, n]) => `<div class="row"><span>${n}</span><b>${euro(c.initial[k])}</b></div>`).join('')}
    <div class="chips"><button data-act="initial">Correggi</button><button data-act="csv">Esporta per Excel (CSV)</button></div></section>`;
}

function openSheet(html, onSubmit) {
  sheet.innerHTML = `<form novalidate>${html}<p class="error" role="alert"></p></form>`;
  const form = sheet.querySelector('form');
  form.onsubmit = e => {
    e.preventDefault();
    const problem = onSubmit(form);
    if (problem) form.querySelector('.error').textContent = problem; else sheet.close();
  };
  sheet.showModal();
  return form;
}

const buttons = canDelete => `<div class="actions">${canDelete ? '<button type="button" class="danger" data-delete>Elimina</button>' : '<span></span>'}<span><button type="button" data-close>Annulla</button> <button class="primary">Salva</button></span></div>`;
const options = (items, selected) => items.map(([v, n]) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(n)}</option>`).join('');

// Elimina in due tocchi, senza finestre di dialogo del browser.
function armDelete(form, run) {
  const b = form.querySelector('[data-delete]');
  if (b) b.onclick = () => {
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Confermi?'; return; }
    run(); sheet.close();
  };
}

function editTx(id, preset) {
  const old = state.txs[id];
  const day = today() < state.config.start ? state.config.start : today();
  const t = old ? { ...old } : { type: 'out', account: 'contanti', to: 'conto', ...preset, date: day };
  const form = openSheet(`
    <div class="seg">${[['out', 'Uscita'], ['in', 'Entrata'], ['tr', 'Sposta']].map(([v, n]) => `<button type="button" data-type="${v}">${n}</button>`).join('')}</div>
    <label>Importo (€)<input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${t.amount ? (t.amount / 100).toFixed(2).replace('.', ',') : ''}"></label>
    <div data-cats><input type="hidden" name="cat"><input type="hidden" name="sub"><div class="scroll" data-catlist></div><div class="scroll small" data-sublist></div></div>
    <div class="two"><label><span data-from>Conto</span><select name="account">${options(Object.entries(ACCOUNTS), t.account)}</select></label>
      <label data-to>Verso<select name="to">${options(Object.entries(ACCOUNTS), t.to || 'conto')}</select></label></div>
    <label>Data<input name="date" type="date" min="${state.config.start}" value="${t.date}"></label>
    <label>Nota<input name="note" maxlength="120" value="${esc(t.note)}"></label>
    ${buttons(!!old)}`, f => {
    const amount = parseAmount(f.amount.value);
    if (!amount) return 'Scrivi un importo maggiore di zero.';
    if (!f.date.value || f.date.value < state.config.start) return `La data non può precedere il ${dayName(state.config.start)}.`;
    if (t.type === 'tr' && f.account.value === f.to.value) return 'Scegli due conti diversi.';
    const tx = { id: old?.id || uid(), type: t.type, amount, date: f.date.value, account: f.account.value, note: f.note.value.trim() };
    if (t.type === 'tr') tx.to = f.to.value; else { tx.cat = f.cat.value; tx.sub = f.sub.value; }
    month = tx.date.slice(0, 7);
    saveTx(tx);
  });
  // Scelta a bottoni: la categoria riempie la riga delle sottocategorie.
  const chips = (box, items, value, pick) => {
    box.innerHTML = items.map(([v, n, c]) => `<button type="button" data-v="${esc(v)}" class="${v === value ? 'on' : ''}">${c ? icon(c) : ''}${esc(n)}</button>`).join('');
    box.querySelectorAll('button').forEach(b => b.onclick = () => pick(b.dataset.v));
    const on = box.querySelector('.on');
    if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - 24;
  };
  const fillSubs = id => {
    form.sub.value = id;
    const c = findCat(form.cat.value);
    chips(form.querySelector('[data-sublist]'), (c?.subs || []).map(s => [s.id, s.name]), id, v => fillSubs(v === form.sub.value ? '' : v));
  };
  const fillCats = (id, subId) => {
    const list = cats().filter(c => c.income === (t.type === 'in'));
    form.cat.value = list.some(c => c.id === id) ? id : list[0]?.id || '';
    chips(form.querySelector('[data-catlist]'), list.map(c => [c.id, c.name, c]), form.cat.value, v => fillCats(v, ''));
    fillSubs(subId);
  };
  const setType = type => {
    t.type = type;
    form.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('on', b.dataset.type === type));
    form.querySelector('[data-cats]').hidden = type === 'tr';
    form.querySelector('[data-to]').hidden = type !== 'tr';
    form.querySelector('[data-from]').textContent = type === 'tr' ? 'Da' : 'Conto';
    fillCats(t.cat, t.sub);
  };
  form.querySelectorAll('[data-type]').forEach(b => b.onclick = () => setType(b.dataset.type));
  setType(t.type);
  armDelete(form, () => deleteTx(old.id));
}

function editCategory(catId, subId) {
  const config = structuredClone(state.config);
  const c = config.categories.find(x => x.id === catId);
  const isSub = subId !== undefined;
  const item = isSub ? c.subs.find(s => s.id === subId) : c;
  // Non si elimina ciò che ha già movimenti, né l'unica categoria di entrata o di spesa.
  const used = item && txs().some(t => isSub ? t.sub === item.id : t.cat === item.id);
  const last = item && !isSub && config.categories.filter(x => x.income === c.income).length === 1;
  const form = openSheet(`
    <label>${isSub ? 'Sottocategoria' : 'Categoria'}<input name="title" maxlength="40" value="${esc(item?.name)}"></label>
    ${isSub ? '' : `<label>Colore<input name="color" type="color" value="${esc(item?.color || '#4c7dff')}"></label>`}
    ${isSub || c?.income ? '' : `<label>Tetto mensile (€, facoltativo)<input name="budget" inputmode="decimal" value="${item?.budget ? (item.budget / 100).toFixed(2).replace('.', ',') : ''}"></label>`}
    ${used ? '<p class="muted">Ha dei movimenti: puoi rinominarla ma non eliminarla.</p>' : ''}
    ${buttons(item && !used && !last)}`, f => {
    const name = f.title.value.trim();
    if (!name) return 'Scrivi un nome.';
    const budget = f.budget?.value.trim() ? parseAmount(f.budget.value) : 0;
    if (budget === null) return 'Tetto non valido.';
    if (item) { item.name = name; if (!isSub) { item.color = f.color.value; if (f.budget) item.budget = budget; } }
    else if (isSub) c.subs.push({ id: uid(), name });
    else config.categories.push({ id: uid(), name, color: f.color.value, income: false, subs: [], budget });
    saveConfig(config);
  });
  armDelete(form, () => {
    if (isSub) c.subs = c.subs.filter(s => s !== item);
    else config.categories = config.categories.filter(x => x !== item);
    saveConfig(config);
  });
}

function editInitial() {
  const config = structuredClone(state.config);
  openSheet(Object.entries(ACCOUNTS).map(([k, n]) => `<label>${n} (€)<input name="${k}" inputmode="decimal" value="${(config.initial[k] / 100).toFixed(2).replace('.', ',')}"></label>`).join('') + buttons(false), f => {
    for (const k in ACCOUNTS) {
      const v = parseAmount(f[k].value || '0');
      if (v === null) return `Importo non valido: ${ACCOUNTS[k]}`;
      config.initial[k] = v;
    }
    saveConfig(config);
  });
}

function editGoal() {
  const config = structuredClone(state.config), g = config.goal;
  const form = openSheet(`<label>Obiettivo<input name="title" maxlength="40" placeholder="Chitarra" value="${esc(g?.name)}"></label>
    <label>Cifra (€)<input name="amount" inputmode="decimal" value="${g ? (g.amount / 100).toFixed(2).replace('.', ',') : ''}"></label>${buttons(!!g)}`, f => {
    const amount = parseAmount(f.amount.value);
    if (!f.title.value.trim() || !amount) return 'Scrivi un nome e una cifra.';
    config.goal = { name: f.title.value.trim(), amount };
    saveConfig(config);
  });
  armDelete(form, () => { delete config.goal; saveConfig(config); });
}

function exportCsv() {
  // L'apostrofo impedisce a Excel di leggere un testo come formula.
  const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const money = c => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['Data', 'Tipo', 'Categoria', 'Sottocategoria', 'Conto', 'Verso', 'Importo', 'Nota'].map(cell).join(';')];
  for (const t of txs().reverse()) {
    const c = findCat(t.cat);
    rows.push([cell(t.date), cell({ in: 'Entrata', out: 'Uscita', tr: 'Trasferimento' }[t.type]), cell(c?.name || ''), cell(c?.subs.find(s => s.id === t.sub)?.name || ''),
      cell(ACCOUNTS[t.account]), cell(ACCOUNTS[t.to] || ''), money(t.type === 'out' ? -t.amount : t.amount), cell(t.note || '')].join(';'));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' }));
  a.download = `budget-${today()}.csv`;
  a.click();
}

const enter = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  || app.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });

// La ricerca aggiorna solo i risultati, così il cursore resta dov'è.
app.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  query = e.target.value;
  $('#results').innerHTML = results();
});

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (b.id === 'add') return editTx();
  if (d.view) {
    view = d.view;
    document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x === b));
    render();
    window.scrollTo(0, 0);
    return enter();
  }
  if ('close' in d) return sheet.close();
  if (d.edit) return editTx(d.edit);
  if (d.quick) {
    const { type, cat, sub, account, amount } = state.txs[d.quick];
    return editTx(undefined, { type, cat, sub, account, amount });
  }
  if ('fcat' in d) { fcat = d.fcat; return render(); }
  if ('facc' in d) { facc = d.facc; return render(); }
  if (d.act === 'goal') return editGoal();
  if ('cat' in d) return editCategory(d.cat, d.sub);
  if (d.act === 'prev') { month = prevMonth(month); render(); enter(); }
  if (d.act === 'next') { month = nextMonth(month); render(); enter(); }
  if (d.act === 'login') login();
  if (d.act === 'logout') logout();
  if (d.act === 'initial') editInitial();
  if (d.act === 'csv') exportCsv();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
init(render);
