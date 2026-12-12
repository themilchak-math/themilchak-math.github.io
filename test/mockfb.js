// 테스트 전용 가짜 Firebase (실제 서버에 절대 접속하지 않음)
// test/run.py가 gstatic firebase-app/auth/firestore 주소를 이 파일로 바꿔 끼운다.
// 데이터는 localStorage('__mockdb')에 저장 → 새로고침·다른 화면(admin/index)에서도 이어짐.
const LS = 'localStorage' in globalThis ? globalThis.localStorage : null;
const load = () => { try { return JSON.parse(LS.getItem('__mockdb') || '{}'); } catch (e) { return {}; } };
let DB = load();
const save = () => { try { LS.setItem('__mockdb', JSON.stringify(DB)); } catch (e) { } };
const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const listeners = new Set();
let tick = 0;
const notify = () => { if (tick) return; tick = 1; setTimeout(() => { tick = 0; [...listeners].forEach(l => { try { l(); } catch (e) { console.error(e); } }); }, 0); };
globalThis.__mock = { get db() { return DB; }, reset(d) { DB = d || {}; save(); notify(); }, writes: [] };

/* ---------- app ---------- */
export const initializeApp = (cfg) => ({ name: '[mock]', options: cfg });
export const getApp = () => ({ name: '[mock]' });

/* ---------- auth ---------- */
const mkUser = u => u && Object.assign({}, u, {
  getIdToken: async () => 'mock-token', getIdTokenResult: async () => ({ token: 'mock-token', claims: {} }),
  reload: async () => { }, providerData: [],
});
const authObj = { currentUser: null, _cbs: new Set() };
try { const u = JSON.parse(LS.getItem('__mockuser') || 'null'); authObj.currentUser = mkUser(u); } catch (e) { }
const authFire = () => setTimeout(() => authObj._cbs.forEach(cb => cb(authObj.currentUser)), 0);
export const getAuth = () => authObj;
export const onAuthStateChanged = (a, cb) => { authObj._cbs.add(cb); setTimeout(() => cb(authObj.currentUser), 0); return () => authObj._cbs.delete(cb); };
const setUser = u => { authObj.currentUser = mkUser(u); LS.setItem('__mockuser', JSON.stringify(u)); authFire(); return { user: authObj.currentUser }; };
const accounts = () => DB.__accounts || (DB.__accounts = {});
export const signInWithEmailAndPassword = async (a, email, pw) => {
  const u = accounts()[email];
  if (!u || u.pw !== pw) { const e = new Error('auth/invalid-credential'); e.code = 'auth/invalid-credential'; throw e; }
  return setUser({ uid: u.uid, email, phoneNumber: u.phoneNumber || null });
};
export const createUserWithEmailAndPassword = async (a, email, pw) => {
  if (accounts()[email]) { const e = new Error('auth/email-already-in-use'); e.code = 'auth/email-already-in-use'; throw e; }
  const uid = 'U' + Math.random().toString(36).slice(2, 10); accounts()[email] = { uid, pw }; save();
  return setUser({ uid, email });
};
export const signOut = async () => { authObj.currentUser = null; LS.removeItem('__mockuser'); authFire(); };
export const deleteUser = async () => signOut();
export const updatePassword = async () => { };
export class RecaptchaVerifier { constructor() { } render() { return Promise.resolve(0); } clear() { } verify() { return Promise.resolve('x'); } }
const confirmObj = { confirm: async () => ({ user: authObj.currentUser }) };
export const linkWithPhoneNumber = async () => confirmObj;
export const signInWithPhoneNumber = async () => confirmObj;

/* ---------- firestore: 참조 ---------- */
export const getFirestore = () => ({ type: 'firestore' });
export const initializeFirestore = () => ({ type: 'firestore' });
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
const P = (base, segs) => [base && base.path, ...segs].filter(Boolean).join('/');
const mkDoc = path => ({ type: 'document', path, id: path.split('/').pop(), get parent() { return mkCol(path.split('/').slice(0, -1).join('/')); } });
const mkCol = path => ({ type: 'collection', path, id: path.split('/').pop() });
const rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export function doc(base, ...segs) {
  if (base && base.type === 'collection' && !segs.length) return mkDoc(base.path + '/' + rid());
  return mkDoc(P(base && base.type ? base : null, segs));
}
export function collection(base, ...segs) { return mkCol(P(base && base.type ? base : null, segs)); }
export const collectionGroup = (db, id) => ({ type: 'group', id });

/* ---------- 값 변환 ---------- */
const SENT = '__mocksentinel';
export const arrayUnion = (...v) => ({ [SENT]: 'union', v });
export const arrayRemove = (...v) => ({ [SENT]: 'remove', v });
export const deleteField = () => ({ [SENT]: 'delete' });
export const serverTimestamp = () => ({ [SENT]: 'ts' });
export const increment = n => ({ [SENT]: 'inc', v: n });
export class Timestamp { constructor(s, n) { this.seconds = s; this.nanoseconds = n || 0; } toMillis() { return this.seconds * 1000; } toDate() { return new Date(this.toMillis()); } static now() { return new Timestamp(Math.floor(Date.now() / 1000)); } static fromDate(d) { return new Timestamp(Math.floor(d.getTime() / 1000)); } }
export class FieldPath { constructor(...p) { this.segs = p; } }
export const documentId = () => new FieldPath('__name__');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function applyVal(cur, v) {
  if (v && typeof v === 'object' && v[SENT]) {
    const k = v[SENT];
    if (k === 'union') { const a = Array.isArray(cur) ? cur.slice() : []; v.v.forEach(x => { if (!a.some(y => eq(x, y))) a.push(clone(x)); }); return a; }
    if (k === 'remove') return (Array.isArray(cur) ? cur : []).filter(y => !v.v.some(x => eq(x, y)));
    if (k === 'delete') return undefined;
    if (k === 'ts') return Date.now();
    if (k === 'inc') return (typeof cur === 'number' ? cur : 0) + v.v;
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Timestamp)) { const o = {}; for (const [kk, vv] of Object.entries(v)) { const r = applyVal(undefined, vv); if (r !== undefined) o[kk] = r; } return o; }
  return clone(v);
}
function setPath(obj, segs, v) {
  let o = obj; for (let i = 0; i < segs.length - 1; i++) { if (!o[segs[i]] || typeof o[segs[i]] !== 'object') o[segs[i]] = {}; o = o[segs[i]]; }
  const last = segs[segs.length - 1]; const r = applyVal(o[last], v); if (r === undefined) delete o[last]; else o[last] = r;
}
function mergeInto(cur, data) { for (const [k, v] of Object.entries(data)) { if (v && typeof v === 'object' && !Array.isArray(v) && !v[SENT] && cur[k] && typeof cur[k] === 'object' && !Array.isArray(cur[k])) mergeInto(cur[k], v); else setPath(cur, [k], v); } }
const getField = (o, f) => { const segs = f instanceof FieldPath ? f.segs : String(f).split('.'); return segs.reduce((x, k) => x == null ? undefined : x[k], o); };

/* ---------- 쓰기 ---------- */
const docsOf = () => DB.__docs || (DB.__docs = {});
const log = (op, path, data) => { globalThis.__mock.writes.push({ op, path, data: clone(data), t: Date.now() }); };
function wSet(ref, data, opt) {
  const D = docsOf(); const cur = (opt && (opt.merge || opt.mergeFields)) && D[ref.path] ? D[ref.path] : {};
  if (opt && (opt.merge || opt.mergeFields)) mergeInto(cur, data); else Object.assign(cur, applyVal(undefined, data));
  D[ref.path] = cur; log('set', ref.path, data);
}
function wUpdate(ref, a, ...rest) {
  const D = docsOf(); if (!D[ref.path]) { const e = new Error('not-found: ' + ref.path); e.code = 'not-found'; throw e; }
  const cur = D[ref.path];
  if (a instanceof FieldPath || typeof a === 'string') { const pairs = [a, ...rest]; for (let i = 0; i < pairs.length; i += 2) { const f = pairs[i]; setPath(cur, f instanceof FieldPath ? f.segs : f.split('.'), pairs[i + 1]); } }
  else for (const [k, v] of Object.entries(a)) setPath(cur, k.split('.'), v);
  log('update', ref.path, a);
}
function wDelete(ref) { delete docsOf()[ref.path]; log('delete', ref.path); }
const done = () => { save(); notify(); return Promise.resolve(); };
export const setDoc = async (ref, data, opt) => { wSet(ref, data, opt); return done(); };
export const updateDoc = async (ref, ...a) => { wUpdate(ref, ...a); return done(); };
export const deleteDoc = async ref => { wDelete(ref); return done(); };
export const addDoc = async (col, data) => { const ref = doc(col); wSet(ref, data); await done(); return ref; };
export function writeBatch() {
  const ops = []; const b = {
    set: (r, d, o) => (ops.push(() => wSet(r, d, o)), b), update: (r, ...a) => (ops.push(() => wUpdate(r, ...a)), b),
    delete: r => (ops.push(() => wDelete(r)), b), commit: async () => { ops.forEach(f => f()); return done(); },
  }; return b;
}
export const runTransaction = async (db, fn) => { const t = { get: getDoc, set: (r, d, o) => (wSet(r, d, o), t), update: (r, ...a) => (wUpdate(r, ...a), t), delete: r => (wDelete(r), t) }; const r = await fn(t); await done(); return r; };

/* ---------- 읽기 ---------- */
const snapDoc = path => { const d = docsOf()[path]; const ref = mkDoc(path); return { id: ref.id, ref, exists: () => d !== undefined, data: () => clone(d), get: f => clone(getField(d || {}, f)), metadata: { fromCache: false, hasPendingWrites: false } }; };
export const where = (f, op, v) => ({ k: 'where', f, op, v });
export const orderBy = (f, dir) => ({ k: 'order', f, dir });
export const limit = n => ({ k: 'limit', n });
export const startAfter = (...v) => ({ k: 'noop' });
export const query = (col, ...cs) => ({ type: 'query', col, cs });
function test(d, id, c) {
  const x = c.f instanceof FieldPath && c.f.segs[0] === '__name__' ? id : getField(d, c.f); const v = c.v;
  switch (c.op) {
    case '==': return eq(x, v); case '!=': return !eq(x, v);
    case '<': return x < v; case '<=': return x <= v; case '>': return x > v; case '>=': return x >= v;
    case 'in': return v.some(y => eq(x, y)); case 'not-in': return !v.some(y => eq(x, y));
    case 'array-contains': return Array.isArray(x) && x.some(y => eq(y, v));
    case 'array-contains-any': return Array.isArray(x) && x.some(y => v.some(z => eq(y, z)));
  } return true;
}
function runQuery(q) {
  const col = q.type === 'query' ? q.col : q; const cs = q.type === 'query' ? q.cs : [];
  const D = docsOf(); let out = [];
  for (const p of Object.keys(D)) {
    const parts = p.split('/'); const parent = parts.slice(0, -1).join('/');
    if (col.type === 'group' ? parts[parts.length - 2] !== col.id : parent !== col.path) continue;
    if (cs.filter(c => c.k === 'where').every(c => test(D[p], parts[parts.length - 1], c))) out.push(p);
  }
  for (const c of cs.filter(c => c.k === 'order').reverse()) out.sort((a, b) => { const x = getField(D[a], c.f), y = getField(D[b], c.f); const r = x < y ? -1 : x > y ? 1 : 0; return c.dir === 'desc' ? -r : r; });
  const lim = cs.find(c => c.k === 'limit'); if (lim) out = out.slice(0, lim.n);
  const docs = out.map(snapDoc);
  return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), docChanges: () => docs.map(d => ({ type: 'added', doc: d })), metadata: { fromCache: false, hasPendingWrites: false } };
}
export const getDoc = async ref => snapDoc(ref.path);
export const getDocFromServer = getDoc;
export const getDocFromCache = getDoc;
export const getDocs = async q => runQuery(q);
export const getDocsFromServer = getDocs;
export const getCountFromServer = async q => ({ data: () => ({ count: runQuery(q).size }) });
export function onSnapshot(ref, a, b, c) {
  let next = a, err = b; if (a && typeof a === 'object' && !a.next && typeof b === 'function') { next = b; err = c; }
  if (a && typeof a === 'object' && a.next) { next = a.next; err = a.error; }
  let last = null;
  const fire = () => { const s = ref.type === 'document' ? snapDoc(ref.path) : runQuery(ref); const sig = JSON.stringify(ref.type === 'document' ? s.data() : s.docs.map(d => [d.id, d.data()])); if (sig === last) return; last = sig; try { next(s); } catch (e) { console.error(e); } };
  const l = () => fire(); listeners.add(l); setTimeout(fire, 0);
  return () => listeners.delete(l);
}
export const enableIndexedDbPersistence = async () => { };
export const disableNetwork = async () => { };
export const enableNetwork = async () => { };
export const terminate = async () => { };
export const clearIndexedDbPersistence = async () => { };
