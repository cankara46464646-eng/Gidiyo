// Deneme modu API'si: Firebase yerine tarayıcıdaki deneme sunucusunu kullanır.
// Deneme başlatıcısının içinde açılınca (yolcu + sürücü + yönetim aynı anda) ortak sunucuyu paylaşır.
import { denemeSunucusu } from './deneme-sunucu.js';
import { DEFAULT_CONFIG, birlestir, AppError } from '../functions/src/core.js';

// Başlatıcının içindeyken "Deneme modu" rozetine dokununca uygulama seçici açılır (yolcu / sürücü / yönetim)
try {
  if (window.parent !== window && window.parent.__gidiyoDeneme) {
    document.documentElement.classList.add('dn-icinde');
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-dn-sec]')) return;
      e.preventDefault();
      window.parent.postMessage({ gidiyo: 'uygulama-sec' }, location.origin);
    });
  }
} catch { /* farklı köken */ }

function sunucuBul() {
  try { if (window.parent !== window && window.parent.__gidiyoDeneme) return window.parent.__gidiyoDeneme; } catch { /* farklı köken */ }
  return (window.__gidiyoDeneme ||= denemeSunucusu());
}

const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ORNEK_BELGE = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="380"><rect width="600" height="380" rx="24" fill="#F3F5F3"/><rect x="30" y="30" width="160" height="200" rx="14" fill="#E2E6E2"/><rect x="220" y="60" width="320" height="22" rx="8" fill="#D5DBD5"/><rect x="220" y="110" width="260" height="18" rx="8" fill="#E2E6E2"/><rect x="220" y="150" width="290" height="18" rx="8" fill="#E2E6E2"/><text x="300" y="320" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#5E655F">Örnek belge</text></svg>');

async function kucult(dosya) {
  if (!dosya.type.startsWith('image/')) return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(dosya); });
  const bmp = await createImageBitmap(dosya);
  const o = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * o); c.height = Math.round(bmp.height * o);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

export function olustur(app) {
  const sv = sunucuBul();
  const S = sv.S;
  const auth = new Set();
  const izleyiciler = new Set();
  const izle = (hesapla, cb) => {
    let son;
    const calis = async () => {
      try { const v = await hesapla(); if (!esit(v, son)) { son = v; cb(v); } }
      catch (e) { console.warn(e); }
    };
    let bekleyen = false;
    const tetik = () => { if (bekleyen) return; bekleyen = true; queueMicrotask(() => { bekleyen = false; calis(); }); };
    const birak = S.subscribe(tetik);
    izleyiciler.add(birak);
    sv.hazir.then(calis);
    return () => { birak(); izleyiciler.delete(birak); };
  };
  addEventListener('pagehide', () => izleyiciler.forEach(f => f()));
  const kullanici = () => { const o = sv.oturum(app); return o ? { uid: o.uid, tel: o.tel, admin: !!o.admin } : null; };
  const hataCevir = e => { if (e instanceof AppError || e?.code) { const x = new Error(e.message); x.code = e.code; return x; } return e; };

  return {
    deneme: true,
    onAuth(cb) { auth.add(cb); cb(kullanici()); return () => auth.delete(cb); },
    async sendOtp(tel) {
      try { await sv.cagir(app, 'sendOtp', { tel }); }
      catch (e) { throw hataCevir(e); }
      return { denemeKod: sv.smsler.at(-1)?.kod || null };
    },
    async verifyOtp(tel, kod) {
      try { await sv.girisYap(app, tel, kod); } catch (e) { throw hataCevir(e); }
      auth.forEach(f => f(kullanici()));
    },
    async signOut() { sv.cikis(app); auth.forEach(f => f(null)); },
    watchConfig(cb) { return izle(async () => birlestir(DEFAULT_CONFIG, (await S.get('config/app')) || {}), cb); },
    async saveConfig(cfg) { await S.set('config/app', cfg); },
    async call(ad, veri) { try { return await sv.cagir(app, ad, veri); } catch (e) { throw hataCevir(e); } },
    watchDoc(p, cb) { return izle(async () => { const v = await S.get(p); return v ? { id: p.split('/').pop(), ...v } : null; }, cb); },
    watchQuery(c, kos, o, cb) { return izle(() => S.query(c, kos, o), cb); },
    getQuery: (c, kos, o) => S.query(c, kos, o),
    updateDoc: (p, v) => S.update(p, v),
    async upload(p, dosya) { await S.set(`dosyalar/${encodeURIComponent(p)}`, { url: await kucult(dosya) }); return p; },
    async fileUrl(p) { if (p === 'ornek') return ORNEK_BELGE; return (await S.get(`dosyalar/${encodeURIComponent(p)}`))?.url || ORNEK_BELGE; },
    // yalnızca deneme modunda
    async denemeKod(tripId) { return S.get(`trips/${tripId}/gizli/kod`); },
    odemeTamamla: id => sv.odemeTamamla(id),
    smsDinle: f => sv.smsDinle(f),
    sifirla: () => sv.sifirla()
  };
}
