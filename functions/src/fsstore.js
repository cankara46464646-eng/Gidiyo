// Firestore deposu: çekirdek işleyicilerin beklediği arayüzü firebase-admin ile sağlar.
import { FieldValue } from 'firebase-admin/firestore';

const donustur = obj => {
  const o = {};
  for (const [k, v] of Object.entries(obj)) o[k] = v && typeof v === 'object' && '__inc' in v ? FieldValue.increment(v.__inc) : v;
  return o;
};

export function fsStore(db) {
  const ref = p => db.doc(p);
  return {
    now: () => Date.now(),
    id: () => db.collection('_').doc().id,
    inc: n => ({ __inc: n }),
    async get(p) { const s = await ref(p).get(); return s.exists ? s.data() : null; },
    async set(p, v, o) { await ref(p).set(donustur(v), o?.merge ? { merge: true } : {}); },
    async update(p, v) { await ref(p).update(donustur(v)); },
    async del(p) { await ref(p).delete(); },
    async query(c, kosullar = [], o = {}) {
      let q = db.collection(c);
      for (const [f, op, val] of kosullar) q = q.where(f, op, val);
      if (o.orderBy) q = q.orderBy(o.orderBy, o.desc ? 'desc' : 'asc');
      if (o.limit) q = q.limit(o.limit);
      const s = await q.get();
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async tx(fn) {
      return db.runTransaction(async tr => fn({
        get: async p => { const s = await tr.get(ref(p)); return s.exists ? s.data() : null; },
        set: (p, v, o) => { tr.set(ref(p), donustur(v), o?.merge ? { merge: true } : {}); },
        update: (p, v) => { tr.update(ref(p), donustur(v)); }
      }));
    }
  };
}
