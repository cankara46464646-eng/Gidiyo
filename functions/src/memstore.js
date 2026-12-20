// Bellek içi depo: deneme modu (tarayıcı) ve testler için. Firestore ile aynı arayüzü sunar.
const kopya = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function karsilastir(a, op, b) {
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case 'in': return Array.isArray(b) && b.includes(a);
    case 'array-contains': return Array.isArray(a) && a.includes(b);
    default: throw new Error('Desteklenmeyen işlem: ' + op);
  }
}

export class MemStore {
  constructor({ clock = () => Date.now(), data = {} } = {}) {
    this.d = data;
    this.clock = clock;
    this.subs = new Set();
    this.kilit = Promise.resolve();
  }
  now() { return this.clock(); }
  id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  inc(n) { return { __inc: n }; }
  uygula(eski, yama) {
    const o = { ...(eski || {}) };
    for (const [k, v] of Object.entries(yama)) {
      if (v && typeof v === 'object' && '__inc' in v) o[k] = (Number(o[k]) || 0) + v.__inc;
      else o[k] = kopya(v);
    }
    return o;
  }
  async get(p) { return this.d[p] ? kopya(this.d[p]) : null; }
  async set(p, v, opt) {
    this.d[p] = opt?.merge ? this.uygula(this.d[p], v) : this.uygula({}, v);
    this.yay(p);
  }
  async update(p, v) {
    if (!this.d[p]) { const e = new Error('Belge bulunamadı: ' + p); e.code = 'not-found'; throw e; }
    this.d[p] = this.uygula(this.d[p], v);
    this.yay(p);
  }
  async del(p) { delete this.d[p]; this.yay(p); }
  async query(koleksiyon, kosullar = [], opt = {}) {
    const derinlik = koleksiyon.split('/').length + 1;
    let satirlar = Object.entries(this.d)
      .filter(([k]) => k.startsWith(koleksiyon + '/') && k.split('/').length === derinlik)
      .map(([k, v]) => ({ id: k.split('/').pop(), ...kopya(v) }));
    for (const [alan, op, deger] of kosullar) satirlar = satirlar.filter(r => karsilastir(r[alan], op, deger));
    if (opt.orderBy) {
      const y = opt.desc ? -1 : 1;
      satirlar.sort((a, b) => (a[opt.orderBy] === b[opt.orderBy] ? 0 : (a[opt.orderBy] > b[opt.orderBy] ? 1 : -1) * y));
    }
    if (opt.limit) satirlar = satirlar.slice(0, opt.limit);
    return satirlar;
  }
  async tx(fn) {
    const onceki = this.kilit;
    let birak;
    this.kilit = new Promise(r => (birak = r));
    await onceki;
    try {
      const yazilar = [];
      const t = {
        get: p => this.get(p),
        set: (p, v, o) => { yazilar.push(['set', p, v, o]); },
        update: (p, v) => { yazilar.push(['update', p, v]); }
      };
      const sonuc = await fn(t);
      for (const [tur, p, v, o] of yazilar) {
        if (tur === 'set') await this.set(p, v, o);
        else await this.update(p, v);
      }
      return sonuc;
    } finally { birak(); }
  }
  yay(p) { for (const s of this.subs) { try { s(p); } catch (e) { console.error(e); } } }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
}
