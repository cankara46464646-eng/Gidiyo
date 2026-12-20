// Gidiyo sunucu fonksiyonları (Firebase Functions 2. nesil)
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getMessaging } from 'firebase-admin/messaging';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import { setGlobalOptions, logger } from 'firebase-functions/v2';
import Iyzipay from 'iyzipay';
import { H, AppError, bildirim, ayarlar, yakinSinirlari, distanceBetween } from './src/core.js';
import { fsStore } from './src/fsstore.js';

initializeApp();
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });
const S = fsStore(db);
const BOLGE = 'europe-west1';
setGlobalOptions({ region: BOLGE, maxInstances: 20 });

const NETGSM_USER = defineSecret('NETGSM_USER');
const NETGSM_PASS = defineSecret('NETGSM_PASS');
const NETGSM_HEADER = defineString('NETGSM_HEADER', { default: 'GEZION' });
const MAPS_KEY = defineSecret('MAPS_SERVER_KEY');
const IYZICO_KEY = defineSecret('IYZICO_API_KEY');
const IYZICO_SECRET = defineSecret('IYZICO_SECRET_KEY');
const IYZICO_URL = defineString('IYZICO_BASE_URL', { default: 'https://sandbox-api.iyzipay.com' });
const WEB_URL = defineString('WEB_URL', { default: '' });
const TEST_TEL = defineString('TEST_TEL', { default: '' });
const TEST_KOD = defineString('TEST_KOD', { default: '' });
const SMS_GIZLI = [NETGSM_USER, NETGSM_PASS];
const IYZICO_GIZLI = [IYZICO_KEY, IYZICO_SECRET];

const projeId = () => process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
const webUrl = () => WEB_URL.value() || `https://${projeId()}.web.app`;
const iyzicoDonusUrl = () => `https://${BOLGE}-${projeId()}.cloudfunctions.net/iyzicoDonus`;
const iyzico = () => new Iyzipay({ apiKey: IYZICO_KEY.value(), secretKey: IYZICO_SECRET.value(), uri: IYZICO_URL.value() });
const sozVer = (fn, istek) => new Promise((res, rej) => fn(istek, (e, r) => (e ? rej(e) : res(r))));

const svc = {
  get testTel() { return TEST_TEL.value() || null; },
  get testKod() { return TEST_KOD.value() || null; },
  async sms(tel, mesaj) {
    if (process.env.FUNCTIONS_EMULATOR === 'true' && !process.env.NETGSM_USER) { logger.info('SMS (emülatör)', tel, mesaj); return; }
    const u = new URL('https://api.netgsm.com.tr/sms/send/get');
    u.search = new URLSearchParams({ usercode: NETGSM_USER.value(), password: NETGSM_PASS.value(), gsmno: '90' + tel, message: mesaj, msgheader: NETGSM_HEADER.value(), dil: 'TR' });
    const r = await fetch(u);
    const t = (await r.text()).trim();
    if (!/^0[0-2](\s|$)/.test(t)) {
      logger.error('Netgsm hatası', { cevap: t });
      throw new AppError('unavailable', 'SMS gönderilemedi. Biraz sonra tekrar dene.');
    }
  },
  async route(a, b) {
    const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': MAPS_KEY.value(), 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline' },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
        destination: { location: { latLng: { latitude: b.lat, longitude: b.lng } } },
        travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', languageCode: 'tr-TR', units: 'METRIC'
      })
    });
    const j = await r.json();
    const ro = j.routes?.[0];
    if (!ro) { logger.error('Rota bulunamadı', j); throw new AppError('not-found', 'Bu iki nokta arasında rota bulunamadı.'); }
    return { km: ro.distanceMeters / 1000, dk: parseInt(ro.duration, 10) / 60, poly: ro.polyline?.encodedPolyline || null };
  },
  async uidForTel(tel) {
    const auth = getAuth(), ph = '+90' + tel;
    try { return (await auth.getUserByPhoneNumber(ph)).uid; }
    catch (e) {
      if (e.code !== 'auth/user-not-found') throw e;
      return (await auth.createUser({ phoneNumber: ph })).uid;
    }
  },
  takipUrl: t => `${webUrl()}/takip/?t=${t}`,
  async iyzicoInit({ odemeId, fiyat, paketAd, surucu, ip }) {
    const tutar = Number(fiyat).toFixed(2);
    const r = await sozVer((i, cb) => iyzico().checkoutFormInitialize.create(i, cb), {
      locale: 'tr', conversationId: odemeId, price: tutar, paidPrice: tutar, currency: 'TRY', basketId: odemeId,
      paymentGroup: 'PRODUCT', callbackUrl: `${iyzicoDonusUrl()}?o=${odemeId}`, enabledInstallments: [1],
      buyer: {
        id: surucu.uid, name: surucu.ad, surname: surucu.soyad, gsmNumber: '+90' + surucu.tel, email: surucu.eposta,
        identityNumber: surucu.tckn, registrationAddress: surucu.sehir, ip: ip || '85.34.78.112', city: surucu.sehir, country: 'Turkey'
      },
      billingAddress: { contactName: `${surucu.ad} ${surucu.soyad}`, city: surucu.sehir, country: 'Turkey', address: surucu.sehir },
      basketItems: [{ id: odemeId, name: `Gidiyo Sürücü ${paketAd} paket`, category1: 'Hizmet', itemType: 'VIRTUAL', price: tutar }]
    });
    if (r.status !== 'success') {
      logger.error('iyzico başlatma hatası', r);
      throw new AppError('unavailable', 'Ödeme sayfası açılamadı. Biraz sonra tekrar dene.');
    }
    return { url: r.paymentPageUrl, token: r.token };
  }
};

const baglam = req => ({ uid: req.auth?.uid || null, admin: req.auth?.token?.admin === true, ip: req.rawRequest?.ip || null });
async function calistir(ad, fn) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof AppError) throw new HttpsError(e.code, e.message);
    logger.error(ad, e);
    throw new HttpsError('internal', 'Bir sorun oluştu. Biraz sonra tekrar dene.');
  }
}
const cagri = (ad, secenek = {}) => onCall(secenek, req => calistir(ad, () => H[ad](baglam(req), req.data || {}, { S, svc })));

export const sendOtp = cagri('sendOtp', { secrets: SMS_GIZLI });
export const verifyOtp = onCall(req => calistir('verifyOtp', async () => {
  const { uid } = await H.verifyOtp(baglam(req), req.data || {}, { S, svc });
  return { token: await getAuth().createCustomToken(uid) };
}));
export const quote = cagri('quote', { secrets: [MAPS_KEY] });
export const createTrip = cagri('createTrip');
export const raiseOffer = cagri('raiseOffer');
export const cancelTrip = cagri('cancelTrip');
export const closeTrip = cagri('closeTrip');
export const rateTrip = cagri('rateTrip');
export const contactInfo = cagri('contactInfo');
export const setOnline = cagri('setOnline');
export const acceptTrip = cagri('acceptTrip', { secrets: SMS_GIZLI });
export const arrived = cagri('arrived');
export const startTrip = cagri('startTrip');
export const pickupParcel = cagri('pickupParcel');
export const finishTrip = cagri('finishTrip');
export const confirmPayment = cagri('confirmPayment');
export const deliverParcel = cagri('deliverParcel');
export const driverCancel = cagri('driverCancel');
export const submitApplication = cagri('submitApplication');
export const startPackagePayment = cagri('startPackagePayment', { secrets: IYZICO_GIZLI });
export const reviewDriver = cagri('reviewDriver', { secrets: SMS_GIZLI });
export const grantPackage = cagri('grantPackage');
export const adminCancelTrip = cagri('adminCancelTrip');
export const rateRider = cagri('rateRider');
export const sendMessage = cagri('sendMessage');
export const updateIban = cagri('updateIban');
export const getInviteCode = cagri('getInviteCode');
export const deleteAccount = onCall(req => calistir('deleteAccount', async () => {
  const r = await H.deleteAccount(baglam(req), req.data || {}, { S, svc });
  const kalan = await Promise.all([S.get(`users/${req.auth.uid}`), S.get(`drivers/${req.auth.uid}`)]);
  if (!kalan[0] && !kalan[1]) await getAuth().deleteUser(req.auth.uid);
  return r;
}));

const sonucSayfasi = (ok, mesaj) => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gidiyo ödeme</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#fff;color:#000;text-align:center;padding:24px}
.i{width:72px;height:72px;border-radius:50%;margin:0 auto 12px;display:grid;place-items:center;font-size:36px;background:${ok ? '#00E05A' : '#FFE8E6'};color:${ok ? '#00300F' : '#B3261E'}}
a{display:inline-block;margin-top:18px;background:#000;color:#fff;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:700}
@media(prefers-color-scheme:dark){body{background:#000;color:#fff}a{background:#00E05A;color:#00240C}}</style></head>
<body><div><div class="i">${ok ? '✓' : '!'}</div><h1>${ok ? 'Paketin tanımlandı' : 'Ödeme tamamlanamadı'}</h1>
<p>${ok ? 'Gidiyo Sürücü uygulamasına dönüp çevrimiçi olabilirsin.' : (String(mesaj || 'Kart bilgilerini kontrol edip tekrar dene.').replace(/[<>&]/g, ''))}</p>
<a href="gidiyosurucu://paket">Uygulamaya dön</a></div></body></html>`;

export const iyzicoDonus = onRequest({ secrets: IYZICO_GIZLI }, async (req, res) => {
  const odemeId = String(req.query.o || '');
  const token = String(req.body?.token || req.query.token || '');
  let ok = false, mesaj = '';
  try {
    const o = await S.get(`payments/${odemeId}`);
    if (!o || !token || o.token !== token) throw new Error('Ödeme eşleşmedi');
    const r = await sozVer((i, cb) => iyzico().checkoutForm.retrieve(i, cb), { locale: 'tr', conversationId: odemeId, token });
    const basarili = r.status === 'success' && r.paymentStatus === 'SUCCESS' && (!r.basketId || r.basketId === odemeId);
    mesaj = r.errorMessage || '';
    const s = await H.paketTanimla(S, odemeId, { basarili, tutar: Number(r.paidPrice), ref: r.paymentId || null, mesaj });
    ok = basarili && s.ok;
  } catch (e) { logger.error('iyzicoDonus', e); }
  res.set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'no-store').send(sonucSayfasi(ok, mesaj));
});

export const takip = onRequest({ cors: true }, async (req, res) => {
  try {
    const r = await H.takipBilgi({}, { t: req.query.t }, { S, svc });
    res.set('Cache-Control', 'no-store').json(r);
  } catch (e) {
    res.status(e instanceof AppError ? 400 : 500).json({ hata: e instanceof AppError ? e.message : 'Bir sorun oluştu.' });
  }
});

export const zamanlayici = onSchedule({ schedule: 'every 1 minutes', timeZone: 'Europe/Istanbul' }, async () => {
  const r = await H.tick(S);
  if (r.bulunamadi || r.planli || r.cevrimdisi) logger.info('Zamanlayıcı', r);
});

async function gonder(token, baslik, metin, veri = {}) {
  if (!token) return;
  try {
    await getMessaging().send({ token, notification: { title: baslik, body: metin }, data: veri, apns: { payload: { aps: { sound: 'default' } } }, android: { priority: 'high', notification: { sound: 'default' } } });
  } catch (e) { logger.warn('Bildirim gönderilemedi', e.code || e.message); }
}

async function yakinSuruculereBildir(id, t) {
  const cfg = await ayarlar(S);
  const merkez = [t.alis.lat, t.alis.lng];
  const sorgular = yakinSinirlari(t.alis, cfg.aramaYaricapKm).map(([bas, son]) => db.collection('driverLocs').orderBy('geohash').startAt(bas).endAt(son).get());
  const sonuclar = (await Promise.all(sorgular)).flatMap(s => s.docs);
  const uygun = sonuclar.filter(d => {
    const l = d.data();
    if (!l.online || l.mesgul || distanceBetween([l.lat, l.lng], merkez) > cfg.aramaYaricapKm) return false;
    if (t.tip === 'kurye') return t.paketBoy === 'buyuk' ? l.aracTip === 'otomobil' : ['otomobil', 'motosiklet'].includes(l.aracTip);
    return (l.siniflar || []).includes(t.sinif);
  }).slice(0, 30);
  const tokenlar = await Promise.all(uygun.map(async d => (await S.get(`drivers/${d.id}`))?.fcm));
  const baslik = t.tip === 'kurye' ? `Yeni kurye talebi · ${t.teklif} ₺` : `Yeni yolculuk talebi · ${t.teklif} ₺`;
  await Promise.all(tokenlar.map(tk => gonder(tk, baslik, `${t.alis.adres} → ${t.varis.adres}`, { tripId: id })));
}

export const yolculukOlustu = onDocumentCreated('trips/{id}', async e => {
  const t = e.data?.data();
  if (t?.durum === 'araniyor') await yakinSuruculereBildir(e.params.id, t);
});

// yeni mesaj karşı tarafa bildirim olarak gider
export const mesajGeldi = onDocumentCreated('trips/{id}/mesajlar/{mesaj}', async e => {
  const m = e.data?.data();
  if (!m) return;
  const tr = await S.get(`trips/${e.params.id}`);
  if (!tr) return;
  const kisi = m.kimden === 'yolcu' ? await S.get(`drivers/${tr.surucuId}`) : await S.get(`users/${tr.yolcuId}`);
  const ad = m.kimden === 'yolcu' ? tr.yolcuAd || 'Yolcu' : tr.surucu?.ad || 'Sürücün';
  await gonder(kisi?.fcm, ad, m.metin, { tripId: e.params.id, tur: 'mesaj' });
});

export const yolculukDegisti = onDocumentUpdated('trips/{id}', async e => {
  const once = e.data.before.data(), sonra = e.data.after.data();
  if (sonra.durum === 'araniyor' && once.durum !== 'araniyor' && once.durum !== 'bulunamadi') await yakinSuruculereBildir(e.params.id, sonra);
  for (const b of [].concat(bildirim(once, sonra) || [])) {
    const kisi = b.kime === 'yolcu' ? await S.get(`users/${sonra.yolcuId}`) : await S.get(`drivers/${once.surucuId}`);
    await gonder(kisi?.fcm, b.baslik, b.metin, { tripId: e.params.id });
  }
});
