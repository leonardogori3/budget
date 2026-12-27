// Dati salvati in locale; se Firebase è configurato e hai fatto l'accesso, sincronizzati su Firestore.
import { firebaseConfig } from './firebase-config.js';

const KEY = 'budget-v1';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';

const cat = (id, name, color, subs, income = false) =>
  ({ id, name, color, income, subs: subs.map((n, i) => ({ id: `${id}-${i}`, name: n })) });

export const defaultCategories = () => [
  cat('cibo', 'Cibo e uscite', '#ff8a4c', ['Bar', 'Ristorante', 'Dolci e gelati']),
  cat('trasporti', 'Trasporti', '#22b8cf', ['Bus', 'Treno']),
  cat('abbonamenti', 'Abbonamenti', '#9b6bff', ['YouTube', 'Claude', 'Overleaf', 'Google One', 'Now TV']),
  cat('musica', 'Musica', '#ff5c8a', ['Lezioni', 'Corde e accessori']),
  cat('cultura', 'Studio e cultura', '#4c7dff', ['Università', 'Libri', 'Musei']),
  cat('acquisti', 'Acquisti', '#f2b705', ['Abbigliamento', 'Sport e bici', 'Tecnologia', 'Regali']),
  cat('altro', 'Altro', '#8a93a8', ['Salute', 'Svago', 'Imprevisti']),
  cat('entrate', 'Entrate', '#22a866', ['Famiglia', 'Lavoro', 'Altro'], true),
];

const local = JSON.parse(localStorage.getItem(KEY) || 'null') || { txs: {}, config: null };
export const state = { txs: local.txs, config: local.config, user: null, cloud: !!firebaseConfig, ready: false, error: '' };

let onChange = () => {};
let fb = null;
let stop = [];

const saveLocal = () => { if (!state.user) localStorage.setItem(KEY, JSON.stringify({ txs: state.txs, config: state.config })); };
const fail = e => { state.error = e.code || e.message; state.ready = true; onChange(); };

export async function init(listener) {
  onChange = listener;
  if (!firebaseConfig) { state.ready = true; return onChange(); }
  try {
    const [app, auth, db] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${SDK}firebase-${m}.js`)));
    const instance = app.initializeApp(firebaseConfig);
    fb = {
      auth, db,
      a: auth.getAuth(instance),
      d: db.initializeFirestore(instance, { localCache: db.persistentLocalCache({ tabManager: db.persistentMultipleTabManager() }) }),
    };
    auth.onAuthStateChanged(fb.a, user => user ? attach(user) : detach());
  } catch (e) { state.ready = true; fail(e); }
}

const configRef = () => fb.db.doc(fb.d, 'users', state.user.uid, 'meta', 'config');
const txRef = id => fb.db.doc(fb.d, 'users', state.user.uid, 'tx', id);

function attach(user) {
  const pending = JSON.parse(localStorage.getItem(KEY) || 'null');
  state.user = user; state.txs = {}; state.config = null; state.ready = false;
  let migrated = false;
  onChange();
  stop = [
    fb.db.onSnapshot(configRef(), { includeMetadataChanges: true }, snap => {
      if (snap.exists()) state.config = snap.data();
      // Solo quando ha risposto il server so se il cloud è davvero vuoto.
      if (!snap.metadata.fromCache && !migrated) {
        migrated = true;
        if (pending) {
          if (!snap.exists() && pending.config) saveConfig(pending.config);
          Object.values(pending.txs).forEach(saveTx);
          localStorage.removeItem(KEY);
        }
      }
      if (snap.exists() || !snap.metadata.fromCache) state.ready = true;
      onChange();
    }, fail),
    fb.db.onSnapshot(fb.db.collection(fb.d, 'users', user.uid, 'tx'), snap => {
      state.txs = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
      onChange();
    }, fail),
  ];
}

function detach() {
  stop.forEach(f => f()); stop = [];
  if (state.user) { state.user = null; state.txs = {}; state.config = null; }
  state.ready = true; onChange();
}

export function login() {
  if (!fb) return;
  fb.auth.signInWithPopup(fb.a, new fb.auth.GoogleAuthProvider()).catch(fail);
}
export const logout = () => fb.auth.signOut(fb.a);

export function saveTx(tx) {
  state.txs[tx.id] = tx;
  if (state.user) fb.db.setDoc(txRef(tx.id), tx).catch(fail);
  saveLocal(); onChange();
}
export function deleteTx(id) {
  delete state.txs[id];
  if (state.user) fb.db.deleteDoc(txRef(id)).catch(fail);
  saveLocal(); onChange();
}
export function saveConfig(config) {
  state.config = config;
  if (state.user) fb.db.setDoc(configRef(), config).catch(fail);
  saveLocal(); onChange();
}
