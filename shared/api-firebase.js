// Gerçek sunucu: Firebase Auth (SMS koduyla özel giriş), Firestore, Functions, Storage
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithCustomToken, signOut } from 'firebase/auth';
import { initializeFirestore, doc, onSnapshot, collection, query, where, orderBy, limit, getDocs, updateDoc, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { FIREBASE, FN_BOLGE } from './env.js';
import { DEFAULT_CONFIG, birlestir } from '../functions/src/core.js';

async function kucult(dosya) {
  if (!dosya.type.startsWith('image/') || dosya.size < 900 * 1024) return dosya;
  const bmp = await createImageBitmap(dosya);
  const o = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * o); c.height = Math.round(bmp.height * o);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b || dosya), 'image/jpeg', 0.82));
}

export function olustur(app) {
  const fb = initializeApp(FIREBASE);
  const auth = initializeAuth(fb, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const db = initializeFirestore(fb, {});
  const fns = getFunctions(fb, FN_BOLGE);
  const st = getStorage(fb);
  const call = async (ad, veri) => (await httpsCallable(fns, ad, { timeout: 30000 })(veri || {})).data;
  const sorgu = (c, kos = [], o = {}) => {
    const p = kos.map(([f, op, v]) => where(f, op, v));
    if (o.orderBy) p.push(orderBy(o.orderBy, o.desc ? 'desc' : 'asc'));
    if (o.limit) p.push(limit(o.limit));
    return query(collection(db, c), ...p);
  };
  return {
    deneme: false,
    onAuth(cb) {
      return onAuthStateChanged(auth, async u => {
        if (!u) { cb(null); return; }
        const t = await u.getIdTokenResult();
        cb({ uid: u.uid, tel: (u.phoneNumber || '').replace(/^\+90/, ''), admin: t.claims.admin === true });
      });
    },
    sendOtp: tel => call('sendOtp', { tel }),
    async verifyOtp(tel, kod) { const r = await call('verifyOtp', { tel, kod, app }); await signInWithCustomToken(auth, r.token); },
    signOut: () => signOut(auth),
    watchConfig(cb) { return onSnapshot(doc(db, 'config/app'), s => cb(birlestir(DEFAULT_CONFIG, s.exists() ? s.data() : {})), () => cb(DEFAULT_CONFIG)); },
    saveConfig: cfg => setDoc(doc(db, 'config/app'), cfg),
    call,
    watchDoc(p, cb, hata) { return onSnapshot(doc(db, p), s => cb(s.exists() ? { id: s.id, ...s.data() } : null), e => { console.warn(p, e); hata?.(e); }); },
    watchQuery(c, kos, o, cb, hata) { return onSnapshot(sorgu(c, kos, o), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => { console.warn(c, e); hata?.(e); }); },
    async getQuery(c, kos, o) { const s = await getDocs(sorgu(c, kos, o)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    updateDoc: (p, v) => updateDoc(doc(db, p), v),
    async upload(p, dosya) { const k = await kucult(dosya); await uploadBytes(ref(st, p), k, { contentType: k.type || dosya.type }); return p; },
    fileUrl: p => getDownloadURL(ref(st, p))
  };
}
