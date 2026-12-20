import test from 'node:test';
import assert from 'node:assert/strict';
import { H, AppError, normTel, tcknGecerli, sinirlar, DEFAULT_CONFIG, oner, bildirim, taksiTahmin } from '../src/core.js';
import { MemStore } from '../src/memstore.js';

function ortam() {
  let saat = Date.UTC(2026, 11, 18, 10, 0, 0);
  const S = new MemStore({ clock: () => saat });
  const smsler = [];
  const svc = {
    sms: async (tel, msg, ek) => { smsler.push({ tel, msg, ek }); },
    route: async (a, b) => ({ km: 5.2, dk: 14, path: [a, b] }),
    uidForTel: async tel => 'u' + tel,
    takipUrl: t => 'https://ornek/takip?t=' + t,
    iyzicoInit: async ({ odemeId }) => ({ url: 'https://odeme/' + odemeId, token: 'tok' + odemeId }),
    testTel: '5550000000', testKod: '123456'
  };
  return { S, svc, smsler, ilerlet: ms => { saat += ms; } };
}
const deps = o => ({ S: o.S, svc: o.svc });
const KONUM = { lat: 37.5753, lng: 36.9228 }, VARIS = { lat: 37.60, lng: 36.95 };
const TCKN = '10000000146';

async function girisYap(o, tel, app) {
  await H.sendOtp({}, { tel }, deps(o));
  const kod = o.smsler.at(-1).ek.kod;
  const { uid } = await H.verifyOtp({}, { tel, kod, app }, deps(o));
  return { uid, tel: normTel(tel) };
}
async function onayliSurucu(o, tel, arac = 'otomobil') {
  const { uid } = await girisYap(o, tel, 'surucu');
  const ctx = { uid };
  await H.submitApplication(ctx, {
    ad: 'Mehmet', soyad: 'Yılmaz', tckn: TCKN, eposta: 'mehmet@ornek.com', sehir: 'kahramanmaras', onay: true,
    arac: { tip: arac, marka: 'Fiat', model: 'Egea', renk: 'Beyaz', yil: 2021, plaka: '46 ABC 123' },
    belgeler: { ehliyet: 'a', kimlik: 'b', adliSicil: 'c', ruhsat: 'd', aracFoto: 'e', taksiBelge: 'f' }
  }, deps(o));
  await H.reviewDriver({ uid: 'admin', admin: true }, { uid, karar: 'onayli' }, deps(o));
  await H.grantPackage({ uid: 'admin', admin: true }, { uid, tip: 'haftalik' }, deps(o));
  await H.setOnline(ctx, { online: true, konum: KONUM }, deps(o));
  return ctx;
}
async function yolcu(o, tel = '0532 111 22 33') {
  const { uid } = await girisYap(o, tel, 'yolcu');
  await o.S.update(`users/${uid}`, { ad: 'Can', soyad: 'Kara' });
  return { uid };
}
const hataKodu = async (p, kod) => { await assert.rejects(p, e => e instanceof AppError && e.code === kod); };

test('telefon ve TCKN doğrulama', () => {
  assert.equal(normTel('0532 111 22 33'), '5321112233');
  assert.equal(normTel('+90 532 111 2233'), '5321112233');
  assert.equal(normTel('0212 111 22 33'), null);
  assert.equal(tcknGecerli(TCKN), true);
  assert.equal(tcknGecerli('12345678901'), false);
});

test('fiyat önerisi ve sınırlar', () => {
  const s = oner(DEFAULT_CONFIG, 'eko', 5.2, 14);
  assert.equal(s % 5, 0);
  assert.deepEqual(sinirlar(DEFAULT_CONFIG, 200), { min: 160, max: 400 });
});

test('SMS kodu: bekleme, hatalı kod, süre', async () => {
  const o = ortam();
  await H.sendOtp({}, { tel: '05321112233' }, deps(o));
  await hataKodu(H.sendOtp({}, { tel: '05321112233' }, deps(o)), 'resource-exhausted');
  await hataKodu(H.verifyOtp({}, { tel: '05321112233', kod: '000000' }, deps(o)), 'invalid-argument');
  o.ilerlet(200000);
  await hataKodu(H.verifyOtp({}, { tel: '05321112233', kod: o.smsler[0].ek.kod }, deps(o)), 'deadline-exceeded');
  const t = await H.verifyOtp({}, { tel: '5550000000', kod: '123456' }, deps(o));
  assert.equal(t.uid, 'u5550000000');
});

test('tam yolculuk akışı: teklif, kabul, kod, ödeme, puan', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const s = await onayliSurucu(o, '05051112233');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS, tip: 'yolculuk' }, deps(o));
  assert.ok(q.fiyat.eko > 0 && q.fiyat.taksi > 0);
  await hataKodu(H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.sinir.eko.min - 5, odeme: 'nakit' }, deps(o)), 'invalid-argument');
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko, odeme: 'nakit', alisAdres: 'Ev', varisAdres: 'AVM' }, deps(o));
  const q2 = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  await hataKodu(H.createTrip(y, { quoteId: q2.quoteId, sinif: 'eko', teklif: q2.fiyat.eko }, deps(o)), 'failed-precondition');
  await H.raiseOffer(y, { tripId, miktar: 10 }, deps(o));
  assert.equal((await o.S.get(`trips/${tripId}`)).teklif, q.fiyat.eko + 10);
  await H.acceptTrip(s, { tripId }, deps(o));
  const s2 = await onayliSurucu(o, '05061112233');
  await hataKodu(H.acceptTrip(s2, { tripId }, deps(o)), 'failed-precondition');
  let tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.durum, 'yolda');
  assert.equal(tr.surucu.ad, 'Mehmet Y.');
  await hataKodu(H.startTrip(s, { tripId, kod: '1234' }, deps(o)), 'failed-precondition');
  await H.arrived(s, { tripId }, deps(o));
  await hataKodu(H.startTrip(s, { tripId, kod: '0000' }, deps(o)), 'invalid-argument');
  const kod = (await o.S.get(`trips/${tripId}/gizli/kod`)).kod;
  await H.startTrip(s, { tripId, kod }, deps(o));
  await hataKodu(H.cancelTrip(y, { tripId }, deps(o)), 'failed-precondition');
  const ilt = await H.contactInfo(y, { tripId }, deps(o));
  assert.equal(ilt.tel, '5051112233');
  await H.finishTrip(s, { tripId }, deps(o));
  const r = await H.confirmPayment(s, { tripId }, deps(o));
  assert.equal(r.kazanc, q.fiyat.eko + 10);
  const dr = await o.S.get(`drivers/${s.uid}`);
  assert.equal(dr.aktifYolculuk, null);
  assert.equal(dr.yolculukSayisi, 1);
  assert.equal((await o.S.get(`driverLocs/${s.uid}`)).mesgul, false);
  await H.rateTrip(y, { tripId, puan: 4 }, deps(o));
  tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.aktif, false);
  assert.equal((await o.S.get(`drivers/${s.uid}`)).puanSayi, 1);
  await hataKodu(H.contactInfo(y, { tripId }, deps(o)), 'failed-precondition');
});

test('kurye: alıcıya SMS, paket alımı, teslim kodu', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const moto = await onayliSurucu(o, '05051112244', 'motosiklet');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS, tip: 'kurye' }, deps(o));
  await hataKodu(H.createTrip(y, { quoteId: q.quoteId, paketBoy: 'orta', teklif: q.fiyat.orta, alici: { ad: 'Ayşe', tel: '123' } }, deps(o)), 'invalid-argument');
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, paketBoy: 'orta', teklif: q.fiyat.orta, alici: { ad: 'Ayşe Demir', tel: '0533 222 33 44' } }, deps(o));
  await H.acceptTrip(moto, { tripId }, deps(o));
  const sms = o.smsler.find(m => m.tel === '5332223344');
  const g = await o.S.get(`trips/${tripId}/gizli/kod`);
  assert.ok(sms.msg.includes(g.teslimKodu));
  await H.arrived(moto, { tripId }, deps(o));
  await H.pickupParcel(moto, { tripId }, deps(o));
  await hataKodu(H.deliverParcel(moto, { tripId, kod: '0000' }, deps(o)), 'invalid-argument');
  await H.deliverParcel(moto, { tripId, kod: g.teslimKodu }, deps(o));
  assert.equal((await o.S.get(`trips/${tripId}`)).durum, 'tamamlandi');
});

test('büyük paket motosiklete gitmez; taksi talebi otomobile gitmez', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const moto = await onayliSurucu(o, '05051112255', 'motosiklet');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS, tip: 'kurye' }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, paketBoy: 'buyuk', teklif: q.fiyat.buyuk, alici: { ad: 'Ali Veli', tel: '05332223344' } }, deps(o));
  await hataKodu(H.acceptTrip(moto, { tripId }, deps(o)), 'failed-precondition');
  await H.cancelTrip(y, { tripId }, deps(o));
  const oto = await onayliSurucu(o, '05051112266');
  const q2 = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  const t2 = await H.createTrip(y, { quoteId: q2.quoteId, sinif: 'taksi', teklif: q2.fiyat.taksi }, deps(o));
  await hataKodu(H.acceptTrip(oto, { tripId: t2.tripId }, deps(o)), 'failed-precondition');
});

test('sürücü iptali talebi tekrar aramaya açar; zaman aşımı bulunamadı yapar', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const s = await onayliSurucu(o, '05051112277');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko }, deps(o));
  await H.acceptTrip(s, { tripId }, deps(o));
  await H.driverCancel(s, { tripId }, deps(o));
  let tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.durum, 'araniyor');
  assert.equal(tr.surucuId, null);
  assert.equal((await o.S.get(`drivers/${s.uid}`)).aktifYolculuk, null);
  o.ilerlet(9 * 60000);
  await H.tick(o.S);
  tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.durum, 'bulunamadi');
  await H.raiseOffer(y, { tripId, miktar: 20 }, deps(o));
  assert.equal((await o.S.get(`trips/${tripId}`)).durum, 'araniyor');
});

test('planlı yolculuk zamanı gelince aramaya başlar', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const q = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  await hataKodu(H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko, planZaman: o.S.now() + 5 * 60000 }, deps(o)), 'invalid-argument');
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko, planZaman: o.S.now() + 2 * 3600000 }, deps(o));
  assert.equal((await o.S.get(`trips/${tripId}`)).aktif, false);
  o.ilerlet(105 * 60000);
  await H.tick(o.S);
  const tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.durum, 'araniyor');
  assert.equal(tr.aktif, true);
});

test('paket: başvuru onaysız alınamaz, ödeme tekrar işlenmez, süre uzar', async () => {
  const o = ortam();
  const { uid } = await girisYap(o, '05071112233', 'surucu');
  await hataKodu(H.startPackagePayment({ uid }, { tip: 'gunluk' }, deps(o)), 'failed-precondition');
  const s = await onayliSurucu(o, '05081112233');
  const once = (await o.S.get(`drivers/${s.uid}`)).paketBitis;
  const r = await H.startPackagePayment(s, { tip: 'gunluk' }, deps(o));
  assert.ok(r.url.includes(r.odemeId));
  await H.paketTanimla(o.S, r.odemeId, { basarili: true, tutar: 149, ref: 'x' });
  await H.paketTanimla(o.S, r.odemeId, { basarili: true, tutar: 149, ref: 'x' });
  const sonra = (await o.S.get(`drivers/${s.uid}`)).paketBitis;
  assert.equal(sonra - once, 864e5);
  const r2 = await H.startPackagePayment(s, { tip: 'haftalik' }, deps(o));
  await H.paketTanimla(o.S, r2.odemeId, { basarili: true, tutar: 1, ref: 'y' });
  assert.equal((await o.S.get(`payments/${r2.odemeId}`)).durum, 'inceleme');
});

test('paketi biten sürücü çevrimiçi olamaz ve talep alamaz', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const s = await onayliSurucu(o, '05091112233');
  o.ilerlet(8 * 864e5);
  await H.tick(o.S);
  assert.equal((await o.S.get(`drivers/${s.uid}`)).online, false);
  await hataKodu(H.setOnline(s, { online: true, konum: KONUM }, deps(o)), 'failed-precondition');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko }, deps(o));
  await hataKodu(H.acceptTrip(s, { tripId }, deps(o)), 'failed-precondition');
});

test('hizmet dışı bölge ve yetki kontrolleri', async () => {
  const o = ortam();
  const y = await yolcu(o);
  await hataKodu(H.quote(y, { alis: { lat: 41.0, lng: 29.0 }, varis: VARIS }, deps(o)), 'failed-precondition');
  await hataKodu(H.reviewDriver(y, { uid: 'x', karar: 'onayli' }, deps(o)), 'permission-denied');
  await hataKodu(H.quote({}, { alis: KONUM, varis: VARIS }, deps(o)), 'unauthenticated');
});

test('takip bağlantısı yalnızca devam eden yolculukta bilgi verir', async () => {
  const o = ortam();
  const y = await yolcu(o);
  const s = await onayliSurucu(o, '05101112233');
  const q = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko }, deps(o));
  const tr = await o.S.get(`trips/${tripId}`);
  await H.acceptTrip(s, { tripId }, deps(o));
  const b = await H.takipBilgi({}, { t: tr.takip }, deps(o));
  assert.equal(b.durum, 'yolda');
  assert.ok(b.konum);
  assert.equal(b.surucu.ad, 'Mehmet Y.');
  assert.equal(JSON.stringify(b).includes('5051'), false);
  await H.cancelTrip(y, { tripId }, deps(o));
  assert.equal((await H.takipBilgi({}, { t: tr.takip }, deps(o))).bitti, true);
});

test('bildirim metinleri', () => {
  assert.equal(bildirim({ durum: 'araniyor' }, { durum: 'yolda', surucu: { ad: 'A B.', arac: { plaka: '46 X 1' } } }).kime, 'yolcu');
  assert.equal(bildirim({ durum: 'yolda', surucuId: 's' }, { durum: 'iptal', iptalEden: 'yolcu' }).kime, 'surucu');
  assert.equal(bildirim({ durum: 'yolda' }, { durum: 'yolda' }), null);
});

test('yönetim: yolculuğu kapatma, sürücüyü durdurma, premium', async () => {
  const o = ortam();
  const s = await onayliSurucu(o, '0505 222 33 44');
  const y = await yolcu(o);
  const q = await H.quote(y, { alis: KONUM, varis: VARIS, tip: 'yolculuk' }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko, odeme: 'nakit' }, deps(o));
  await H.acceptTrip(s, { tripId }, deps(o));
  const adm = { uid: 'admin', admin: true };
  await hataKodu(H.adminCancelTrip(s, { tripId }, deps(o)), 'permission-denied');
  await hataKodu(H.reviewDriver(adm, { uid: s.uid, karar: 'reddedildi' }, deps(o)), 'failed-precondition');
  await H.adminCancelTrip(adm, { tripId, neden: 'Test' }, deps(o));
  const t = await o.S.get(`trips/${tripId}`);
  assert.equal(t.durum, 'iptal'); assert.equal(t.iptalEden, 'yonetim'); assert.equal(t.aktif, false);
  assert.equal((await o.S.get(`drivers/${s.uid}`)).aktifYolculuk, null);
  const b = bildirim({ durum: 'yolda', surucuId: s.uid }, t);
  assert.equal(b.length, 2);
  await hataKodu(H.adminCancelTrip(adm, { tripId }, deps(o)), 'failed-precondition');
  // premium aç: SMS tekrar gitmez, sınıflar güncellenir
  const smsOnce = o.smsler.length;
  await H.reviewDriver(adm, { uid: s.uid, karar: 'onayli', premium: true }, deps(o));
  assert.equal(o.smsler.length, smsOnce);
  assert.deepEqual((await o.S.get(`driverLocs/${s.uid}`)).siniflar, ['eko', 'prem']);
  // durdur: çevrimdışı olur, SMS gider
  await H.reviewDriver(adm, { uid: s.uid, karar: 'reddedildi', not: 'Şikayet' }, deps(o));
  assert.equal((await o.S.get(`driverLocs/${s.uid}`)).online, false);
  assert.match(o.smsler.at(-1).msg, /durduruldu/);
  await hataKodu(H.grantPackage(adm, { uid: s.uid, tip: 'gunluk' }, deps(o)), 'failed-precondition');
  const odeme = (await o.S.query('payments', [['uid', '==', s.uid]]))[0];
  assert.equal(odeme.surucuAd, 'Mehmet Yılmaz');
});

test('mesajlaşma, etiketli puan, sürücünün yolcuyu puanlaması', async () => {
  const o = ortam();
  const s = await onayliSurucu(o, '0505 222 33 55');
  const y = await yolcu(o);
  const q = await H.quote(y, { alis: KONUM, varis: VARIS, tip: 'yolculuk' }, deps(o));
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'eko', teklif: q.fiyat.eko, odeme: 'nakit' }, deps(o));
  await hataKodu(H.sendMessage(y, { tripId, metin: 'Merhaba' }, deps(o)), 'failed-precondition');
  await H.acceptTrip(s, { tripId }, deps(o));
  await hataKodu(H.sendMessage(y, { tripId, metin: '   ' }, deps(o)), 'invalid-argument');
  await hataKodu(H.sendMessage({ uid: 'baska' }, { tripId, metin: 'Selam' }, deps(o)), 'permission-denied');
  await H.sendMessage(y, { tripId, metin: 'Alış noktasındayım <b>' }, deps(o));
  await H.sendMessage(s, { tripId, metin: 'Geliyorum' }, deps(o));
  const ms = await o.S.query(`trips/${tripId}/mesajlar`, [], { orderBy: 'zaman' });
  assert.equal(ms.length, 2);
  assert.equal(ms[0].kimden, 'yolcu'); assert.equal(ms[0].metin, 'Alış noktasındayım b');
  assert.equal(ms[1].kimden, 'surucu');
  // yolculuğu bitir
  await H.arrived(s, { tripId }, deps(o));
  const kod = (await o.S.get(`trips/${tripId}/gizli/kod`)).kod;
  await H.startTrip(s, { tripId, kod }, deps(o));
  await H.finishTrip(s, { tripId }, deps(o));
  await hataKodu(H.rateRider(s, { tripId, puan: 5 }, deps(o)), 'failed-precondition');
  await H.confirmPayment(s, { tripId }, deps(o));
  await H.rateTrip(y, { tripId, puan: 5, etiketler: ['temiz', 'temiz', 'uydurma', 'dakik'] }, deps(o));
  assert.deepEqual((await o.S.get(`trips/${tripId}`)).etiketler, ['temiz', 'dakik']);
  await hataKodu(H.rateRider(y, { tripId, puan: 4 }, deps(o)), 'not-found');
  await H.rateRider(s, { tripId, puan: 4, etiketler: ['kibar'] }, deps(o));
  await hataKodu(H.rateRider(s, { tripId, puan: 4 }, deps(o)), 'already-exists');
  const u = await o.S.get(`users/${y.uid}`);
  assert.equal(u.puanSayi, 1); assert.equal(u.puanToplam, 4);
  await hataKodu(H.sendMessage(y, { tripId, metin: 'Teşekkürler' }, deps(o)), 'failed-precondition');
});

test('taksi: taksimetre tahmini, pazarlık yok, tutarı sürücü girer, POS ile kart, taksi paketi', async () => {
  const o = ortam();
  // 5,2 km: 45 + 45 × 5,2 = 279 → en az 280 ₺; indi-bindi altına inmez
  const t = taksiTahmin(DEFAULT_CONFIG, 5.2, 14);
  assert.equal(t.alt, 280);
  assert.ok(t.ust > t.alt);
  assert.equal(taksiTahmin(DEFAULT_CONFIG, 0.5, 2).alt, 135);
  const y = await yolcu(o);
  const tx = await onayliSurucu(o, '05051112277', 'taksi');
  const odeme = (await o.S.query('payments', [['uid', '==', tx.uid]]))[0];
  assert.equal(odeme.fiyat, 499); // taksi sürücüsü haftalık paketi taksi fiyatından alır
  const q = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  assert.deepEqual(q.taksi, t);
  // teklif yok sayılır, ödeme kart olabilir
  const { tripId } = await H.createTrip(y, { quoteId: q.quoteId, sinif: 'taksi', teklif: 10, odeme: 'kart' }, deps(o));
  let tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.taksimetre, true);
  assert.equal(tr.teklif, t.alt);
  assert.equal(tr.odeme, 'kart');
  await hataKodu(H.raiseOffer(y, { tripId, miktar: 20 }, deps(o)), 'failed-precondition');
  // taksi dışı sınıfta kart seçilemez
  const q2 = await H.quote(y, { alis: KONUM, varis: VARIS }, deps(o));
  assert.equal(q2.fiyat.eko % 5, 0);
  await H.acceptTrip(tx, { tripId }, deps(o));
  await H.arrived(tx, { tripId }, deps(o));
  const g = await o.S.get(`trips/${tripId}/gizli/kod`);
  await H.startTrip(tx, { tripId, kod: g.kod }, deps(o));
  await hataKodu(H.finishTrip(tx, { tripId }, deps(o)), 'invalid-argument');
  await hataKodu(H.finishTrip(tx, { tripId, tutar: 99999 }, deps(o)), 'invalid-argument');
  await H.finishTrip(tx, { tripId, tutar: 312 }, deps(o));
  tr = await o.S.get(`trips/${tripId}`);
  assert.equal(tr.durum, 'odeme');
  assert.equal(tr.teklif, 312);
  assert.equal(tr.taksimetreTutar, 312);
  await H.confirmPayment(tx, { tripId }, deps(o));
  const dr = await o.S.get(`drivers/${tx.uid}`);
  assert.equal(dr.toplamKazanc, 312);
  // taksi başvurusu taksi çalışma belgesi olmadan olmaz
  const { uid } = await girisYap(o, '05051112288', 'surucu');
  await hataKodu(H.submitApplication({ uid }, {
    ad: 'Ali', soyad: 'Demir', tckn: TCKN, eposta: 'ali@ornek.com', sehir: 'kahramanmaras', onay: true,
    arac: { tip: 'taksi', marka: 'Fiat', model: 'Egea', renk: 'Sarı', yil: 2022, plaka: '46 T 4412' },
    belgeler: { ehliyet: 'a', kimlik: 'b', adliSicil: 'c', ruhsat: 'd', aracFoto: 'e' }
  }, deps(o)), 'invalid-argument');
});

test('davet kodu: sürücü davetle gelir, onayda iki taraf da ücretsiz gün kazanır', async () => {
  const o = ortam();
  const eski = await onayliSurucu(o, '05051230001');
  const yolcu = await girisYap(o, '05321230002', 'yolcu');
  const { kod } = await H.getInviteCode({ uid: eski.uid }, {}, deps(o));
  assert.match(kod, /^[A-Z2-9]{6}$/);
  assert.equal((await H.getInviteCode({ uid: eski.uid }, {}, deps(o))).kod, kod, 'kod sabit kalmalı');
  const yk = (await H.getInviteCode({ uid: yolcu.uid }, {}, deps(o))).kod;
  assert.notEqual(yk, kod);
  const yeni = await girisYap(o, '05051230003', 'surucu');
  const basvuru = kd => H.submitApplication({ uid: yeni.uid }, {
    ad: 'Ali', soyad: 'Demir', tckn: TCKN, eposta: 'ali@ornek.com', sehir: 'kahramanmaras', onay: true, davetKodu: kd,
    arac: { tip: 'taksi', marka: 'Fiat', model: 'Egea', renk: 'Sarı', yil: 2022, plaka: '46 T 1234' },
    belgeler: { ehliyet: 'a', kimlik: 'b', adliSicil: 'c', ruhsat: 'd', aracFoto: 'e', taksiBelge: 'f' }
  }, deps(o));
  await assert.rejects(basvuru('ZZZZZZ'), /Davet kodu bulunamadı/);
  await basvuru(kod.toLowerCase());
  const eskiOnce = (await o.S.get(`drivers/${eski.uid}`)).paketBitis;
  await H.reviewDriver({ uid: 'admin', admin: true }, { uid: yeni.uid, karar: 'onayli' }, deps(o));
  const y = await o.S.get(`drivers/${yeni.uid}`);
  assert.equal(y.davetEden, eski.uid);
  assert.ok(y.paketBitis - o.S.now() >= 3 * 864e5 - 1000, 'yeni sürücüye 3 gün');
  assert.equal((await o.S.get(`drivers/${eski.uid}`)).paketBitis - eskiOnce, 864e5, 'davet edene 1 gün');
  assert.match(o.smsler.find(s => s.tel === normTel('05051230003') && /onaylandı/.test(s.msg)).msg, /3 gün ücretsiz/);
  // ikinci onay tekrar ödül vermez
  await H.reviewDriver({ uid: 'admin', admin: true }, { uid: yeni.uid, karar: 'eksik', not: 'x' }, deps(o));
  const once = (await o.S.get(`drivers/${yeni.uid}`)).paketBitis;
  await H.reviewDriver({ uid: 'admin', admin: true }, { uid: yeni.uid, karar: 'onayli' }, deps(o));
  assert.equal((await o.S.get(`drivers/${yeni.uid}`)).paketBitis, once);
});
