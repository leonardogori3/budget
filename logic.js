// Calcoli puri: tutti gli importi sono in centesimi.
export const ACCOUNTS = { contanti: 'Contanti', conto: 'Conto', spiccioli: 'Spiccioli' };

export function parseAmount(text) {
  let s = String(text).trim().replace(/[€\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export const euro = c => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(c / 100);

export function balances(initial, txs, before = '9999') {
  const b = { contanti: 0, conto: 0, spiccioli: 0, ...initial };
  for (const t of txs) {
    if (t.date >= before) continue;
    if (t.type === 'in') b[t.account] += t.amount;
    else b[t.account] -= t.amount;
    if (t.type === 'tr') b[t.to] += t.amount;
  }
  return b;
}

export const sum = obj => Object.values(obj).reduce((a, v) => a + v, 0);

export function nextMonth(m) {
  const [y, n] = m.split('-').map(Number);
  return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`;
}

export function prevMonth(m) {
  const [y, n] = m.split('-').map(Number);
  return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`;
}
