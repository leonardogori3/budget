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
  return `<button class="row" data-edit="${esc(t.id)}"><span>${esc(label(t))}<br><small class="muted">${dayName(t.date)} · ${who}${t.note ? ' · ' + esc(t.note) : ''}</small></span><b class="${cls}">${sign}${euro(t.amount)}</b></button>`;
};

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
  }).filter(c => c.value).sort((a, b) => b.value - a.value);
  const known = groups.reduce((a, g) => a + g.value, 0);
  if (spent > known) groups.push({ name: 'Senza categoria', color: '#777', value: spent - known, bySub: {} });

  let at = 0;
  const slices = groups.map(g => `${g.color} ${at / spent * 100}% ${(at += g.value) / spent * 100}%`).join(',');

  return monthBar() + loginBox() + `
  <section class="glass wide"><h2>Saldo</h2><div class="total">${euro(sum(now))}</div>
    <p class="muted">Inizio mese: ${euro(sum(opening))}</p></section>
  <div class="accounts wide">${Object.entries(ACCOUNTS).map(([k, n]) => `<div class="glass"><span class="muted">${n}</span><b>${euro(now[k])}</b></div>`).join('')}</div>
  <div class="two wide">
    <section class="glass"><h2>Entrate</h2><div class="big in">${euro(total('in'))}</div></section>
    <section class="glass"><h2>Uscite</h2><div class="big out">${euro(spent)}</div></section></div>
  <section class="glass"><h2>Spese per categoria</h2>${spent ? `<div class="donut" style="background:conic-gradient(${slices})"></div>` +
    groups.map(g => `<details><summary class="row"><span><i class="dot" style="background:${esc(g.color)}"></i>${esc(g.name)}</span><b>${euro(g.value)}</b></summary>${Object.entries(g.bySub).map(([n, v]) => `<div class="row sub"><span>${esc(n)}</span><b>${euro(v)}</b></div>`).join('')}</details>`).join('')
    : '<p class="muted">Nessuna spesa in questo mese.</p>'}</section>
  <section class="glass"><h2>Ultimi movimenti</h2>${inMonth.slice(0, 5).map(txRow).join('') || '<p class="muted">Tocca + per aggiungere il primo.</p>'}</section>`;
}

function list() {
  const inMonth = txs().filter(t => t.date.startsWith(month));
  return monthBar() + `<section class="glass wide">${inMonth.map(txRow).join('') || '<p class="muted">Nessun movimento in questo mese.</p>'}</section>`;
}

function catsView() {
  return cats().map(c => `<section class="glass"><div class="row"><span><i class="dot" style="background:${esc(c.color)}"></i><b>${esc(c.name)}</b></span><button data-cat="${esc(c.id)}">Modifica</button></div>
    <div class="chips">${c.subs.map(s => `<button data-cat="${esc(c.id)}" data-sub="${esc(s.id)}">${esc(s.name)}</button>`).join('')}<button data-cat="${esc(c.id)}" data-sub="">+ sottocategoria</button></div></section>`).join('')
    + '<button class="primary wide" data-cat="">Nuova categoria di spesa</button>';
}

function settings() {
  const c = state.config;
  return loginBox() + (state.user ? `<section class="glass wide"><h2>Account</h2><p>${esc(state.user.email)}</p><div class="chips"><button data-act="logout">Esci</button></div></section>` : '')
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

function editTx(id) {
  const old = state.txs[id];
  const t = old ? { ...old } : { type: 'out', date: today() < state.config.start ? state.config.start : today(), account: 'contanti', to: 'conto' };
  const form = openSheet(`
    <div class="seg">${[['out', 'Uscita'], ['in', 'Entrata'], ['tr', 'Sposta']].map(([v, n]) => `<button type="button" data-type="${v}">${n}</button>`).join('')}</div>
    <label>Importo (€)<input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${t.amount ? (t.amount / 100).toFixed(2).replace('.', ',') : ''}"></label>
    <div class="two" data-cats><label>Categoria<select name="cat"></select></label><label>Sottocategoria<select name="sub"></select></label></div>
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
  const fillSubs = () => {
    const c = findCat(form.cat.value);
    form.sub.innerHTML = options([['', '—'], ...(c?.subs || []).map(s => [s.id, s.name])], t.sub);
  };
  const setType = type => {
    t.type = type;
    form.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('on', b.dataset.type === type));
    form.querySelector('[data-cats]').hidden = type === 'tr';
    form.querySelector('[data-to]').hidden = type !== 'tr';
    form.querySelector('[data-from]').textContent = type === 'tr' ? 'Da' : 'Conto';
    form.cat.innerHTML = options(cats().filter(c => c.income === (type === 'in')).map(c => [c.id, c.name]), t.cat);
    fillSubs();
  };
  form.querySelectorAll('[data-type]').forEach(b => b.onclick = () => setType(b.dataset.type));
  form.cat.onchange = fillSubs;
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
    ${used ? '<p class="muted">Ha dei movimenti: puoi rinominarla ma non eliminarla.</p>' : ''}
    ${buttons(item && !used && !last)}`, f => {
    const name = f.title.value.trim();
    if (!name) return 'Scrivi un nome.';
    if (item) { item.name = name; if (!isSub) item.color = f.color.value; }
    else if (isSub) c.subs.push({ id: uid(), name });
    else config.categories.push({ id: uid(), name, color: f.color.value, income: false, subs: [] });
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

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (b.id === 'add') return editTx();
  if (d.view) {
    view = d.view;
    document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x === b));
    return render();
  }
  if ('close' in d) return sheet.close();
  if (d.edit) return editTx(d.edit);
  if ('cat' in d) return editCategory(d.cat, d.sub);
  if (d.act === 'prev') { month = prevMonth(month); render(); }
  if (d.act === 'next') { month = nextMonth(month); render(); }
  if (d.act === 'login') login();
  if (d.act === 'logout') logout();
  if (d.act === 'initial') editInitial();
  if (d.act === 'csv') exportCsv();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
init(render);
