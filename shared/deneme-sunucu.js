// Deneme modu sunucusu: Firebase olmadan tüm akışı tarayıcıda çalıştırır.
// Sunucu kuralları gerçek sunucuyla aynı (functions/src/core.js). Deneme sürücüleri ve yolcuları otomatik hareket eder.
import { MemStore } from '../functions/src/memstore.js';
import { H, AppError, alabilir, kmArasi, geohashForLocation, normTel } from '../functions/src/core.js';
import { DENEME_YERLER } from './yer-listesi.js';
import { denemeRotasi, gercekHarita } from './deneme-rota.js';

const ANAHTAR = 'gidiyo-deneme-v1';
const MERKEZ = { lat: 37.5753, lng: 36.9228 };
const okuLS = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const yazLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* yer yok ya da kapalı */ } };

// deneme rotası: Google anahtarı varsa gerçek sokaklar, yoksa temsili harita (deneme-rota.js)
const sahteRota = denemeRotasi;
const yakin = (m, r) => ({ lat: m.lat + (Math.random() - 0.5) * r / 55.5, lng: m.lng + (Math.random() - 0.5) * r / 44 });
// başka araçlardan uzak bir nokta seç (araçlar haritada üst üste binmesin)
function bosYer(m, r, dolu, enAz = 0.35) {
  let en = null, enM = -1;
  for (let k = 0; k < 30; k++) {
    const p = yakin(m, r), d = dolu.length ? Math.min(...dolu.map(q => kmArasi(p, q))) : 9;
    if (d >= enAz) return p;
    if (d > enM) { enM = d; en = p; }
  }
  return en;
}
const enYakinYer = p => DENEME_YERLER.reduce((a, y) => (kmArasi(p, y) < kmArasi(p, a) ? y : a));
const yerAdi = p => { const y = enYakinYer(p); return kmArasi(p, y) < 0.25 ? y.ad : `${y.ad} yakını`; };
const rastgeleYer = haric => { const l = DENEME_YERLER.filter(y => y.id !== haric?.id); return l[Math.floor(Math.random() * l.length)]; };
const yonBul = (a, b) => (Math.atan2((b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180) / Math.PI;

const BOT_SURUCU = [
  ['Mehmet', 'Yılmaz', 'otomobil', 'Fiat', 'Egea', 'Beyaz', '46 ABK 214', false],
  ['Ayşe', 'Kaya', 'otomobil', 'Renault', 'Clio', 'Gri', '46 DR 581', false],
  ['Hasan', 'Tekin', 'otomobil', 'Toyota', 'Corolla', 'Siyah', '46 AFH 902', true],
  ['Zeynep', 'Aydın', 'otomobil', 'Volkswagen', 'Passat', 'Lacivert', '46 ZA 128', true],
  ['Emre', 'Sarı', 'motosiklet', 'Honda', 'PCX', 'Kırmızı', '46 KE 77', false],
  ['Yusuf', 'Arslan', 'motosiklet', 'Yamaha', 'NMAX', 'Mavi', '46 MB 310', false],
  ['Ali', 'Demir', 'taksi', 'Hyundai', 'i20', 'Sarı', '46 T 4412', false],
  ['Serkan', 'Uçar', 'taksi', 'Fiat', 'Egea', 'Sarı', '46 T 2280', false],
  ['Burak', 'Öztürk', 'otomobil', 'Dacia', 'Sandero', 'Beyaz', '46 BN 640', false],
  ['Mustafa', 'Kılıç', 'taksi', 'Renault', 'Megane', 'Sarı', '46 T 3105', false],
  ['İbrahim', 'Polat', 'taksi', 'Fiat', 'Egea', 'Sarı', '46 T 1907', false],
  ['Osman', 'Erdem', 'taksi', 'Hyundai', 'Accent Blue', 'Sarı', '46 T 5560', false]
];
const BOT_YOLCU = [['Elif', 'Şahin'], ['Murat', 'Koç'], ['Selin', 'Yıldız'], ['Okan', 'Kurt'], ['Büşra', 'Çelik'], ['Kerem', 'Aksoy']];
const BASVURU = [
  ['Kemal', 'Çelik', 'otomobil', 'Renault', 'Megane', 'Beyaz', '46 KC 221'],
  ['Fatma', 'Erdem', 'otomobil', 'Opel', 'Corsa', 'Kırmızı', '46 FE 904'],
  ['Oğuz', 'Bayram', 'motosiklet', 'Honda', 'PCX 125', 'Siyah', '46 OB 51']
];

export function denemeSunucusu() {
  const kayit = okuLS(ANAHTAR);
  const S = new MemStore({ data: kayit?.d || {} });
  const oturumlar = kayit?.o || {};
  const smsler = [];
  const sms_dinleyici = new Set();
  const svc = {
    async sms(tel, msg, ek) { const s = { tel, msg, kod: ek?.kod || null, zaman: Date.now() }; smsler.push(s); sms_dinleyici.forEach(f => f(s)); },
    async route(a, b) { return sahteRota(a, b); },
    async uidForTel(tel) { return 'u' + tel; },
    takipUrl: t => new URL(`../takip/index.html?deneme&t=${t}`, location.href).href,
    async iyzicoInit() { return { url: null, token: 'deneme' }; },
    testTel: null, testKod: null
  };
  const ctx = uid => ({ uid, admin: false, ip: null });
  const cagir = (uid, ad, veri, admin = false) => H[ad]({ uid, admin, ip: null }, veri || {}, { S, svc });

  // ilk açılış: deneme sürücüleri, bekleyen başvurular
  async function tohumla() {
    const ilk = !(await S.get('drivers/bot1'));
    const now = Date.now(), dolu = [];
    for (let i = 0; i < BOT_SURUCU.length; i++) {
      const [ad, soyad, tip, marka, model, renk, plaka, premium] = BOT_SURUCU[i];
      const id = 'bot' + (i + 1), p = bosYer(MERKEZ, 4, dolu, 0.5);
      dolu.push(p);
      if (!ilk && (await S.get(`drivers/${id}`))) continue; // eski deneme verisine yeni sürücüler eklenir
      await S.set(`drivers/${id}`, { tel: '50000000' + String(i + 10).padStart(2, '0'), ad, soyad, durum: 'onayli', premium, sehir: 'kahramanmaras', arac: { tip, marka, model, renk, plaka }, paketBitis: now + (2 + (i % 5)) * 864e5, paketTip: i % 3 ? 'Haftalık' : 'Günlük', online: true, aktifYolculuk: null, puanToplam: 45 + (i % 5), puanSayi: 10, yolculukSayisi: 120 + i * 7, toplamKazanc: 0, bot: true });
      await S.set(`driverLocs/${id}`, { online: true, mesgul: false, siniflar: tip === 'otomobil' ? (premium ? ['eko', 'prem'] : ['eko']) : tip === 'motosiklet' ? ['moto'] : ['taksi'], aracTip: tip, sehir: 'kahramanmaras', lat: p.lat, lng: p.lng, geohash: geohashForLocation([p.lat, p.lng]), yon: Math.random() * 360, guncelleme: now });
    }
    if (!ilk) return;
    for (let i = 0; i < BOT_YOLCU.length; i++) await S.set(`users/yb${i + 1}`, { tel: '53300000' + String(i + 10).padStart(2, '0'), ad: BOT_YOLCU[i][0], soyad: BOT_YOLCU[i][1], olusturma: now, puanToplam: 47, puanSayi: 10, yolculukSayisi: 12, bot: true });
    for (let i = 0; i < BASVURU.length; i++) {
      const [ad, soyad, tip, marka, model, renk, plaka] = BASVURU[i];
      await S.set(`drivers/basvuru${i + 1}`, { tel: '50500000' + String(i + 10).padStart(2, '0'), ad, soyad, tckn: '10000000146', eposta: `${ad.toLowerCase()}@ornek.com`, durum: 'inceleme', sehir: 'kahramanmaras', arac: { tip, marka, model, renk, plaka, yil: 2019 + i }, belgeler: { ehliyet: 'ornek', kimlik: 'ornek', adliSicil: 'ornek', ruhsat: 'ornek', aracFoto: 'ornek' }, basvuruZaman: now - (i + 1) * 3600000, olusturma: now - (i + 1) * 3600000, online: false, aktifYolculuk: null, paketBitis: 0, puanToplam: 0, puanSayi: 0, yolculukSayisi: 0, toplamKazanc: 0, premium: false });
    }
  }

  // hareket: her sürücünün hedefi ve yolu
  const hedefler = {};
  async function konumYaz(id, p, yon) {
    await S.set(`driverLocs/${id}`, { lat: p.lat, lng: p.lng, geohash: geohashForLocation([p.lat, p.lng]), yon, guncelleme: Date.now() }, { merge: true });
  }
  function yolKur(id, yol, sure, bitince) { hedefler[id] = { yol, t0: Date.now(), sure, bitince }; }
  async function hareketEttir() {
    const now = Date.now();
    for (const [id, h] of Object.entries(hedefler)) {
      const k = Math.min(1, (now - h.t0) / h.sure);
      const n = h.yol.length - 1, f = k * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
      const a = h.yol[i], b = h.yol[i + 1] || a;
      await konumYaz(id, { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }, yonBul(a, b));
      if (k >= 1) { delete hedefler[id]; try { await h.bitince?.(); } catch (e) { console.warn(e); } }
    }
  }
  const yolculukYolu = t => (t.path?.length ? t.path : [t.alis, t.varis]);
  async function surucuyuGotur(id, tr) {
    const l = await S.get(`driverLocs/${id}`);
    if (!l) return;
    const yol = (await sahteRota(l, tr.alis)).path;
    return new Promise(res => yolKur(id, yol, 9000, res));
  }
  async function varisaGotur(id, tr) { return new Promise(res => yolKur(id, yolculukYolu(tr), 14000, res)); }

  const botIs = {}, dinlenme = {};
  async function botlar() {
    const now = Date.now();
    const trips = await S.query('trips', [['durum', '==', 'araniyor']]);
    for (const tr of trips) {
      if (tr.yolcuId.startsWith('yb') && !sehirTalep.has(tr.id)) continue; // deneme yolcularının taleplerini sen al
      const oran = tr.taksimetre ? 1.05 : tr.teklif / tr.onerilen;
      const bekle = oran >= 1.1 ? 8000 : oran >= 1 ? 14000 : oran >= 0.9 ? 22000 : Infinity;
      if (now - tr.guncelleme < bekle) continue;
      const adaylar = [];
      for (let i = 1; i <= BOT_SURUCU.length; i++) {
        const id = 'bot' + i;
        if (botIs[id]) continue;
        const d = await S.get(`drivers/${id}`), l = await S.get(`driverLocs/${id}`);
        if (!d || d.aktifYolculuk || !alabilir(d, tr)) continue;
        adaylar.push({ id, m: kmArasi(l, tr.alis) });
      }
      adaylar.sort((a, b) => a.m - b.m);
      const sec = adaylar[0];
      if (!sec) continue;
      botIs[sec.id] = true;
      try {
        delete hedefler[sec.id];
        await cagir(sec.id, 'acceptTrip', { tripId: tr.id });
        botYolculuk(sec.id, tr.id).finally(() => { delete botIs[sec.id]; });
      } catch { if (!(await S.get(`drivers/${sec.id}`))?.aktifYolculuk) delete botIs[sec.id]; }
    }
    // deneme sürücülerinin paketi bitmesin (deneme uzun süre açık kalırsa)
    for (let i = 1; i <= BOT_SURUCU.length; i++) {
      const d = await S.get('drivers/bot' + i);
      if (d && d.paketBitis < now + 864e5) await S.update('drivers/bot' + i, { paketBitis: now + 7 * 864e5 });
    }
    // boştaki deneme sürücüleri şehirde dolaşır; durakları birbirinden uzak seçilir
    const dolu = [];
    for (let i = 1; i <= BOT_SURUCU.length; i++) {
      const id = 'bot' + i, h = hedefler[id];
      if (h) dolu.push(h.yol[h.yol.length - 1]);
      else { const l = await S.get(`driverLocs/${id}`); if (l) dolu.push(l); }
    }
    for (let i = 1; i <= BOT_SURUCU.length; i++) {
      const id = 'bot' + i;
      if (botIs[id] || hedefler[id]) continue;
      const l = await S.get(`driverLocs/${id}`);
      if (!l) continue;
      const diger = dolu.filter(q => q.lat !== l.lat || q.lng !== l.lng);
      // gerçek haritada (ücretli rota) boştaki araçlar daha seyrek yer değiştirir; bekleme süresi dolmadan kımıldamaz
      if (gercekHarita && (dinlenme[id] || 0) > now) continue;
      const hedef = kmArasi(l, MERKEZ) > 4 ? bosYer(MERKEZ, 2.5, diger) : bosYer(l, gercekHarita ? 1.2 : 1.8, diger);
      const yol = (await sahteRota(l, hedef)).path;
      dolu.push(yol[yol.length - 1]);
      const sure = gercekHarita ? Math.max(30000, yol.length * 2000) : 25000 + Math.random() * 20000;
      dinlenme[id] = now + sure + 60000 + Math.random() * 120000;
      yolKur(id, yol, sure);
    }
  }
  const durumu = async id => (await S.get(`trips/${id}`));
  const bekle = ms => new Promise(r => setTimeout(r, ms));
  async function botYolculuk(id, tripId) {
    let tr = await durumu(tripId);
    await surucuyuGotur(id, tr);
    tr = await durumu(tripId);
    if (tr?.surucuId !== id || tr.durum !== 'yolda') return;
    await cagir(id, 'arrived', { tripId });
    await bekle(4500);
    tr = await durumu(tripId);
    if (tr?.surucuId !== id || tr.durum !== 'geldi') return;
    const g = await S.get(`trips/${tripId}/gizli/kod`);
    if (tr.tip === 'kurye') await cagir(id, 'pickupParcel', { tripId });
    else await cagir(id, 'startTrip', { tripId, kod: g.kod });
    await varisaGotur(id, tr);
    tr = await durumu(tripId);
    if (tr?.surucuId !== id || tr.durum !== 'yolculukta') return;
    if (tr.tip === 'kurye') { await cagir(id, 'deliverParcel', { tripId, kod: g.teslimKodu }); return; }
    // taksi ise sürücü taksimetre tutarını girer
    await cagir(id, 'finishTrip', { tripId, tutar: tr.taksimetre ? Math.round(((tr.tahmin?.alt || tr.teklif) + (tr.tahmin?.ust || tr.teklif)) / 2) : undefined });
    await bekle(3500);
    tr = await durumu(tripId);
    if (tr?.durum === 'odeme') await cagir(id, 'confirmPayment', { tripId });
    try { await cagir(id, 'rateRider', { tripId, puan: 5, etiketler: ['kibar', 'dakik'] }); } catch { /* yolcu silinmiş olabilir */ }
  }

  // deneme sürücüleri ve yolcuları mesajlara kısa cevap verir
  const cevaplandi = new Set();
  const CEVAP = {
    surucu: ['Tamamdır, geliyorum.', 'Birkaç dakikaya oradayım.', 'Gördüm, bekliyorum.', 'Peki, haber veririm.'],
    yolcu: ['Tamam, bekliyorum.', 'Alış noktasındayım.', 'Teşekkürler!', 'Hemen çıkıyorum.']
  };
  async function mesajCevapla() {
    const aktifler = await S.query('trips', [['aktif', '==', true]]);
    for (const t of aktifler) {
      if (!['yolda', 'geldi', 'yolculukta', 'odeme'].includes(t.durum)) continue;
      const botSurucu = t.surucuId?.startsWith('bot'), botYolcu = t.yolcuId.startsWith('yb');
      if (botSurucu === botYolcu) continue;
      const l = await S.query(`trips/${t.id}/mesajlar`, [], { orderBy: 'zaman' });
      const son = l.at(-1);
      if (!son || cevaplandi.has(son.id) || Date.now() - son.zaman < 1800) continue;
      const bot = botSurucu ? t.surucuId : t.yolcuId, rol = botSurucu ? 'surucu' : 'yolcu';
      if (son.uid === bot) continue;
      cevaplandi.add(son.id);
      const secenek = CEVAP[rol];
      try { await cagir(bot, 'sendMessage', { tripId: t.id, metin: secenek[Math.floor(Math.random() * secenek.length)] }); } catch { /* yolculuk bitti */ }
    }
  }

  // senin sürücün için deneme yolcuları talep oluşturur
  let sonTalep = 0, sonSehir = Date.now() - 15000;
  const sehirTalep = new Set();
  async function botYolcular() {
    const now = Date.now();
    const ben = (await S.query('driverLocs', [['online', '==', true]])).filter(l => !l.id.startsWith('bot'));
    for (const l of ben) {
      const d = await S.get(`drivers/${l.id}`);
      if (!d || d.aktifYolculuk || !(d.paketBitis > now)) continue;
      const acik = (await S.query('trips', [['durum', '==', 'araniyor']])).filter(t => t.yolcuId.startsWith('yb') && !sehirTalep.has(t.id));
      if (acik.length >= 2 || now - sonTalep < 15000) continue;
      const bosYolcu = [];
      for (let i = 1; i <= BOT_YOLCU.length; i++) {
        const a = await S.query('trips', [['yolcuId', '==', 'yb' + i], ['aktif', '==', true]], { limit: 1 });
        if (!a.length) bosYolcu.push('yb' + i);
      }
      if (!bosYolcu.length) continue;
      const uid = bosYolcu[Math.floor(Math.random() * bosYolcu.length)];
      const alis = yakin(l, 2.2), hedefYer = rastgeleYer(enYakinYer(alis)), varis = { lat: hedefYer.lat, lng: hedefYer.lng };
      const kurye = d.arac?.tip !== 'taksi' && Math.random() < 0.25;
      try {
        const q = await cagir(uid, 'quote', { alis, varis, tip: kurye ? 'kurye' : 'yolculuk' });
        const sinif = d.arac?.tip === 'taksi' ? 'taksi' : d.arac?.tip === 'motosiklet' ? 'moto' : (d.premium && Math.random() < 0.3 ? 'prem' : 'eko');
        const anahtar = kurye ? (d.arac?.tip === 'otomobil' && Math.random() < 0.4 ? 'buyuk' : 'kucuk') : sinif;
        const teklif = Math.round(q.fiyat[anahtar] * (0.95 + Math.random() * 0.2) / 5) * 5;
        await cagir(uid, 'createTrip', { quoteId: q.quoteId, sinif, paketBoy: kurye ? anahtar : undefined, teklif: Math.max(q.sinir[anahtar].min, teklif), odeme: sinif === 'taksi' ? (Math.random() < 0.5 ? 'nakit' : 'kart') : Math.random() < 0.75 ? 'nakit' : 'iban', alisAdres: yerAdi(alis), varisAdres: hedefYer.ad, alici: kurye ? { ad: 'Deneme Alıcı', tel: '05330000099' } : undefined });
        sonTalep = now;
      } catch (e) { console.warn('Deneme talebi oluşmadı', e.message); }
    }
    // şehir hareketi: yönetim panelinde canlı veri görünsün diye deneme yolcuları deneme sürücülerinden de araç çağırır
    if (now - sonSehir > 20000) {
      sonSehir = now;
      const acikSehir = [...sehirTalep].length ? (await S.query('trips', [['aktif', '==', true]])).filter(t => sehirTalep.has(t.id)).length : 0;
      if (acikSehir < 3) {
        const bos = [];
        for (let i = 1; i <= BOT_YOLCU.length; i++) {
          const a = await S.query('trips', [['yolcuId', '==', 'yb' + i], ['aktif', '==', true]], { limit: 1 });
          if (!a.length) bos.push('yb' + i);
        }
        if (bos.length) {
          const uid = bos[Math.floor(Math.random() * bos.length)];
          const aYer = rastgeleYer(), bYer = rastgeleYer(aYer);
          const alis = yakin(aYer, 0.6), varis = { lat: bYer.lat, lng: bYer.lng };
          const kurye = Math.random() < 0.2;
          const sinif = ['taksi', 'taksi', 'eko', 'eko', 'prem', 'moto'][Math.floor(Math.random() * 6)];
          try {
            const q = await cagir(uid, 'quote', { alis, varis, tip: kurye ? 'kurye' : 'yolculuk' });
            const anahtar = kurye ? (Math.random() < 0.3 ? 'buyuk' : 'kucuk') : sinif;
            const teklif = Math.round(q.fiyat[anahtar] * (1 + Math.random() * 0.15) / 5) * 5;
            const r = await cagir(uid, 'createTrip', { quoteId: q.quoteId, sinif, paketBoy: kurye ? anahtar : undefined, teklif: Math.min(q.sinir[anahtar].max, Math.max(q.sinir[anahtar].min, teklif)), odeme: sinif === 'taksi' ? (Math.random() < 0.5 ? 'nakit' : 'kart') : Math.random() < 0.7 ? 'nakit' : 'iban', alisAdres: yerAdi(alis), varisAdres: bYer.ad, alici: kurye ? { ad: 'Deneme Alıcı', tel: '05330000099' } : undefined });
            sehirTalep.add(r.tripId);
          } catch (e) { console.warn('Şehir talebi oluşmadı', e.message); }
        }
      }
    }
    // biten deneme yolculuklarını yolcular puanlar ve kapatır
    for (let i = 1; i <= BOT_YOLCU.length; i++) {
      for (const t of await S.query('trips', [['yolcuId', '==', 'yb' + i], ['aktif', '==', true]])) {
        try {
          if (t.durum === 'tamamlandi') await cagir('yb' + i, 'rateTrip', { tripId: t.id, puan: 5, etiketler: ['guleryuz', 'guvenli'] });
          else if (['bulunamadi', 'iptal'].includes(t.durum)) await cagir('yb' + i, 'closeTrip', { tripId: t.id });
        } catch { /* sonraki turda */ }
      }
    }
  }

  // sen sürücüyken araç kendiliğinden yola çıkar (deneme)
  const benimHedef = {};
  async function benimSurucum() {
    const aktifler = (await S.query('drivers', [['online', '==', true]])).filter(d => !d.id.startsWith('bot') && d.aktifYolculuk);
    for (const d of aktifler) {
      const tr = await S.get(`trips/${d.aktifYolculuk}`);
      if (!tr) continue;
      const anahtar = tr.durum === 'yolda' ? 'yolda' : tr.durum === 'yolculukta' ? 'yolculukta' : null;
      if (!anahtar || benimHedef[d.id] === d.aktifYolculuk + anahtar) continue;
      benimHedef[d.id] = d.aktifYolculuk + anahtar;
      if (anahtar === 'yolda') surucuyuGotur(d.id, tr);
      else varisaGotur(d.id, tr);
    }
  }

  let degisti = true;
  S.subscribe(() => { degisti = true; });
  const kaydet = () => { if (degisti) { yazLS(ANAHTAR, { d: S.d, o: oturumlar }); degisti = false; } };
  const hazir = tohumla();
  let sayac = 0;
  let donuyor = false; // bir tur bitmeden yenisi başlamasın (aynı sürücüye iki iş verilmesin)
  setInterval(async () => {
    await hazir;
    if (donuyor) return;
    donuyor = true;
    try {
      await hareketEttir();
      if (sayac % 2 === 0) { await botlar(); await benimSurucum(); }
      if (sayac % 3 === 0) await botYolcular();
      await mesajCevapla();
      if (sayac % 5 === 0) await H.tick(S);
    } catch (e) { console.warn('Deneme döngüsü', e); }
    finally { donuyor = false; }
    sayac++;
  }, 1000);
  setInterval(kaydet, 2500);
  addEventListener('pagehide', kaydet);

  return {
    S, svc, hazir, smsler,
    smsDinle(f) { sms_dinleyici.add(f); return () => sms_dinleyici.delete(f); },
    oturum: app => oturumlar[app] || null,
    async girisYap(app, tel, kod) {
      await hazir;
      const { uid } = await H.verifyOtp({}, { tel, kod, app }, { S, svc });
      oturumlar[app] = { uid, tel: normTel(tel), admin: app === 'yonetim' };
      degisti = true;
      return oturumlar[app];
    },
    cikis(app) { delete oturumlar[app]; degisti = true; },
    async cagir(app, ad, veri) {
      await hazir;
      const o = oturumlar[app];
      if (!H[ad] || ['tick', 'paketTanimla'].includes(ad)) throw new AppError('not-found', 'Bilinmeyen işlem.');
      if (ad === 'startPackagePayment') {
        const r = await H.startPackagePayment(ctx(o?.uid), veri, { S, svc });
        return { ...r, deneme: true };
      }
      return H[ad]({ uid: o?.uid || null, admin: !!o?.admin, ip: null }, veri || {}, { S, svc });
    },
    async odemeTamamla(odemeId) {
      const o = await S.get(`payments/${odemeId}`);
      return H.paketTanimla(S, odemeId, { basarili: true, tutar: o?.fiyat, ref: 'deneme' });
    },
    sifirla() { try { localStorage.removeItem(ANAHTAR); } catch { /* yok */ } location.reload(); }
  };
}
