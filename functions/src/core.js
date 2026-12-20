// Gidiyo iş kuralları — sunucu (Firebase Functions) ve deneme modu (tarayıcı) aynı kodu kullanır.
// Depo (S) arayüzü: get(yol), set(yol, veri, {merge}), update(yol, yama), del(yol),
// query(koleksiyon, [[alan, op, değer]], {orderBy, desc, limit}), tx(async t => ...), now(), id(), inc(n)
// Servisler (svc): sms(tel, mesaj), route(a, b), uidForTel(tel), takipUrl(token), iyzicoInit(...), testTel, testKod
import { geohashForLocation, geohashQueryBounds, distanceBetween } from 'geofire-common';

export class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const hata = (code, msg) => { throw new AppError(code, msg); };

export const DEFAULT_CONFIG = {
  sinif: {
    eko: { ad: 'Ekonomik', aciklama: 'Uygun fiyatlı günlük yolculuk', acik: true, acilis: 40, km: 22, dk: 2, kisi: 4 },
    prem: { ad: 'Premium', aciklama: 'Konforlu, üst sınıf araç', acik: true, acilis: 60, km: 30, dk: 3, kisi: 4 },
    moto: { ad: 'Motosiklet', aciklama: 'Trafiğe takılmadan, tek kişi', acik: true, acilis: 25, km: 14, dk: 1, kisi: 1 },
    // taksi pazarlıkla değil belediyenin taksimetre tarifesiyle ücretlendirilir (varsayılan: Kahramanmaraş 2026 tarifesi)
    taksi: { ad: 'Taksi', aciklama: 'Sarı taksi, taksimetreyle', acik: true, taksimetre: true, acilis: 45, km: 45, dk: 0, indiBindi: 135, bekleme: 2, kisi: 4 }
  },
  kurye: { acik: true, acilis: 50, km: 15, boy: { zarf: 0, kucuk: 15, orta: 35, buyuk: 90 } },
  minOran: 80,
  maxOran: 200,
  paket: {
    // taksiFiyat: ticari taksi sürücüleri için ayrı fiyat (boşsa normal fiyat)
    gunluk: { ad: 'Günlük', fiyat: 149, taksiFiyat: 99, gun: 1, acik: true },
    haftalik: { ad: 'Haftalık', fiyat: 749, taksiFiyat: 499, gun: 7, acik: true }
  },
  sehirler: [{ id: 'kahramanmaras', ad: 'Kahramanmaraş', acik: true, lat: 37.5753, lng: 36.9228, yaricap: 25 }],
  aramaYaricapKm: 6,
  aramaSuresiDk: 8,
  haberVerSuresiDk: 30,
  destek: { tel: '', eposta: '' },
  // Davet: davet koduyla başvuran sürücü onaylanınca ücretsiz paket günü alır; davet eden sürücüyse o da gün kazanır
  davet: { acik: true, yeniGun: 3, davetciGun: 1 },
  // Yolcu ana ekranındaki kampanya şeridi (yönetimden değişir)
  kampanya: { acik: true, metin: 'Taksici tanıdığın var mı? Davet et, 3 gün ücretsiz çalışsın', buton: 'Davet et' }
};

export const BOYLAR = {
  zarf: { ad: 'Zarf', aciklama: 'Belge, anahtar' },
  kucuk: { ad: 'Küçük', aciklama: 'Ayakkabı kutusu kadar' },
  orta: { ad: 'Orta', aciklama: '10 kg’a kadar' },
  buyuk: { ad: 'Büyük', aciklama: 'Koli, eşya · araçlı kurye' }
};
export const AKTIF_DURUMLAR = ['araniyor', 'yolda', 'geldi', 'yolculukta', 'odeme'];
// Puanlamada seçilebilen kısa övgüler
export const ETIKET_SURUCU = { guleryuz: 'Güler yüzlü', temiz: 'Temiz araç', guvenli: 'Güvenli sürüş', yol: 'Yolu iyi biliyor', dakik: 'Dakik', sohbet: 'Keyifli sohbet' };
export const ETIKET_YOLCU = { kibar: 'Kibar', dakik: 'Dakik', temiz: 'Temiz', sohbet: 'Keyifli sohbet', konum: 'Doğru konumdaydı' };
export const HAZIR_MESAJ = {
  yolcu: ['Geliyorum', 'Alış noktasındayım', 'Birkaç dakika gecikeceğim', 'Neredesin?'],
  surucu: ['Yoldayım, geliyorum', 'Geldim, seni bekliyorum', 'Trafik var, birkaç dakika gecikeceğim', 'Neredesin?']
};
const etiketSuz = (l, izinli) => [...new Set((Array.isArray(l) ? l : []).filter(x => typeof x === 'string' && x in izinli))].slice(0, 6);

export const DURUM_ADI = {
  planli: 'Planlandı', araniyor: 'Sürücü aranıyor', bulunamadi: 'Sürücü bulunamadı', yolda: 'Sürücü yolda',
  geldi: 'Sürücü geldi', yolculukta: 'Yolculukta', odeme: 'Ödeme', tamamlandi: 'Tamamlandı', iptal: 'İptal edildi'
};

/* ---------- yardımcılar ---------- */
export function birlestir(taban, ek) {
  if (Array.isArray(taban) || Array.isArray(ek)) return ek === undefined ? taban : ek;
  if (taban && typeof taban === 'object' && ek && typeof ek === 'object') {
    const o = { ...taban };
    for (const k of Object.keys(ek)) o[k] = birlestir(taban[k], ek[k]);
    return o;
  }
  return ek === undefined ? taban : ek;
}
export const rnd5 = v => Math.max(5, Math.round(v / 5) * 5);
export const yuvarla1 = v => Math.round(v * 10) / 10;
export function normTel(t) {
  let n = String(t ?? '').replace(/\D/g, '');
  if (n.startsWith('90') && n.length === 12) n = n.slice(2);
  if (n.startsWith('0')) n = n.slice(1);
  return /^5\d{9}$/.test(n) ? n : null;
}
export function tcknGecerli(t) {
  const s = String(t ?? '');
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const d = [...s].map(Number);
  const tek = d[0] + d[2] + d[4] + d[6] + d[8], cift = d[1] + d[3] + d[5] + d[7];
  if (((tek * 7 - cift) % 10 + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
export function plakaGecerli(p) {
  return /^(0[1-9]|[1-7]\d|8[01])\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,5}$/.test(String(p ?? '').toLocaleUpperCase('tr').trim());
}
// başvuruda istenen belgeler; ticari taksi için belediyenin taksi çalışma belgesi de istenir
export const belgeListesi = tip => ['ehliyet', 'kimlik', 'adliSicil', 'ruhsat', 'aracFoto', ...(tip === 'taksi' ? ['taksiBelge'] : [])];
export const kmArasi = (a, b) => distanceBetween([a.lat, a.lng], [b.lat, b.lng]);
export function sehirBul(cfg, p) {
  return (cfg.sehirler || []).find(s => s.acik && kmArasi(p, s) <= (s.yaricap || 25)) || null;
}
export function oner(cfg, sinif, km, dk) {
  const s = cfg.sinif[sinif];
  return rnd5(s.acilis + s.km * km + s.dk * dk);
}
// Taksimetre tahmini: en az indi-bindi ücreti; üst sınır trafik ve bekleme payıyla
export function taksiTahmin(cfg, km, dk) {
  const s = cfg.sinif.taksi;
  const taban = Math.max(s.indiBindi || 0, s.acilis + s.km * km);
  const alt = rnd5(taban);
  const ust = Math.max(alt + 5, rnd5(taban * 1.12 + (s.bekleme || 0) * dk * 0.35));
  return { alt, ust };
}
export const taksimetreli = (cfg, sinif) => !!cfg.sinif[sinif]?.taksimetre;
export const paketFiyati = (p, dr) => (dr?.arac?.tip === 'taksi' && Number(p?.taksiFiyat) > 0 ? Number(p.taksiFiyat) : p.fiyat);
export function onerKurye(cfg, boy, km) {
  const k = cfg.kurye;
  return rnd5(k.acilis + k.km * km + (k.boy[boy] || 0));
}
export function sinirlar(cfg, onerilen) {
  return {
    min: Math.max(5, Math.ceil(onerilen * cfg.minOran / 100 / 5) * 5),
    max: Math.floor(onerilen * cfg.maxOran / 100 / 5) * 5
  };
}
export function aracSiniflari(d) {
  const t = d?.arac?.tip;
  if (t === 'otomobil') return d.premium ? ['eko', 'prem'] : ['eko'];
  if (t === 'motosiklet') return ['moto'];
  if (t === 'taksi') return ['taksi'];
  return [];
}
export function alabilir(d, trip) {
  const t = d?.arac?.tip;
  if (trip.tip === 'kurye') return trip.paketBoy === 'buyuk' ? t === 'otomobil' : (t === 'otomobil' || t === 'motosiklet');
  return aracSiniflari(d).includes(trip.sinif);
}
export const puanOrt = d => (d?.puanSayi ? Math.round((d.puanToplam / d.puanSayi) * 10) / 10 : 5);
export const kisaAd = (ad, soyad) => `${(ad || '').trim()} ${soyad ? soyad.trim()[0].toLocaleUpperCase('tr') + '.' : ''}`.trim();
function rastgeleSayi(max) {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] % max;
}
export const kod4 = () => String(1000 + rastgeleSayi(9000));
export const kod6 = () => String(100000 + rastgeleSayi(900000));
export function rastgeleMetin(n) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += abc[rastgeleSayi(abc.length)];
  return s;
}
export async function sha(s) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const metin = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
function nokta(p) {
  const lat = Number(p?.lat), lng = Number(p?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) hata('invalid-argument', 'Konum bilgisi geçersiz.');
  return { lat, lng };
}
const girisli = ctx => { if (!ctx?.uid) hata('unauthenticated', 'Önce giriş yapmalısın.'); };
const yonetici = ctx => { girisli(ctx); if (!ctx.admin) hata('permission-denied', 'Bu işlem için yetkin yok.'); };
// Davet kodu: karışmayan harflerden 6 karakter (0/O, 1/I yok), kullanıcı kimliğinden türetilir
const KOD_HARF = 'ABCDEFGHJKLMNPRSTUVYZ23456789';
export function davetKoduUret(uid, ek = 0) {
  let h = 2166136261 + ek * 7919;
  for (const c of String(uid)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  let k = '';
  for (let i = 0; i < 6; i++) { k += KOD_HARF[h % KOD_HARF.length]; h = Math.floor(h / KOD_HARF.length) || (Math.imul(h + i + 7, 2654435761) >>> 0); }
  return k;
}
export const davetKoduTemizle = k => String(k ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
async function hediyeGun(S, uid, gun, sebep) {
  const dr = await S.get(`drivers/${uid}`);
  if (!dr || dr.durum !== 'onayli' || !(gun > 0)) return false;
  const now = S.now(), id = S.id();
  await S.set(`payments/${id}`, { uid, surucuAd: `${dr.ad} ${dr.soyad}`.trim(), tel: dr.tel || null, tip: 'davet', paketAd: sebep, gun, fiyat: 0, durum: 'basarili', yontem: 'davet', olusturma: now, guncelleme: now });
  await S.update(`drivers/${uid}`, { paketBitis: Math.max(now, dr.paketBitis || 0) + gun * 864e5, paketTip: sebep });
  return true;
}

export async function ayarlar(S) { return birlestir(DEFAULT_CONFIG, (await S.get('config/app')) || {}); }
function aktifSurucu(dr, now) {
  if (!dr) hata('failed-precondition', 'Sürücü kaydın bulunamadı.');
  if (dr.durum !== 'onayli') hata('failed-precondition', 'Başvurun henüz onaylanmadı.');
  if (!(dr.paketBitis > now)) hata('failed-precondition', 'Aktif paketin yok. Talep almak için paket al.');
}

/* ---------- bildirim metinleri ---------- */
export function bildirim(once, sonra) {
  if (!once || once.durum === sonra.durum) return null;
  const k = sonra.tip === 'kurye';
  const d = sonra.surucu;
  switch (sonra.durum) {
    case 'yolda': return { kime: 'yolcu', baslik: k ? 'Kuryen yolda' : 'Sürücün yolda', metin: d ? `${d.ad} · ${d.arac?.renk || ''} ${d.arac?.marka || ''} ${d.arac?.model || ''} · ${d.arac?.plaka || ''}`.replace(/\s+/g, ' ') : '' };
    case 'geldi': return { kime: 'yolcu', baslik: k ? 'Kuryen geldi' : 'Sürücün geldi', metin: k ? 'Paketini kuryeye teslim et.' : 'Araca binince yolculuk kodunu sürücüne söyle.' };
    case 'odeme': return { kime: 'yolcu', baslik: 'Vardın', metin: `Ödeme: ${sonra.teklif} ₺ · ${sonra.odeme === 'nakit' ? 'Nakit' : 'IBAN'}` };
    case 'tamamlandi': return { kime: 'yolcu', baslik: k ? 'Paketin teslim edildi' : 'Yolculuk tamamlandı', metin: 'Puan vermeyi unutma.' };
    case 'bulunamadi': return { kime: 'yolcu', baslik: 'Sürücü bulunamadı', metin: 'Teklifini artırıp tekrar deneyebilirsin.' };
    case 'araniyor':
      if (once.durum === 'planli') return { kime: 'yolcu', baslik: 'Planlı yolculuğun başladı', metin: 'Teklifin sürücülere gönderildi.' };
      if (once.surucuId) return { kime: 'yolcu', baslik: 'Sürücü yolculuğu iptal etti', metin: 'Senin için yeni sürücü arıyoruz.' };
      return null;
    case 'iptal':
      if (sonra.iptalEden === 'yonetim') return [{ kime: 'yolcu', baslik: 'Yolculuğun kapatıldı', metin: 'Destek ekibimiz bu yolculuğu kapattı.' }, ...(once.surucuId ? [{ kime: 'surucu', baslik: 'Yolculuk kapatıldı', metin: 'Destek ekibimiz bu yolculuğu kapattı.' }] : [])];
      return once.surucuId && sonra.iptalEden === 'yolcu' ? { kime: 'surucu', baslik: 'Yolculuk iptal edildi', metin: 'Yolcu yolculuğu iptal etti.' } : null;
    default: return null;
  }
}

/* ---------- işleyiciler ---------- */
export const H = {
  async sendOtp(ctx, d, { S, svc }) {
    const tel = normTel(d?.tel);
    if (!tel) hata('invalid-argument', 'Geçerli bir cep telefonu numarası gir.');
    if (svc.testTel && tel === svc.testTel) return { ok: true };
    const now = S.now(), yol = `otp/${tel}`;
    const o = (await S.get(yol)) || {};
    if (o.son && now - o.son < 60000) hata('resource-exhausted', 'Yeni kod istemek için biraz bekle.');
    const saatte = o.saatBas && now - o.saatBas < 3600000 ? (o.saatSayi || 0) : 0;
    if (saatte >= 5) hata('resource-exhausted', 'Çok fazla kod istendi. Bir saat sonra tekrar dene.');
    const kod = kod6();
    await S.set(yol, { hash: await sha(`${tel}:${kod}`), son: now, bitis: now + 180000, deneme: 0, saatBas: saatte ? o.saatBas : now, saatSayi: saatte + 1 });
    await svc.sms(tel, `Gidiyo giriş kodun: ${kod}. Bu kodu kimseyle paylaşma.`, { kod });
    return { ok: true };
  },

  async verifyOtp(ctx, d, { S, svc }) {
    const tel = normTel(d?.tel), kod = String(d?.kod ?? '').trim(), app = ['surucu', 'yonetim'].includes(d?.app) ? d.app : 'yolcu';
    if (!tel || !/^\d{6}$/.test(kod)) hata('invalid-argument', 'Kodu 6 haneli olarak gir.');
    const test = svc.testTel && tel === svc.testTel;
    if (test) {
      if (kod !== svc.testKod) hata('invalid-argument', 'Kod hatalı.');
    } else {
      const yol = `otp/${tel}`, o = await S.get(yol), now = S.now();
      if (!o || now > o.bitis) hata('deadline-exceeded', 'Kodun süresi doldu. Yeni kod iste.');
      if (o.deneme >= 5) hata('resource-exhausted', 'Çok fazla hatalı deneme. Yeni kod iste.');
      if (o.hash !== await sha(`${tel}:${kod}`)) {
        await S.update(yol, { deneme: S.inc(1) });
        hata('invalid-argument', 'Kod hatalı.');
      }
      await S.del(yol);
    }
    const uid = await svc.uidForTel(tel);
    const now = S.now();
    if (app === 'yolcu') {
      if (!(await S.get(`users/${uid}`))) await S.set(`users/${uid}`, { tel, ad: '', soyad: '', olusturma: now, puanToplam: 0, puanSayi: 0, yolculukSayisi: 0 });
    } else if (app === 'surucu' && !(await S.get(`drivers/${uid}`))) {
      await S.set(`drivers/${uid}`, { tel, ad: '', soyad: '', durum: 'yeni', olusturma: now, online: false, aktifYolculuk: null, paketBitis: 0, puanToplam: 0, puanSayi: 0, yolculukSayisi: 0, toplamKazanc: 0, premium: false });
    }
    return { uid };
  },

  async quote(ctx, d, { S, svc }) {
    girisli(ctx);
    const cfg = await ayarlar(S);
    const a = nokta(d?.alis), b = nokta(d?.varis);
    const tip = d?.tip === 'kurye' ? 'kurye' : 'yolculuk';
    const sehir = sehirBul(cfg, a);
    if (!sehir) hata('failed-precondition', 'Bulunduğun bölgede Gidiyo henüz hizmet vermiyor.');
    const kus = kmArasi(a, b);
    if (kus < 0.15) hata('invalid-argument', 'Varış noktası alış noktasına çok yakın.');
    if (kus > 120) hata('invalid-argument', 'Şehirler arası yolculuk şimdilik yok.');
    if (tip === 'kurye' && (!cfg.kurye.acik || !sehirBul(cfg, b))) hata('failed-precondition', 'Kurye yalnızca şehir içinde gönderim yapar.');
    const r = await svc.route(a, b);
    const km = Math.max(0.3, yuvarla1(r.km)), dk = Math.max(1, Math.round(r.dk));
    const fiyat = {};
    let taksi = null;
    if (tip === 'yolculuk') {
      for (const k of Object.keys(cfg.sinif)) {
        if (!cfg.sinif[k].acik) continue;
        if (taksimetreli(cfg, k)) { taksi = taksiTahmin(cfg, km, dk); fiyat[k] = taksi.alt; }
        else fiyat[k] = oner(cfg, k, km, dk);
      }
    }
    else for (const k of Object.keys(cfg.kurye.boy)) fiyat[k] = onerKurye(cfg, k, km);
    if (!Object.keys(fiyat).length) hata('failed-precondition', 'Şu an açık hizmet yok.');
    const id = S.id();
    await S.set(`quotes/${id}`, { uid: ctx.uid, tip, a, b, km, dk, poly: r.poly || null, path: r.path || null, fiyat, taksi, sehir: sehir.id, bitis: S.now() + 15 * 60000 });
    const sinir = {};
    for (const k of Object.keys(fiyat)) sinir[k] = sinirlar(cfg, fiyat[k]);
    return { quoteId: id, km, dk, poly: r.poly || null, path: r.path || null, fiyat, sinir, taksi, sehir: sehir.id };
  },

  async createTrip(ctx, d, { S, svc }) {
    girisli(ctx);
    const now = S.now();
    const q = await S.get(`quotes/${d?.quoteId}`);
    if (!q || q.uid !== ctx.uid || q.bitis < now) hata('failed-precondition', 'Fiyat bilgisi eskidi. Rotayı tekrar seç.');
    const cfg = await ayarlar(S);
    const u = await S.get(`users/${ctx.uid}`);
    if (!u?.ad) hata('failed-precondition', 'Önce profilinden adını gir.');
    const kurye = q.tip === 'kurye';
    let sinif = null, paketBoy = null, onerilen;
    if (kurye) {
      paketBoy = d?.paketBoy;
      if (!(paketBoy in q.fiyat)) hata('invalid-argument', 'Paket boyutunu seç.');
      onerilen = q.fiyat[paketBoy];
    } else {
      sinif = d?.sinif;
      if (!cfg.sinif[sinif]?.acik || !(sinif in q.fiyat)) hata('invalid-argument', 'Bu araç tipi şu an kullanılamıyor.');
      onerilen = q.fiyat[sinif];
    }
    const taksimetre = !kurye && taksimetreli(cfg, sinif);
    let teklif;
    if (taksimetre) teklif = onerilen; // taksimetreyle ödenir, pazarlık yok
    else {
      teklif = Math.round(Number(d?.teklif));
      const sn = sinirlar(cfg, onerilen);
      if (!Number.isFinite(teklif) || teklif < sn.min) hata('invalid-argument', `Teklifin en az ${sn.min} ₺ olabilir.`);
      if (teklif > sn.max) hata('invalid-argument', `Teklifin en fazla ${sn.max} ₺ olabilir.`);
    }
    // taksi: nakit ya da taksideki POS ile kart; diğerleri: nakit ya da IBAN
    const odeme = taksimetre ? (d?.odeme === 'kart' ? 'kart' : 'nakit') : (d?.odeme === 'iban' ? 'iban' : 'nakit');
    let plan = null;
    if (d?.planZaman) {
      if (kurye) hata('invalid-argument', 'Kurye için planlama şimdilik yok.');
      plan = Math.round(Number(d.planZaman));
      if (!(plan >= now + 25 * 60000 && plan <= now + 7 * 864e5)) hata('invalid-argument', 'Planlı yolculuk en az 30 dakika, en fazla 7 gün sonrası için olabilir.');
    }
    let alici = null, aliciTel = null;
    if (kurye) {
      const ad = metin(d?.alici?.ad, 60);
      aliciTel = normTel(d?.alici?.tel);
      if (ad.length < 2) hata('invalid-argument', 'Alıcının adını yaz.');
      if (!aliciTel) hata('invalid-argument', 'Alıcının cep telefonunu doğru yaz.');
      alici = { ad };
    }
    if (!plan) {
      const aktif = await S.query('trips', [['yolcuId', '==', ctx.uid], ['aktif', '==', true]], { limit: 1 });
      if (aktif.length) hata('failed-precondition', 'Devam eden bir yolculuğun var.');
    }
    const id = S.id();
    const t = {
      tip: q.tip, yolcuId: ctx.uid, yolcuAd: kisaAd(u.ad, u.soyad), yolcuPuan: puanOrt(u), sehir: q.sehir,
      alis: { ...q.a, adres: metin(d?.alisAdres, 140) || 'Konum' }, varis: { ...q.b, adres: metin(d?.varisAdres, 140) || 'Varış noktası' },
      alisGeohash: geohashForLocation([q.a.lat, q.a.lng]), mesafeKm: q.km, sureDk: q.dk, poly: q.poly, path: q.path,
      sinif: kurye ? 'kurye' : sinif, paketBoy, kuryeArac: kurye ? (paketBoy === 'buyuk' ? 'otomobil' : 'motosiklet') : null, alici,
      onerilen, teklif, odeme, taksimetre, tahmin: taksimetre ? (q.taksi || { alt: onerilen, ust: onerilen }) : null, haberVer: !!d?.haberVer, durum: plan ? 'planli' : 'araniyor', aktif: !plan,
      olusturma: now, guncelleme: now, aramaBitis: plan ? null : now + (d?.haberVer ? cfg.haberVerSuresiDk : cfg.aramaSuresiDk) * 60000,
      planZaman: plan, takip: rastgeleMetin(20), surucuId: null, surucu: null, iptalSayisi: 0, kodHata: 0
    };
    await S.set(`trips/${id}`, t);
    await S.set(`trips/${id}/gizli/kod`, { kod: kod4(), teslimKodu: kurye ? kod4() : null, aliciTel });
    await S.del(`quotes/${d.quoteId}`);
    return { tripId: id };
  },

  async raiseOffer(ctx, d, { S }) {
    girisli(ctx);
    const cfg = await ayarlar(S);
    const miktar = Math.round(Number(d?.miktar ?? 0));
    if (!(miktar >= 0 && miktar <= 1000)) hata('invalid-argument', 'Geçersiz tutar.');
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.yolcuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (!['araniyor', 'bulunamadi'].includes(tr.durum)) hata('failed-precondition', 'Teklif artık değiştirilemez.');
      if (tr.taksimetre && miktar > 0) hata('failed-precondition', 'Taksi ücreti taksimetreyle belirlenir, teklif artırılamaz.');
      const yeni = tr.teklif + miktar, mx = sinirlar(cfg, tr.onerilen).max;
      if (yeni > mx) hata('invalid-argument', `Teklifin en fazla ${mx} ₺ olabilir.`);
      const now = S.now();
      t.update(yol, { teklif: yeni, durum: 'araniyor', guncelleme: now, aramaBitis: now + (tr.haberVer ? cfg.haberVerSuresiDk : cfg.aramaSuresiDk) * 60000 });
      return { teklif: yeni };
    });
  },

  async cancelTrip(ctx, d, { S }) {
    girisli(ctx);
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.yolcuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (!['planli', 'araniyor', 'bulunamadi', 'yolda', 'geldi'].includes(tr.durum)) hata('failed-precondition', 'Bu aşamada iptal edilemez.');
      const now = S.now();
      if (tr.surucuId) {
        t.update(`drivers/${tr.surucuId}`, { aktifYolculuk: null });
        t.set(`driverLocs/${tr.surucuId}`, { mesgul: false }, { merge: true });
      }
      t.update(yol, { durum: 'iptal', iptalEden: 'yolcu', iptalNeden: metin(d?.neden, 80), aktif: false, guncelleme: now, bitis: now });
      return { ok: true };
    });
  },

  async closeTrip(ctx, d, { S }) {
    girisli(ctx);
    const yol = `trips/${d?.tripId}`, tr = await S.get(yol);
    if (!tr || tr.yolcuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
    if (!['tamamlandi', 'iptal', 'bulunamadi'].includes(tr.durum)) hata('failed-precondition', 'Yolculuk devam ediyor.');
    await S.update(yol, { aktif: false, ...(tr.durum === 'bulunamadi' ? { durum: 'iptal', iptalEden: 'sistem' } : {}) });
    return { ok: true };
  },

  async rateTrip(ctx, d, { S }) {
    girisli(ctx);
    const p = Math.round(Number(d?.puan));
    if (!(p >= 1 && p <= 5)) hata('invalid-argument', 'Puan 1 ile 5 arasında olmalı.');
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.yolcuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (tr.durum !== 'tamamlandi') hata('failed-precondition', 'Yolculuk tamamlanmadı.');
      if (tr.puan) hata('already-exists', 'Bu yolculuğu zaten puanladın.');
      t.update(yol, { puan: p, yorum: metin(d?.yorum, 300), etiketler: etiketSuz(d?.etiketler, ETIKET_SURUCU), aktif: false });
      if (tr.surucuId) t.update(`drivers/${tr.surucuId}`, { puanToplam: S.inc(p), puanSayi: S.inc(1) });
      return { ok: true };
    });
  },

  // Sürücü de yolcuyu puanlar (yolcunun puanı sürücülere talepte görünür)
  async rateRider(ctx, d, { S }) {
    girisli(ctx);
    const p = Math.round(Number(d?.puan));
    if (!(p >= 1 && p <= 5)) hata('invalid-argument', 'Puan 1 ile 5 arasında olmalı.');
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (tr.durum !== 'tamamlandi') hata('failed-precondition', 'Yolculuk tamamlanmadı.');
      if (tr.yolcuyaPuan) hata('already-exists', 'Bu yolcuyu zaten puanladın.');
      const yolcu = await t.get(`users/${tr.yolcuId}`);
      t.update(yol, { yolcuyaPuan: p, yolcuyaEtiket: etiketSuz(d?.etiketler, ETIKET_YOLCU) });
      if (yolcu) t.update(`users/${tr.yolcuId}`, { puanToplam: S.inc(p), puanSayi: S.inc(1) });
      return { ok: true };
    });
  },

  // Uygulama içi mesajlaşma: yolcu ve sürücü telefon numarası paylaşmadan yazışır
  async sendMessage(ctx, d, { S }) {
    girisli(ctx);
    const m = metin(d?.metin, 300);
    if (!m) hata('invalid-argument', 'Mesaj boş olamaz.');
    const tr = await S.get(`trips/${d?.tripId}`);
    if (!tr) hata('not-found', 'Yolculuk bulunamadı.');
    const kimden = tr.yolcuId === ctx.uid ? 'yolcu' : tr.surucuId && tr.surucuId === ctx.uid ? 'surucu' : null;
    if (!kimden) hata('permission-denied', 'Bu yolculuğa mesaj gönderemezsin.');
    if (!['yolda', 'geldi', 'yolculukta', 'odeme'].includes(tr.durum)) hata('failed-precondition', 'Mesajlaşma yalnızca devam eden yolculukta açık.');
    const onceki = await S.query(`trips/${d.tripId}/mesajlar`, [], { limit: 200 });
    if (onceki.length >= 200) hata('resource-exhausted', 'Bu yolculuk için mesaj sınırına ulaşıldı. Gerekirse arayabilirsin.');
    const id = S.id();
    await S.set(`trips/${d.tripId}/mesajlar/${id}`, { kimden, uid: ctx.uid, metin: m, zaman: S.now() });
    return { ok: true, id };
  },

  async contactInfo(ctx, d, { S }) {
    girisli(ctx);
    const tr = await S.get(`trips/${d?.tripId}`);
    if (!tr || !['yolda', 'geldi', 'yolculukta', 'odeme'].includes(tr.durum)) hata('failed-precondition', 'İletişim yalnızca devam eden yolculukta açılır.');
    if (tr.yolcuId === ctx.uid) {
      const dr = await S.get(`drivers/${tr.surucuId}`);
      return { tel: dr?.tel || null, iban: tr.odeme === 'iban' ? dr?.iban || null : null, adSoyad: dr ? `${dr.ad} ${dr.soyad}` : null };
    }
    if (tr.surucuId === ctx.uid) {
      const u = await S.get(`users/${tr.yolcuId}`);
      return u?.telGizli ? { tel: null, gizli: true } : { tel: u?.tel || null };
    }
    hata('permission-denied', 'Bu yolculuğa erişimin yok.');
  },

  async setOnline(ctx, d, { S }) {
    girisli(ctx);
    const now = S.now(), dr = await S.get(`drivers/${ctx.uid}`);
    if (d?.online) {
      aktifSurucu(dr, now);
      const p = nokta(d?.konum);
      await S.set(`driverLocs/${ctx.uid}`, {
        online: true, mesgul: !!dr.aktifYolculuk, siniflar: aracSiniflari(dr), aracTip: dr.arac.tip, sehir: dr.sehir || null,
        lat: p.lat, lng: p.lng, geohash: geohashForLocation([p.lat, p.lng]), yon: Number(d?.yon) || 0, guncelleme: now
      }, { merge: true });
      await S.update(`drivers/${ctx.uid}`, { online: true });
    } else {
      if (dr?.aktifYolculuk) hata('failed-precondition', 'Devam eden yolculuğun bitmeden çevrimdışı olamazsın.');
      await S.set(`driverLocs/${ctx.uid}`, { online: false, guncelleme: now }, { merge: true });
      if (dr) await S.update(`drivers/${ctx.uid}`, { online: false });
    }
    return { ok: true };
  },

  async acceptTrip(ctx, d, { S, svc }) {
    girisli(ctx);
    const r = await S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr) hata('not-found', 'Talep bulunamadı.');
      if (tr.durum !== 'araniyor') hata('failed-precondition', 'Bu talebi başka bir sürücü aldı ya da yolcu iptal etti.');
      const dr = await t.get(`drivers/${ctx.uid}`), now = S.now();
      aktifSurucu(dr, now);
      if (!dr.online) hata('failed-precondition', 'Önce çevrimiçi ol.');
      if (dr.aktifYolculuk) hata('failed-precondition', 'Devam eden bir yolculuğun var.');
      if (dr.sehir && tr.sehir !== dr.sehir) hata('failed-precondition', 'Bu talep senin şehrinde değil.');
      if (!alabilir(dr, tr)) hata('failed-precondition', 'Bu talep aracının türüne uygun değil.');
      const g = tr.tip === 'kurye' ? await t.get(`${yol}/gizli/kod`) : null;
      const a = dr.arac || {};
      t.update(yol, {
        durum: 'yolda', surucuId: ctx.uid, kabulZaman: now, guncelleme: now,
        surucu: { ad: kisaAd(dr.ad, dr.soyad), puan: puanOrt(dr), arac: { tip: a.tip, marka: a.marka || '', model: a.model || '', renk: a.renk || '', plaka: a.plaka || '' } }
      });
      t.update(`drivers/${ctx.uid}`, { aktifYolculuk: d.tripId });
      t.set(`driverLocs/${ctx.uid}`, { mesgul: true }, { merge: true });
      return { kurye: tr.tip === 'kurye', aliciTel: g?.aliciTel, teslimKodu: g?.teslimKodu, takip: tr.takip, yolcuAd: tr.yolcuAd };
    });
    if (r.kurye && r.aliciTel) {
      try { await svc.sms(r.aliciTel, `${r.yolcuAd} sana Gidiyo Kurye ile paket gönderiyor. Teslim kodun: ${r.teslimKodu}. Takip: ${svc.takipUrl(r.takip)}`); } catch { /* SMS gitmezse yolculuk sürer */ }
    }
    return { ok: true };
  },

  async arrived(ctx, d, { S }) {
    return surucuAdim(ctx, d, S, 'yolda', tr => ({ durum: 'geldi', gelisZaman: S.now() }));
  },

  async startTrip(ctx, d, { S }) {
    girisli(ctx);
    const yol = `trips/${d?.tripId}`;
    const [tr, g] = await Promise.all([S.get(yol), S.get(`${yol}/gizli/kod`)]);
    if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
    if (tr.tip !== 'yolculuk' || tr.durum !== 'geldi') hata('failed-precondition', 'Önce alış noktasına vardığını bildir.');
    if ((tr.kodHata || 0) >= 8) hata('resource-exhausted', 'Çok fazla hatalı kod. Destekle iletişime geç.');
    if (String(d?.kod ?? '').trim() !== g?.kod) {
      await S.update(yol, { kodHata: S.inc(1) });
      hata('invalid-argument', 'Kod hatalı. Yolcudan kodu tekrar iste.');
    }
    const now = S.now();
    await S.update(yol, { durum: 'yolculukta', baslangic: now, guncelleme: now });
    return { ok: true };
  },

  async pickupParcel(ctx, d, { S }) {
    return surucuAdim(ctx, d, S, 'geldi', tr => {
      if (tr.tip !== 'kurye') hata('failed-precondition', 'Bu bir kurye gönderisi değil.');
      return { durum: 'yolculukta', baslangic: S.now() };
    });
  },

  async finishTrip(ctx, d, { S }) {
    const cfg = await ayarlar(S);
    return surucuAdim(ctx, d, S, 'yolculukta', tr => {
      if (tr.tip !== 'yolculuk') hata('failed-precondition', 'Kurye teslimi kodla yapılır.');
      if (!tr.taksimetre) return { durum: 'odeme', varisZaman: S.now() };
      // taksi: sürücü taksimetrede yazan tutarı girer
      const tutar = Math.round(Number(d?.tutar));
      const enAz = Math.max(5, Math.floor((cfg.sinif.taksi?.indiBindi || 0) * 0.5));
      const enCok = Math.max(5000, (tr.tahmin?.ust || tr.teklif) * 4);
      if (!Number.isFinite(tutar) || tutar < enAz) hata('invalid-argument', 'Taksimetredeki tutarı doğru gir.');
      if (tutar > enCok) hata('invalid-argument', 'Bu tutar tahminin çok üstünde. Taksimetreyi kontrol et.');
      return { durum: 'odeme', varisZaman: S.now(), teklif: tutar, taksimetreTutar: tutar };
    });
  },

  async confirmPayment(ctx, d, { S }) {
    girisli(ctx);
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (tr.durum !== 'odeme') hata('failed-precondition', 'Önce yolculuğu bitir.');
      tamamla(t, S, yol, tr);
      return { ok: true, kazanc: tr.teklif };
    });
  },

  async deliverParcel(ctx, d, { S }) {
    girisli(ctx);
    const yol = `trips/${d?.tripId}`;
    const [tr, g] = await Promise.all([S.get(yol), S.get(`${yol}/gizli/kod`)]);
    if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Gönderi bulunamadı.');
    if (tr.tip !== 'kurye' || tr.durum !== 'yolculukta') hata('failed-precondition', 'Önce paketi teslim al.');
    if ((tr.kodHata || 0) >= 8) hata('resource-exhausted', 'Çok fazla hatalı kod. Destekle iletişime geç.');
    if (String(d?.kod ?? '').trim() !== g?.teslimKodu) {
      await S.update(yol, { kodHata: S.inc(1) });
      hata('invalid-argument', 'Teslim kodu hatalı. Alıcıdan kodu tekrar iste.');
    }
    return S.tx(async t => {
      const tr2 = await t.get(yol);
      if (tr2.durum !== 'yolculukta') hata('failed-precondition', 'Gönderi durumu değişti.');
      tamamla(t, S, yol, tr2);
      return { ok: true, kazanc: tr2.teklif };
    });
  },

  async driverCancel(ctx, d, { S }) {
    girisli(ctx);
    const cfg = await ayarlar(S);
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
      if (!['yolda', 'geldi'].includes(tr.durum)) hata('failed-precondition', 'Yolculuk başladıktan sonra iptal edilemez.');
      const now = S.now();
      t.update(yol, { durum: 'araniyor', surucuId: null, surucu: null, kabulZaman: null, gelisZaman: null, iptalSayisi: S.inc(1), guncelleme: now, aramaBitis: now + cfg.aramaSuresiDk * 60000 });
      t.update(`drivers/${ctx.uid}`, { aktifYolculuk: null, iptalSayisi: S.inc(1) });
      t.set(`driverLocs/${ctx.uid}`, { mesgul: false }, { merge: true });
      return { ok: true };
    });
  },

  async submitApplication(ctx, d, { S }) {
    girisli(ctx);
    const dr = await S.get(`drivers/${ctx.uid}`);
    if (!dr) hata('not-found', 'Sürücü kaydın bulunamadı.');
    if (dr.durum === 'onayli') hata('failed-precondition', 'Başvurun zaten onaylı.');
    const cfg = await ayarlar(S);
    const ad = metin(d?.ad, 40), soyad = metin(d?.soyad, 40);
    if (ad.length < 2 || soyad.length < 2) hata('invalid-argument', 'Adını ve soyadını yaz.');
    if (!tcknGecerli(d?.tckn)) hata('invalid-argument', 'T.C. kimlik numarası geçersiz.');
    const eposta = metin(d?.eposta, 80).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) hata('invalid-argument', 'E-posta adresini doğru yaz. Ödeme makbuzların buraya gelir.');
    const tip = d?.arac?.tip;
    if (!['otomobil', 'motosiklet', 'taksi'].includes(tip)) hata('invalid-argument', 'Araç tipini seç.');
    const arac = { tip, marka: metin(d.arac.marka, 30), model: metin(d.arac.model, 30), renk: metin(d.arac.renk, 20), yil: Math.round(Number(d.arac.yil)) || null, plaka: metin(d.arac.plaka, 12).toLocaleUpperCase('tr') };
    if (!arac.marka || !arac.model || !arac.renk) hata('invalid-argument', 'Aracının marka, model ve rengini yaz.');
    if (!plakaGecerli(arac.plaka)) hata('invalid-argument', 'Plakayı doğru yaz (örnek: 46 ABC 123).');
    const sehir = (cfg.sehirler || []).find(s => s.id === d?.sehir);
    if (!sehir) hata('invalid-argument', 'Çalışacağın şehri seç.');
    const gerekli = belgeListesi(tip);
    const belgeler = {};
    for (const k of gerekli) {
      const v = d?.belgeler?.[k];
      if (!v || typeof v !== 'string' || v.length > 600) hata('invalid-argument', 'Tüm belgeleri yükle.');
      belgeler[k] = v;
    }
    const iban = String(d?.iban ?? '').replace(/\s/g, '').toUpperCase();
    if (iban && !/^TR\d{24}$/.test(iban)) hata('invalid-argument', 'IBAN TR ile başlayan 26 karakter olmalı.');
    if (!d?.onay) hata('invalid-argument', 'Sürücü sözleşmesini ve aydınlatma metnini onayla.');
    let davet = {};
    const kod = davetKoduTemizle(d?.davetKodu);
    if (kod && !dr.davetEden) {
      const k = await S.get(`davetKodlari/${kod}`);
      if (!k) hata('invalid-argument', 'Davet kodu bulunamadı. Kodu kontrol et ya da boş bırak.');
      if (k.uid === ctx.uid) hata('invalid-argument', 'Kendi davet kodunu kullanamazsın.');
      davet = { davetEden: k.uid, davetKodu: kod };
    }
    await S.update(`drivers/${ctx.uid}`, { ad, soyad, tckn: String(d.tckn), eposta, iban: iban || null, arac, sehir: sehir.id, belgeler, durum: 'inceleme', basvuruZaman: S.now(), incelemeNot: '', ...davet });
    return { ok: true };
  },

  async startPackagePayment(ctx, d, { S, svc }) {
    girisli(ctx);
    const cfg = await ayarlar(S);
    const p = cfg.paket[d?.tip];
    if (!p?.acik) hata('invalid-argument', 'Bu paket şu an satışta değil.');
    const dr = await S.get(`drivers/${ctx.uid}`);
    if (dr?.durum !== 'onayli') hata('failed-precondition', 'Paket almak için başvurunun onaylanması gerekir.');
    const id = S.id(), now = S.now();
    const fiyat = paketFiyati(p, dr);
    await S.set(`payments/${id}`, { uid: ctx.uid, surucuAd: `${dr.ad} ${dr.soyad}`.trim(), tel: dr.tel || null, tip: d.tip, paketAd: p.ad, gun: p.gun, fiyat, durum: 'bekliyor', yontem: 'iyzico', olusturma: now });
    const sehir = (cfg.sehirler || []).find(s => s.id === dr.sehir);
    const r = await svc.iyzicoInit({ odemeId: id, fiyat, paketAd: p.ad, surucu: { uid: ctx.uid, ad: dr.ad, soyad: dr.soyad, tel: dr.tel, tckn: dr.tckn, eposta: dr.eposta, sehir: sehir?.ad || 'Kahramanmaraş' }, ip: ctx.ip });
    await S.update(`payments/${id}`, { token: r.token || null });
    return { odemeId: id, url: r.url };
  },

  // iyzico dönüşünde ya da yöneticinin elle tanımlamasında çağrılır
  async paketTanimla(S, odemeId, sonuc) {
    return S.tx(async t => {
      const yol = `payments/${odemeId}`, o = await t.get(yol);
      if (!o) hata('not-found', 'Ödeme bulunamadı.');
      if (o.durum === 'basarili') return { ok: true, tekrar: true };
      if (!sonuc.basarili) { t.update(yol, { durum: 'basarisiz', hataMesaji: metin(sonuc.mesaj, 200), guncelleme: S.now() }); return { ok: false }; }
      if (sonuc.tutar != null && Math.abs(Number(sonuc.tutar) - o.fiyat) > 0.01) {
        t.update(yol, { durum: 'inceleme', hataMesaji: 'Tutar uyuşmuyor', guncelleme: S.now() });
        return { ok: false };
      }
      const dr = await t.get(`drivers/${o.uid}`), now = S.now();
      const taban = Math.max(now, dr?.paketBitis || 0);
      t.update(`drivers/${o.uid}`, { paketBitis: taban + o.gun * 864e5, paketTip: o.paketAd });
      t.update(yol, { durum: 'basarili', odemeRef: sonuc.ref || null, guncelleme: now });
      return { ok: true };
    });
  },

  async reviewDriver(ctx, d, { S, svc }) {
    yonetici(ctx);
    const karar = d?.karar;
    if (!['onayli', 'reddedildi', 'eksik'].includes(karar)) hata('invalid-argument', 'Geçersiz karar.');
    const dr = await S.get(`drivers/${d?.uid}`);
    if (!dr) hata('not-found', 'Sürücü bulunamadı.');
    if (karar !== 'onayli' && dr.aktifYolculuk) hata('failed-precondition', 'Sürücünün devam eden yolculuğu var. Yolculuk bitince tekrar dene.');
    const premium = karar === 'onayli' && dr.arac?.tip === 'otomobil' && !!d?.premium;
    await S.update(`drivers/${d.uid}`, { durum: karar, premium, incelemeNot: metin(d?.not, 300), incelemeZaman: S.now(), ...(karar !== 'onayli' ? { online: false } : {}) });
    const loc = await S.get(`driverLocs/${d.uid}`);
    if (loc) await S.set(`driverLocs/${d.uid}`, karar === 'onayli' ? { siniflar: aracSiniflari({ ...dr, premium }) } : { online: false }, { merge: true });
    if (dr.durum === karar) return { ok: true };
    // davetle gelen sürücü ilk onayda hediye günlerini alır, davet eden sürücü de kazanır
    let davetMesaj = '';
    if (karar === 'onayli' && dr.davetEden && !dr.davetOdulu) {
      const cfg = await ayarlar(S);
      if (cfg.davet?.acik) {
        await S.update(`drivers/${d.uid}`, { davetOdulu: true });
        if (await hediyeGun(S, d.uid, cfg.davet.yeniGun, 'Davet hediyesi')) davetMesaj = ` Davetle geldiğin için ${cfg.davet.yeniGun} gün ücretsiz paket tanımlandı.`;
        if (await hediyeGun(S, dr.davetEden, cfg.davet.davetciGun, 'Davet ödülü')) {
          const dv = await S.get(`drivers/${dr.davetEden}`);
          try { await svc.sms(dv.tel, `Davet ettiğin sürücü Gidiyo'ya katıldı. Hesabına ${cfg.davet.davetciGun} gün ücretsiz paket eklendi.`); } catch { /* bildirim gitmese de ödül tanımlı */ }
        }
      }
    }
    const msg = { onayli: 'Gidiyo Sürücü başvurun onaylandı.' + (davetMesaj || ' Paketini alıp hemen çalışmaya başlayabilirsin.'), eksik: `Gidiyo Sürücü başvurunda eksik var: ${metin(d?.not, 120) || 'belgelerini kontrol et'}.`, reddedildi: dr.durum === 'onayli' ? 'Gidiyo Sürücü hesabın durduruldu. Ayrıntı için uygulamaya bak.' : 'Gidiyo Sürücü başvurun şu an onaylanamadı. Ayrıntı için uygulamaya bak.' }[karar];
    try { await svc.sms(dr.tel, msg); } catch { /* bildirim gitmese de karar kaydedilir */ }
    return { ok: true };
  },

  // Kullanıcının davet kodu (yoksa oluşturur)
  async getInviteCode(ctx, d, { S }) {
    girisli(ctx);
    for (let ek = 0; ek < 6; ek++) {
      const kod = davetKoduUret(ctx.uid, ek), yol = `davetKodlari/${kod}`, k = await S.get(yol);
      if (k?.uid === ctx.uid) return { kod };
      if (!k) { await S.set(yol, { uid: ctx.uid, olusturma: S.now() }); return { kod }; }
    }
    hata('unavailable', 'Davet kodu oluşturulamadı. Biraz sonra tekrar dene.');
  },

  async grantPackage(ctx, d, { S }) {
    yonetici(ctx);
    const cfg = await ayarlar(S);
    const p = cfg.paket[d?.tip];
    if (!p) hata('invalid-argument', 'Paket bulunamadı.');
    const dr = await S.get(`drivers/${d?.uid}`);
    if (!dr) hata('not-found', 'Sürücü bulunamadı.');
    if (dr.durum !== 'onayli') hata('failed-precondition', 'Paket yalnızca onaylı sürücüye tanımlanır.');
    const id = S.id();
    await S.set(`payments/${id}`, { uid: d.uid, surucuAd: `${dr.ad} ${dr.soyad}`.trim(), tel: dr.tel || null, tip: d.tip, paketAd: p.ad, gun: p.gun, fiyat: d?.ucretsiz ? 0 : paketFiyati(p, dr), durum: 'bekliyor', yontem: d?.ucretsiz ? 'hediye' : 'elle', olusturma: S.now(), yonetici: ctx.uid });
    return H.paketTanimla(S, id, { basarili: true, tutar: d?.ucretsiz ? 0 : paketFiyati(p, dr), ref: 'yonetim' });
  },

  // Destek: takılı kalan ya da sorunlu yolculuğu yönetici kapatır
  async adminCancelTrip(ctx, d, { S }) {
    yonetici(ctx);
    return S.tx(async t => {
      const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
      if (!tr) hata('not-found', 'Yolculuk bulunamadı.');
      if (['tamamlandi', 'iptal'].includes(tr.durum)) hata('failed-precondition', 'Bu yolculuk zaten kapanmış.');
      const now = S.now();
      if (tr.surucuId) {
        t.update(`drivers/${tr.surucuId}`, { aktifYolculuk: null });
        t.set(`driverLocs/${tr.surucuId}`, { mesgul: false }, { merge: true });
      }
      t.update(yol, { durum: 'iptal', iptalEden: 'yonetim', iptalNeden: metin(d?.neden, 120) || 'Destek ekibi kapattı', aktif: false, guncelleme: now, bitis: now, yonetici: ctx.uid });
      return { ok: true };
    });
  },

  async updateIban(ctx, d, { S }) {
    girisli(ctx);
    const iban = String(d?.iban ?? '').replace(/\s/g, '').toUpperCase();
    if (iban && !/^TR\d{24}$/.test(iban)) hata('invalid-argument', 'IBAN TR ile başlayan 26 karakter olmalı.');
    if (!(await S.get(`drivers/${ctx.uid}`))) hata('not-found', 'Sürücü kaydın bulunamadı.');
    await S.update(`drivers/${ctx.uid}`, { iban: iban || null });
    return { ok: true };
  },

  // Hesap silme: devam eden yolculuk yoksa profil silinir (sürücüde kimlik bilgileri temizlenir, ödeme kayıtları yasal süre saklanır)
  async deleteAccount(ctx, d, { S }) {
    girisli(ctx);
    const app = d?.app === 'surucu' ? 'surucu' : 'yolcu';
    if (app === 'yolcu') {
      const aktif = await S.query('trips', [['yolcuId', '==', ctx.uid], ['aktif', '==', true]], { limit: 1 });
      if (aktif.length) hata('failed-precondition', 'Devam eden yolculuğun bitince hesabını silebilirsin.');
      const plan = await S.query('trips', [['yolcuId', '==', ctx.uid], ['durum', '==', 'planli']]);
      for (const t of plan) await S.update(`trips/${t.id}`, { durum: 'iptal', iptalEden: 'yolcu', aktif: false });
      await S.del(`users/${ctx.uid}`);
    } else {
      const dr = await S.get(`drivers/${ctx.uid}`);
      if (dr?.aktifYolculuk) hata('failed-precondition', 'Devam eden yolculuğun bitince hesabını silebilirsin.');
      await S.del(`drivers/${ctx.uid}`);
      await S.set(`driverLocs/${ctx.uid}`, { online: false }, { merge: true });
    }
    return { ok: true };
  },

  async takipBilgi(ctx, d, { S }) {
    const token = String(d?.t ?? '');
    if (!/^[a-z0-9]{20}$/.test(token)) hata('invalid-argument', 'Takip bağlantısı geçersiz.');
    const [tr] = await S.query('trips', [['takip', '==', token]], { limit: 1 });
    if (!tr || !['yolda', 'geldi', 'yolculukta', 'odeme', 'araniyor'].includes(tr.durum)) return { bitti: true, durum: tr?.durum || null };
    let konum = null;
    if (tr.surucuId) {
      const l = await S.get(`driverLocs/${tr.surucuId}`);
      if (l) konum = { lat: l.lat, lng: l.lng, yon: l.yon || 0 };
    }
    return {
      durum: tr.durum, tip: tr.tip, alis: tr.alis, varis: tr.varis, path: tr.path, poly: tr.poly, sureDk: tr.sureDk,
      surucu: tr.surucu ? { ad: tr.surucu.ad, arac: tr.surucu.arac } : null, konum
    };
  },

  // zamanlayıcı: her dakika
  async tick(S) {
    const now = S.now(), cfg = await ayarlar(S);
    const sure = await S.query('trips', [['durum', '==', 'araniyor'], ['aramaBitis', '<=', now]], { limit: 200 });
    for (const t of sure) await S.update(`trips/${t.id}`, { durum: 'bulunamadi', guncelleme: now });
    const plan = await S.query('trips', [['durum', '==', 'planli'], ['planZaman', '<=', now + 20 * 60000]], { limit: 200 });
    for (const t of plan) await S.update(`trips/${t.id}`, { durum: 'araniyor', aktif: true, guncelleme: now, aramaBitis: Math.max(now, t.planZaman) + cfg.aramaSuresiDk * 60000 });
    const eski = await S.query('driverLocs', [['online', '==', true], ['guncelleme', '<=', now - 5 * 60000]], { limit: 500 });
    for (const l of eski) {
      const dr = await S.get(`drivers/${l.id}`);
      if (dr?.aktifYolculuk) continue;
      await S.set(`driverLocs/${l.id}`, { online: false }, { merge: true });
      if (dr) await S.update(`drivers/${l.id}`, { online: false });
    }
    const paketsiz = await S.query('driverLocs', [['online', '==', true]], { limit: 1000 });
    for (const l of paketsiz) {
      const dr = await S.get(`drivers/${l.id}`);
      if (dr && !(dr.paketBitis > now) && !dr.aktifYolculuk) {
        await S.set(`driverLocs/${l.id}`, { online: false }, { merge: true });
        await S.update(`drivers/${l.id}`, { online: false });
      }
    }
    return { bulunamadi: sure.length, planli: plan.length, cevrimdisi: eski.length };
  }
};

async function surucuAdim(ctx, d, S, beklenen, yamaFn) {
  girisli(ctx);
  return S.tx(async t => {
    const yol = `trips/${d?.tripId}`, tr = await t.get(yol);
    if (!tr || tr.surucuId !== ctx.uid) hata('not-found', 'Yolculuk bulunamadı.');
    if (tr.durum !== beklenen) hata('failed-precondition', 'Yolculuk durumu değişti. Ekranı yenile.');
    t.update(yol, { ...yamaFn(tr), guncelleme: S.now() });
    return { ok: true };
  });
}
function tamamla(t, S, yol, tr) {
  const now = S.now();
  t.update(yol, { durum: 'tamamlandi', bitis: now, guncelleme: now });
  t.update(`drivers/${tr.surucuId}`, { aktifYolculuk: null, yolculukSayisi: S.inc(1), toplamKazanc: S.inc(tr.teklif) });
  t.set(`driverLocs/${tr.surucuId}`, { mesgul: false }, { merge: true });
  t.update(`users/${tr.yolcuId}`, { yolculukSayisi: S.inc(1) });
}

/* ---------- yakındaki sürücüler (sunucu bildirimleri ve istemci ortak) ---------- */
export function yakinSinirlari(merkez, km) {
  return geohashQueryBounds([merkez.lat, merkez.lng], km * 1000);
}
export { geohashForLocation, distanceBetween };
