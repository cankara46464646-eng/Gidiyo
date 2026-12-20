// Gidiyo Sürücü uygulaması
import '../shared/theme.css';
import './app.css';
import { $, $$, esc, TL, f1, ic, ini, isle, toast, pencere, onayla, temaBaslat, tarihSaat, saat, odemeAdi, kalanSure, gunBasi, telGoster, hataMesaji, ARAC_IKON, BOY_IKON } from '../shared/ui.js';
import { apiYukle } from '../shared/api.js';
import { YASAL_URL, WEB_URL } from '../shared/env.js';
import { SEMBOL } from '../shared/logo.js';
import { acilisBaslat } from '../shared/acilis.js';
import { girisEkrani } from '../shared/giris.js';
import { haritaOlustur, yolAl } from '../shared/harita.js';
import { denemeRotasi } from '../shared/deneme-rota.js';
import { sohbetKur } from '../shared/sohbet.js';
import { YAN, TIP_YAN } from '../shared/arac-gorselleri.js';
import { konumAl, konumIzle, konumAyarlariniAc, bildirimBaslat, ara, navigasyon, disAc, tarayiciKapat, ekranAcik, derinBaglanti, onePlanaGelince } from '../shared/cihaz.js';
import { DEFAULT_CONFIG, BOYLAR, ETIKET_YOLCU, belgeListesi, paketFiyati, alabilir, kmArasi, puanOrt, aracSiniflari, geohashForLocation, tcknGecerli, plakaGecerli } from '../functions/src/core.js';

temaBaslat();
const acilis = acilisBaslat('surucu');
const kok = $('#app');
const api = await apiYukle('surucu');

const D = { kul: null, dr: null, cfg: DEFAULT_CONFIG, loc: null, talepler: [], gecildi: new Set(), aktif: null, gizli: null, kod: '', kodHata: false, kazanc: [], odemeler: [], basvuru: null, puanla: null, ypuan: 0, yetiket: [] };
let harita, iptaller = [], izleKonum = null, aktifIzle = null, gizliIzle = null, taleplerIzle = null, sonYazilan = null, sonYazma = 0;
const sohbet = sohbetKur(api, { ben: 'surucu', karsiAdi: () => D.aktif?.yolcuAd || 'Yolcun', karsiAlt: () => (D.aktif ? `${TL(D.aktif.teklif)} · ${odemeAdi(D.aktif.odeme)}` : '') });

const BELGELER = [['ehliyet', 'Ehliyet', 'license'], ['kimlik', 'Kimlik', 'id'], ['adliSicil', 'Adli sicil kaydı', 'file-certificate'], ['ruhsat', 'Araç ruhsatı', 'file-text'], ['aracFoto', 'Araç fotoğrafı', 'camera'], ['taksiBelge', 'Taksi çalışma ruhsatı / şoför kartı', 'id-badge-2']];
const belgelerFor = tip => BELGELER.filter(([k]) => belgeListesi(tip).includes(k));
const ARAC_TIP = [['otomobil', 'Otomobil', 'car'], ['motosiklet', 'Motosiklet', 'motorbike'], ['taksi', 'Taksi', 'car']];
const PUAN_YAZI = ['', 'Çok kötü', 'Kötü', 'İdare eder', 'İyi', 'Mükemmel!'];
const paketVar = () => (D.dr?.paketBitis || 0) > Date.now();
const haftaBasi = () => gunBasi() - 6 * 864e5;
const bugunku = () => D.kazanc.filter(x => x.bitis >= gunBasi());

api.watchConfig(c => { D.cfg = c; ciz(); });
api.onAuth(k => {
  acilis.hazir();
  iptaller.forEach(f => f()); iptaller = [];
  taleplerIzle?.(); taleplerIzle = null; aktifIzle?.(); aktifIzle = null;
  sohbet.bitir();
  D.kul = k; D.dr = null;
  if (!k) { girisEkrani(kok, api, { baslik: 'Sürücü girişi', alt: 'Kendi aracınla, kendi saatinde kazan' }); return; }
  kok.innerHTML = '<div class="full"><div class="iskelet"></div><div class="iskelet"></div></div>';
  iptaller.push(api.watchDoc(`drivers/${k.uid}`, d => { const once = D.dr; D.dr = d; surucuDegisti(once); }));
  bildirimBaslat(t => api.updateDoc(`drivers/${k.uid}`, { fcm: t }));
});
derinBaglanti(url => { if (url.includes('paket')) { tarayiciKapat(); paketAc(); } });
onePlanaGelince(() => { if (D.dr?.online) konumGonder(true); });

let kabukKuruluyor = false;
function surucuDegisti(once) {
  const d = D.dr;
  if (!d) { api.signOut(); return; }
  if (d.durum !== 'onayli') {
    haritaKapat();
    if (once?.durum !== d.durum || !$('.full')) basvuruEkrani();
    return;
  }
  if (!harita && !kabukKuruluyor) { kabukKuruluyor = true; kabukKur().finally(() => { kabukKuruluyor = false; }); }
  if (once?.aktifYolculuk !== d.aktifYolculuk) aktifTakip(d.aktifYolculuk);
  if (d.online && !izleKonum) konumBaslat();
  if (!d.online && izleKonum) { izleKonum(); izleKonum = null; ekranAcik(false); }
  talepTakip();
  ciz();
  sayfaYenile();
}
function haritaKapat() { harita = null; izleKonum?.(); izleKonum = null; }

/* ---------- kabuk ---------- */
async function kabukKur() {
  kok.innerHTML = `<div class="map" id="map"></div><div class="top" id="top"></div>
    <button class="fab" id="bul" aria-label="Konumuma git">${ic('current-location')}</button>
    <div class="sheet" id="sheet"></div>
    <nav class="sekmeler s4" id="sekmeler" aria-label="Ana menü">
      ${[['ana', 'steering-wheel', 'Sürüş'], ['kazanc', 'chart-bar', 'Kazanç'], ['paket', 'ticket', 'Paket'], ['hesap', 'user-circle', 'Hesap']].map(([k, i, ad]) => `<button data-sekme="${k}"${k === 'ana' ? ' class="on" aria-current="page"' : ''}>${ic(i)}<span>${ad}</span></button>`).join('')}
    </nav>${api.deneme ? `<button class="deneme" data-dn-sec type="button">Deneme modu${ic('arrows-exchange')}</button>` : ''}`;
  $$('[data-sekme]').forEach(b => b.onclick = () => sekmeSec(b.dataset.sekme));
  const s = D.cfg.sehirler.find(x => x.id === D.dr.sehir) || D.cfg.sehirler[0];
  harita = await haritaOlustur($('#map'), { merkez: { lat: s.lat, lng: s.lng }, zoom: 14 });
  $('#bul').onclick = () => odakla();
  iptaller.push(api.watchDoc(`driverLocs/${D.kul.uid}`, l => { D.loc = l; benimAracim(); }));
  iptaller.push(api.watchQuery('trips', [['surucuId', '==', D.kul.uid], ['durum', '==', 'tamamlandi'], ['bitis', '>=', haftaBasi()]], { orderBy: 'bitis', desc: true }, l => { D.kazanc = l; ust(); sayfaYenile('kazanc'); }));
  iptaller.push(api.watchQuery('payments', [['uid', '==', D.kul.uid]], { orderBy: 'olusturma', desc: true, limit: 20 }, l => { const once = D.odemeler[0]; D.odemeler = l; if (l[0]?.durum === 'basarili' && once?.durum === 'bekliyor' && once.id === l[0].id) toast('Paketin tanımlandı'); sayfaYenile('paket'); }));
  ciz();
  setTimeout(odakla, 300);
}
function odakla() {
  if (!harita) return;
  const alt = ($('#sheet')?.offsetHeight || 300) + 20;
  if (D.aktif) { const hedef = ['yolda', 'geldi'].includes(D.aktif.durum) ? D.aktif.alis : D.aktif.varis; harita.sigdir([D.loc, hedef], { alt, ust: 100 }); }
  else if (D.loc) harita.sigdir([D.loc], { alt, ust: 100 });
}
function benimAracim() {
  if (!harita || !D.loc) return;
  const s = aracSiniflari(D.dr)[0] || 'eko';
  harita.isaret('ben', { lat: D.loc.lat, lng: D.loc.lng }, { tur: 'arac', sinif: s, renk: 'var(--acc)', yon: D.loc.yon });
  guncelleEta();
}

/* ---------- konum ---------- */
async function konumBaslat() {
  ekranAcik(true);
  if (api.deneme) { izleKonum = () => {}; return; }
  izleKonum = await konumIzle(p => { D.gps = p; konumGonder(); }, {
    arkaPlan: true,
    izinYok: () => pencere(`<div class="h2">Konum izni gerekli</div><p class="t2">Talepleri görebilmen ve yolcunun seni haritada izleyebilmesi için konum iznini "Her Zaman" ya da "Uygulamayı Kullanırken" olarak aç.</p><div class="two mt"><button class="btn2" data-k>Sonra</button><button class="btn" data-a>Ayarları aç</button></div>`, (k, kapat) => {
      k.querySelector('[data-k]').onclick = kapat;
      k.querySelector('[data-a]').onclick = () => { kapat(); konumAyarlariniAc(); };
    })
  });
}
async function konumGonder(zorla) {
  const p = D.gps;
  if (!p || !D.dr?.online || !D.loc?.online) return;
  const now = Date.now();
  const uzak = !sonYazilan || kmArasi(sonYazilan, p) > 0.03;
  if (!zorla && !(uzak && now - sonYazma > 4000) && now - sonYazma < 30000) return;
  sonYazma = now; sonYazilan = p;
  try { await api.updateDoc(`driverLocs/${D.kul.uid}`, { lat: p.lat, lng: p.lng, geohash: geohashForLocation([p.lat, p.lng]), yon: Math.round(p.yon || 0), guncelleme: now }); }
  catch (e) { console.warn('Konum yazılamadı', e); }
}
async function cevrimici(ac, b) {
  await isle(b, async () => {
    if (ac) {
      if (!paketVar()) { paketAc(); throw new Error('Müsait olmak için aktif bir paketin olmalı.'); }
      let p;
      try { p = await konumAl(); }
      catch {
        if (!api.deneme) throw new Error('Müsait olmak için konum izni gerekiyor. Ayarlardan Gidiyo Sürücü’ye konum izni ver.');
        const s = D.cfg.sehirler.find(x => x.id === D.dr.sehir) || D.cfg.sehirler[0];
        p = { lat: s.lat + (Math.random() - 0.5) * 0.02, lng: s.lng + (Math.random() - 0.5) * 0.02, yon: 0 };
      }
      D.gps = p;
      await api.call('setOnline', { online: true, konum: { lat: p.lat, lng: p.lng }, yon: p.yon });
      toast('Müsaitsin. Talepler geliyor.');
    } else {
      await api.call('setOnline', { online: false });
      toast('Meşgul oldun, talep gelmeyecek');
    }
  });
}

/* ---------- talepler ---------- */
function talepTakip() {
  const ac = D.dr?.durum === 'onayli' && D.dr.online && paketVar() && !D.dr.aktifYolculuk;
  if (ac && !taleplerIzle) taleplerIzle = api.watchQuery('trips', [['durum', '==', 'araniyor'], ['sehir', '==', D.dr.sehir || 'kahramanmaras']], { orderBy: 'olusturma', desc: true, limit: 30 }, l => { const once = D.talepler.length; D.talepler = l; if (l.length > once) titret(); ciz(); });
  if (!ac && taleplerIzle) { taleplerIzle(); taleplerIzle = null; D.talepler = []; }
}
function titret() { try { navigator.vibrate?.(200); } catch { /* yok */ } }
function uygunTalepler() {
  const r = D.cfg.aramaYaricapKm;
  return D.talepler.filter(t => !D.gecildi.has(t.id) && alabilir(D.dr, t) && (!D.loc || kmArasi(D.loc, t.alis) <= r))
    .map(t => ({ ...t, uzak: D.loc ? kmArasi(D.loc, t.alis) : null }))
    .sort((a, b) => (a.uzak ?? 0) - (b.uzak ?? 0));
}
const dkUzak = km => Math.max(1, Math.ceil(km * 1.3 * 2.3));
// boştayken talep alış noktaları haritada fiyatlarıyla görünür
function talepIsaretleri(L) {
  if (!harita) return;
  const ids = new Set((L || []).slice(0, 12).map(t => 'tl' + t.id));
  for (const t of (L || []).slice(0, 12)) harita.isaret('tl' + t.id, t.alis, { tur: 'etiket', metin: t.taksimetre ? `~${TL(t.tahmin?.alt || t.teklif)}` : TL(t.teklif) });
  for (const id of harita.isaretler()) if (id.startsWith('tl') && !ids.has(id)) harita.isaretSil(id);
}

/* ---------- aktif yolculuk ---------- */
function aktifTakip(id) {
  aktifIzle?.(); gizliIzle?.(); aktifIzle = gizliIzle = null;
  D.aktif = null; D.gizli = null; D.kod = ''; D.kodHata = false; D.teslimModu = false;
  if (!id) { sohbet.bitir(); rotaCiz(); ciz(); return; }
  aktifIzle = api.watchDoc(`trips/${id}`, t => {
    const once = D.aktif;
    D.aktif = t && ['yolda', 'geldi', 'yolculukta', 'odeme'].includes(t.durum) && t.surucuId === D.kul.uid ? t : null;
    if (t?.durum === 'iptal' && once) toast('Yolcu yolculuğu iptal etti', true);
    if (once?.durum !== D.aktif?.durum) { D.kod = ''; D.kodHata = false; }
    if (D.aktif) sohbet.baslat(D.aktif.id, () => ciz()); else sohbet.bitir();
    if (once?.durum !== D.aktif?.durum) denemeSur();
    rotaCiz(); ciz();
    if (!once || once.durum !== D.aktif?.durum) setTimeout(odakla, 200);
  });
  if (api.deneme) gizliIzle = api.watchDoc(`trips/${id}/gizli/kod`, g => { D.gizli = g; ciz(); });
}
function rotaCiz() {
  if (!harita) return;
  const t = D.aktif;
  if (!t) { harita.rotaSil('r'); harita.rotaSil('y'); harita.isaretSil('alis'); harita.isaretSil('varis'); return; }
  talepIsaretleri([]);
  const yol = yolAl(t);
  harita.rota('r', yol.length ? yol : [t.alis, t.varis]);
  if (t.durum === 'yolda' && D.loc) harita.rota('y', [D.loc, t.alis], { kesik: true }); else harita.rotaSil('y');
  harita.isaret('alis', t.alis, { tur: 'alis' });
  harita.isaret('varis', t.varis, { tur: 'varis' });
}
// Deneme modunda gerçek GPS olmadığı için sürücünün aracı rota boyunca kendiliğinden ilerler
let denemeZaman = null;
async function denemeSur() {
  if (!api.deneme) return;
  clearInterval(denemeZaman); denemeZaman = null;
  const t = D.aktif;
  if (!t || !D.loc || !['yolda', 'yolculukta'].includes(t.durum)) return;
  const hedef = t.durum === 'yolda' ? t.alis : t.varis;
  const yol = t.durum === 'yolculukta' && yolAl(t).length > 1 ? yolAl(t) : (await denemeRotasi(D.loc, hedef)).path;
  if (yol.length < 2 || D.aktif?.id !== t.id || D.aktif.durum !== t.durum) return;
  clearInterval(denemeZaman);
  const t0 = Date.now(), sure = t.durum === 'yolda' ? 14000 : 22000;
  denemeZaman = setInterval(() => {
    if (D.aktif?.id !== t.id || D.aktif.durum !== t.durum) { clearInterval(denemeZaman); return; }
    const k = Math.min(1, (Date.now() - t0) / sure), n = yol.length - 1, f = k * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    const a = yol[i], b = yol[i + 1];
    const p = { lat: a.lat + (b.lat - a.lat) * u, lng: a.lng + (b.lng - a.lng) * u };
    const yon = (Math.atan2((b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;
    api.updateDoc(`driverLocs/${D.kul.uid}`, { lat: p.lat, lng: p.lng, geohash: geohashForLocation([p.lat, p.lng]), yon: Math.round((yon + 360) % 360), guncelleme: Date.now() }).catch(() => {});
    if (k >= 1) clearInterval(denemeZaman);
  }, 1000);
}
function etaHesapla() {
  const t = D.aktif;
  if (!t || !D.loc) return '–';
  const hedef = ['yolda', 'geldi'].includes(t.durum) ? t.alis : t.varis;
  return dkUzak(kmArasi(D.loc, hedef));
}
function guncelleEta() {
  const e = $('#eta'); if (e) e.textContent = etaHesapla();
  const k = $('#etakm'); if (k && D.aktif && D.loc) k.textContent = f1(kmArasi(D.loc, ['yolda', 'geldi'].includes(D.aktif.durum) ? D.aktif.alis : D.aktif.varis));
}

/* ---------- üst çubuk ---------- */
function ust() {
  const t = $('#top');
  if (!t) return;
  const bugun = bugunku().reduce((s, x) => s + (x.teklif || 0), 0);
  t.innerHTML = `<span></span><button class="kazanc-p" id="kz">${ic('wallet')}<span><small>Bugün</small><b>${TL(bugun)}</b></span></button>`;
  $('#kz').onclick = kazancAc;
}

/* ---------- görünümler ---------- */
function musaitDugme() {
  const on = !!D.dr?.online;
  return `<div class="musait-k"><button class="musait${on ? ' on' : ''}" id="onl" role="switch" aria-checked="${on}" aria-label="Müsaitlik durumu"><span class="ms-y">Meşgul</span><span class="ms-y">Müsait</span><span class="ms-d">${ic(on ? 'player-play-filled' : 'player-pause-filled')}${on ? 'Müsait' : 'Meşgul'}</span></button></div>`;
}
function taleplerGorunum() {
  let govde;
  if (!paketVar()) {
    govde = `<div class="paket-uyari"><span class="ic tx">${ic('ticket')}</span><span class="grow"><span class="t1">Aktif paketin yok</span><br><span class="t3">Günlük ya da haftalık paket al, komisyonsuz kazan</span></span><button class="btn sm" id="paketgit">Paket al</button></div>`;
  } else if (!D.dr.online) {
    govde = `<div class="bekle"><div class="h2 m0">Meşgulsün</div><p class="t2">Talep almak için aşağıdan <b>Müsait</b>’e geç.</p></div>`;
  } else {
    const L = uygunTalepler();
    talepIsaretleri(L);
    govde = L.length ? `<div class="tl-bas"><div class="h2 m0">Talepler</div><span class="pill yes">${L.length} yeni</span></div>` + L.map(talepKarti).join('')
      : `<div class="bekle"><div class="radar sm"><span></span><span></span><b>${ic(ARAC_IKON[aracSiniflari(D.dr)[0]] || 'car')}</b></div><div class="t1">Talepler bekleniyor</div><p class="t3">${D.cfg.aramaYaricapKm} km içindeki yolcuların teklifleri burada görünür</p></div>`;
  }
  if (!D.dr.online || !paketVar()) talepIsaretleri([]);
  const pk = paketVar() ? `<div class="paket-ince">${ic('ticket')}<span>${esc(D.dr.paketTip || '')} paket · ${kalanSure(D.dr.paketBitis - Date.now())} kaldı</span></div>` : '';
  return govde + `<div class="sabit-alt">${pk}${musaitDugme()}</div>`;
}
function talepKarti(t) {
  const k = t.tip === 'kurye';
  return `<div class="talep">
    <div class="tl-ust"><div class="av sm">${esc(ini(t.yolcuAd))}</div><div class="grow"><div class="t1">${esc(t.yolcuAd)} <span class="star">${ic('star-filled')}${t.yolcuPuan != null ? f1(t.yolcuPuan) : ''}</span></div><div class="t3">${k ? `${BOYLAR[t.paketBoy]?.ad} paket` : esc(D.cfg.sinif[t.sinif]?.ad || '')} · ${odemeAdi(t.odeme)}</div></div><div class="tl-fiyat">${t.taksimetre ? `<small>~</small>${t.tahmin?.alt}–${TL(t.tahmin?.ust)}` : TL(t.teklif)}</div></div>
    ${t.uzak != null ? `<div class="tl-uzak">${ic('navigation')}<b>${dkUzak(t.uzak)} dk</b><span>(${f1(t.uzak)} km) uzaklıkta</span></div>` : ''}
    <div class="rb ozet"><div class="rb-s"><span class="dot a"></span><span class="grow"><span class="t1 tek">${esc(t.alis.adres)}</span></span></div><span class="rb-c" aria-hidden="true"></span><div class="rb-s"><span class="dot b"></span><span class="grow"><span class="t1 tek">${esc(t.varis.adres)}</span></span><span class="t3">${f1(t.mesafeKm)} km</span></div></div>
    <div class="tl-alt"><button class="btn2 sm" data-gec="${t.id}">Geç</button><button class="btn sm" data-kabul="${t.id}">${t.taksimetre ? 'Kabul et · taksimetre' : `Kabul et · ${TL(t.teklif)}`}</button></div>
  </div>`;
}

function aktifGorunum() {
  const t = D.aktif, k = t.tip === 'kurye';
  const kisi = `<div class="kisi"><div class="av">${esc(ini(t.yolcuAd))}</div><div class="grow"><div class="t1">${esc(t.yolcuAd)} <span class="star">${ic('star-filled')}${t.yolcuPuan != null ? f1(t.yolcuPuan) : ''}</span></div><div class="t3">${k ? `${BOYLAR[t.paketBoy]?.ad} paket · ` : ''}${t.taksimetre ? 'Taksimetre' : TL(t.teklif)} · ${odemeAdi(t.odeme)}</div></div>
    <button class="yuv-k" id="mesaj" aria-label="Mesaj yaz">${ic('message-circle')}${sohbet.okunmamis() ? `<span class="rozet">${sohbet.okunmamis()}</span>` : ''}</button><button class="yuv-k koyu" id="ara" aria-label="${k ? 'Göndereni' : 'Yolcuyu'} ara">${ic('phone')}</button></div>`;
  const adres = `<div class="rb ozet"><div class="rb-s"><span class="dot a"></span><span class="grow"><span class="t3">${k ? 'Paketi al' : 'Alış'}</span><span class="t1 tek">${esc(t.alis.adres)}</span></span></div><span class="rb-c" aria-hidden="true"></span><div class="rb-s"><span class="dot b"></span><span class="grow"><span class="t3">${k ? `Teslim · ${esc(t.alici?.ad || '')}` : 'Varış'}</span><span class="t1 tek">${esc(t.varis.adres)}</span></span><span class="t3">${f1(t.mesafeKm)} km</span></div></div>`;
  const nav = hedef => `<button class="btn2" id="nav" data-hedef="${hedef}">${ic('navigation')}Yol tarifi</button>`;
  const yolHedef = ['yolda', 'geldi'].includes(t.durum) ? t.alis : t.varis;
  const uzak = D.loc ? kmArasi(D.loc, yolHedef) : null;
  const bas = (b, a) => `<div class="durum-b" id="durum"><div class="db-b">${b}</div><div class="t2">${a}</div></div>`;
  const uzakMetin = `<span id="eta">${etaHesapla()}</span> dk (<span id="etakm">${uzak != null ? f1(uzak) : '–'}</span> km) uzaklıkta`;
  if (t.durum === 'yolda') return `${bas(k ? 'Göndericiye gidiyorsun' : 'Yolcuya gidiyorsun', uzakMetin)}${kisi}${adres}
    <div class="iki-b">${nav('alis')}<button class="btn" id="vardim">Vardım</button></div>
    <button class="btn3 tehlike-y mt2" id="siptal">${ic('x')}Yolculuğu bırak</button>`;
  if (t.durum === 'geldi' && !k) return `${bas('Yolcunun kodunu gir', `Yolcu araca binince 4 haneli kodu söyleyecek${api.deneme && D.gizli ? ` · <b class="deneme-kod">Deneme kodu: ${esc(D.gizli.kod)}</b>` : ''}`)}${tusTakimi()}
    <div class="iki-b mt">${`<button class="btn2" id="mesaj2">${ic('message-circle')}Mesaj</button>`}<button class="btn2" id="ara2">${ic('phone')}Ara</button></div>
    <button class="btn3 tehlike-y mt2" id="siptal">${ic('x')}Yolcu gelmedi, bırak</button>`;
  if (t.durum === 'geldi' && k) return `${bas('Paketi teslim al', 'Göndericinin adresindesin')}${kisi}
    ${t.odeme === 'nakit' ? `<div class="paybox"><div class="t2">Göndericiden nakit al</div><div class="big">${TL(t.teklif)}</div></div>` : `<p class="hint">${ic('building-bank')}<span>Gönderici ${TL(t.teklif)} tutarını IBAN’ına gönderecek.</span></p>`}
    <button class="btn mt" id="paketaldim">Paketi aldım</button>
    <button class="btn3 tehlike-y mt2" id="siptal">${ic('x')}Göndereni bulamadım, bırak</button>`;
  if (t.durum === 'yolculukta' && !k) return `${bas('Varışa gidiyorsun', uzakMetin)}${kisi}${adres}
    <div class="iki-b">${nav('varis')}<button class="btn" id="bitir">Bitir</button></div>`;
  if (t.durum === 'yolculukta' && k) {
    if (D.teslimModu) return `${bas('Teslim kodunu gir', `${esc(t.alici?.ad || 'Alıcı')} SMS ile gelen kodu söyleyecek${api.deneme && D.gizli ? ` · <b class="deneme-kod">Deneme kodu: ${esc(D.gizli.teslimKodu)}</b>` : ''}`)}${tusTakimi()}<button class="btn3 mt" id="teslimgeri">${ic('chevron-left')}Geri</button>`;
    return `${bas('Teslim adresine gidiyorsun', uzakMetin)}${kisi}${adres}
      <div class="iki-b">${nav('varis')}<button class="btn" id="teslim">Teslim et</button></div>`;
  }
  if (t.durum === 'odeme') return `${bas('Ödemeyi al', t.taksimetre ? 'Taksimetre tutarını yolcu da görüyor' : 'Yolculuk tamamlandı')}<div class="paybox"><div class="t2">${t.odeme === 'nakit' ? 'Yolcudan nakit al' : t.odeme === 'kart' ? 'POS cihazından kartla çek' : 'Yolcu IBAN’ına gönderecek'}</div><div class="big">${TL(t.teklif)}</div><div class="t3">Komisyon yok · tutarın tamamı senin</div></div>
    <button class="btn mt" id="odemealdim">Ödemeyi aldım</button>`;
  return '';
}
function tusTakimi() {
  return `<div class="code in${D.kodHata ? ' bad' : ''}">${[0, 1, 2, 3].map(i => `<span>${esc(D.kod[i] || '')}</span>`).join('')}</div>${D.kodHata ? `<p class="err center">${esc(D.kodHata)}</p>` : ''}
    <div class="kp">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'sil'].map(x => x ? `<button data-tus="${x}" aria-label="${x === 'sil' ? 'Sil' : x}">${x === 'sil' ? ic('backspace') : x}</button>` : '<span></span>').join('')}</div>`;
}
function yolcuPuanGorunum() {
  const t = D.puanla;
  return `<div class="puan-ust" id="durum"><div class="ok">${ic('circle-check')}</div><div class="h center">+${TL(t.teklif)} kazandın</div><div class="t2 center">${esc(t.yolcuAd)} ile yolculuk tamamlandı · komisyon 0 ₺</div></div>
    <div class="lbl center">Yolcunu puanla</div>
    <div class="stars buyuk">${[1, 2, 3, 4, 5].map(i => `<button data-ypuan="${i}" class="${i <= D.ypuan ? 'on' : ''}" aria-label="${i} yıldız">${ic(i <= D.ypuan ? 'star-filled' : 'star')}</button>`).join('')}</div>
    <div class="puan-yazi">${D.ypuan ? PUAN_YAZI[D.ypuan] : ''}</div>
    ${D.ypuan >= 4 ? `<div class="chips cc">${Object.entries(ETIKET_YOLCU).map(([e, ad]) => `<button class="chip${D.yetiket.includes(e) ? ' on' : ''}" data-yetiket="${e}" aria-pressed="${D.yetiket.includes(e)}">${esc(ad)}</button>`).join('')}</div>` : ''}
    <div class="sabit-alt"><button class="btn" id="ypgonder">${D.ypuan ? 'Gönder' : 'Geç'}</button></div>`;
}

function ciz() {
  if (!D.dr || D.dr.durum !== 'onayli' || !$('#sheet')) return;
  ust();
  const sh = $('#sheet');
  const anahtar = D.aktif ? 'a' + D.aktif.durum + (D.teslimModu ? 't' : '') : D.puanla ? 'p' : 'talep';
  const kaydir = sh.dataset.k === anahtar ? sh.scrollTop : 0;
  sh.dataset.k = anahtar;
  sh.innerHTML = D.aktif ? aktifGorunum() : D.puanla ? yolcuPuanGorunum() : taleplerGorunum();
  const sekmeVar = !D.aktif && !D.puanla;
  kok.classList.toggle('sekmeli', sekmeVar);
  $('#sekmeler').hidden = !sekmeVar;
  if (!sekmeVar && D.sekme && D.sekme !== 'ana') sekmeSec('ana');
  sh.className = 'sheet' + (D.aktif?.durum === 'geldi' || D.teslimModu ? ' uzun' : '');
  sh.scrollTop = kaydir;
  $('#bul').style.bottom = `${sh.offsetHeight + 12}px`;
  olaylar(sh);
}

function olaylar(sh) {
  $('#onl', sh)?.addEventListener('click', e => cevrimici(!D.dr.online, e.currentTarget));
  $('#paketgit', sh)?.addEventListener('click', paketAc);
  $$('[data-gec]', sh).forEach(b => b.onclick = () => { D.gecildi.add(b.dataset.gec); ciz(); });
  $$('[data-kabul]', sh).forEach(b => b.onclick = () => isle(b, async () => { await api.call('acceptTrip', { tripId: b.dataset.kabul }); toast('Talebi kabul ettin'); }));
  const araF = e => isle(e.currentTarget, async () => { const r = await api.call('contactInfo', { tripId: D.aktif.id }); if (r.tel) ara('0' + r.tel); else if (r.gizli) { toast('Yolcu numarasını gizli tutuyor, mesajla ulaşabilirsin.'); sohbet.ac(); } });
  $('#ara', sh)?.addEventListener('click', araF);
  $('#ara2', sh)?.addEventListener('click', araF);
  $('#mesaj', sh)?.addEventListener('click', () => sohbet.ac());
  $('#mesaj2', sh)?.addEventListener('click', () => sohbet.ac());
  $('#nav', sh)?.addEventListener('click', e => navigasyon(D.aktif[e.currentTarget.dataset.hedef]));
  $('#vardim', sh)?.addEventListener('click', e => isle(e.currentTarget, () => api.call('arrived', { tripId: D.aktif.id })));
  $('#siptal', sh)?.addEventListener('click', async e => {
    const b = e.currentTarget;
    if (!(await onayla('Yolculuğu bırak', 'Talep tekrar diğer sürücülere açılır. Sık bırakmak hesabını etkileyebilir.', { evet: 'Bırak', tehlike: true }))) return;
    isle(b, async () => { await api.call('driverCancel', { tripId: D.aktif.id }); toast('Yolculuğu bıraktın'); });
  });
  $$('[data-tus]', sh).forEach(b => b.onclick = () => tus(b.dataset.tus));
  $('#paketaldim', sh)?.addEventListener('click', e => isle(e.currentTarget, () => api.call('pickupParcel', { tripId: D.aktif.id })));
  $('#bitir', sh)?.addEventListener('click', e => (D.aktif.taksimetre ? taksimetreSor() : isle(e.currentTarget, () => api.call('finishTrip', { tripId: D.aktif.id }))));
  $('#teslim', sh)?.addEventListener('click', () => { D.teslimModu = true; D.kod = ''; ciz(); });
  $('#teslimgeri', sh)?.addEventListener('click', () => { D.teslimModu = false; ciz(); });
  $('#odemealdim', sh)?.addEventListener('click', e => isle(e.currentTarget, async () => {
    const t = { ...D.aktif };
    await api.call('confirmPayment', { tripId: t.id });
    D.puanla = t; D.ypuan = 0; D.yetiket = [];
    ciz();
  }));
  $$('[data-ypuan]', sh).forEach(b => b.onclick = () => { D.ypuan = +b.dataset.ypuan; if (D.ypuan < 4) D.yetiket = []; ciz(); });
  $$('[data-yetiket]', sh).forEach(b => b.onclick = () => { const e = b.dataset.yetiket; D.yetiket = D.yetiket.includes(e) ? D.yetiket.filter(x => x !== e) : [...D.yetiket, e]; ciz(); });
  $('#ypgonder', sh)?.addEventListener('click', e => isle(e.currentTarget, async () => {
    if (D.ypuan) { await api.call('rateRider', { tripId: D.puanla.id, puan: D.ypuan, etiketler: D.yetiket }); toast('Teşekkürler'); }
    D.puanla = null; ciz(); setTimeout(odakla, 100);
  }));
}

// taksi: yolculuk bitince taksimetrede yazan tutar girilir, yolcu da aynı tutarı görür
function taksimetreSor() {
  const t = D.aktif;
  pencere(`<div class="h2">Taksimetre tutarı</div><p class="t2">Taksimetrede yazan tutarı gir. Yolcu bu tutarı uygulamada görecek.</p>
    <div class="tm-giris"><input class="inp" id="tmt" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Taksimetre tutarı"><span>₺</span></div>
    <p class="t3">Tahmin: ${t.tahmin?.alt}–${TL(t.tahmin?.ust)}</p>
    <p class="err" id="tme"></p><button class="btn mt" id="tmk">Yolculuğu bitir</button>`, (k, kapat) => {
    const inp = $('#tmt', k);
    $('#tmk', k).onclick = b => {
      const tutar = Math.round(Number(String(inp.value).replace(',', '.')));
      if (!(tutar > 0)) { $('#tme', k).textContent = 'Taksimetredeki tutarı yaz.'; return; }
      isle(b.currentTarget, async () => { await api.call('finishTrip', { tripId: t.id, tutar }); kapat(); }, { hataYeri: $('#tme', k) });
    };
    setTimeout(() => inp.focus(), 50);
  });
}
async function tus(x) {
  if (x === 'sil') D.kod = D.kod.slice(0, -1);
  else if (D.kod.length < 4) D.kod += x;
  D.kodHata = false;
  ciz();
  if (D.kod.length < 4) return;
  const t = D.aktif, kod = D.kod;
  try {
    if (t.tip === 'kurye') {
      const r = await api.call('deliverParcel', { tripId: t.id, kod });
      D.teslimModu = false;
      toast(`Teslim edildi · +${TL(r.kazanc)}`);
      D.puanla = { ...t }; D.ypuan = 0; D.yetiket = [];
      ciz();
    } else { await api.call('startTrip', { tripId: t.id, kod }); toast('Kod doğru, yolculuk başladı'); }
  } catch (e) { D.kod = ''; D.kodHata = hataMesaji(e); ciz(); }
}

/* ---------- tam sayfalar: menü, kazanç, paket, hesap ---------- */
const sayfalar = {};
// sekme sayfaları (Kazanç, Paket, Hesap) alt çubuğun altında, geri tuşsuz açılır; diğerleri üstte, geri tuşlu
const sekmeAcik = () => !D.aktif && !D.puanla && !!$('#sekmeler');
function sayfa(ad, baslik, ciz_, sekme = false) {
  sayfalar[ad]?.e.remove();
  const e = document.createElement('div');
  e.className = 'full sayfa' + (sekme ? ' sekme-sayfa' : '');
  e.innerHTML = sekme ? `<div class="hd sekme-hd"><div class="h m0">${baslik}</div></div><div class="ic-alan"></div>` : `<div class="hd"><button class="back" aria-label="Geri">${ic('chevron-left')}</button>${baslik ? `<div class="h m0">${baslik}</div>` : ''}</div><div class="ic-alan"></div>`;
  if (sekme) kok.insertBefore(e, $('#sekmeler')); else kok.appendChild(e);
  const alan = e.querySelector('.ic-alan');
  const yenile = () => {
    if (!e.isConnected) return;
    if (alan.contains(document.activeElement) && document.activeElement.matches('input,textarea')) return; // yazarken silinmesin
    alan.innerHTML = ciz_(); sayfaOlaylari(alan, ad);
  };
  sayfalar[ad] = { e, yenile, sekme };
  e.querySelector('.back')?.addEventListener('click', () => { e.remove(); delete sayfalar[ad]; });
  yenile();
  return e;
}
function sekmeSec(k) {
  if (k !== 'ana' && !sekmeAcik()) k = 'ana';
  for (const [ad, x] of Object.entries(sayfalar)) if (x.sekme) { x.e.remove(); delete sayfalar[ad]; }
  D.sekme = k;
  $$('[data-sekme]').forEach(b => { const on = b.dataset.sekme === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (k === 'kazanc') kazancAc(true);
  else if (k === 'paket') paketAc(true);
  else if (k === 'hesap') menuAc(true);
}
function sayfaYenile(ad) {
  if (ad) sayfalar[ad]?.yenile();
  else Object.values(sayfalar).forEach(s => s.yenile());
}
const davetParam = () => { try { return (new URLSearchParams(location.search).get('davet') || '').toUpperCase().slice(0, 8); } catch { return ''; } };
function menuAc(sekme) {
  if (sekme !== true && sekmeAcik()) return sekmeSec('hesap');
  sayfa('menu', sekme === true ? 'Hesap' : '', () => {
    const d = D.dr, a = d.arac || {};
    const puan = puanOrt(d), top = d.yolculukSayisi || 0, birak = d.iptalSayisi || 0;
    const tamamlama = top + birak ? Math.round((top / (top + birak)) * 100) : 100;
    const halka = (oran, ust_, alt) => `<div class="gosterge"><div class="halka" style="--o:${Math.max(0, Math.min(1, oran))}"><b>${ust_}</b></div><span>${alt}</span></div>`;
    return `<div class="profil-k"><div class="av buyuk">${esc(ini(`${d.ad} ${d.soyad}`))}</div><div class="grow"><div class="h2 m0">${esc(`${d.ad} ${d.soyad}`)}</div><div class="t2">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))}</div></div><div class="plate">${esc(a.plaka || '')}</div></div>
      <div class="lbl">Performansın</div>
      <div class="gostergeler">${halka(puan / 5, f1(puan), 'Sürücü puanı')}${halka(tamamlama / 100, `%${tamamlama}`, 'Tamamlama')}<div class="gosterge"><div class="sayi"><b>${top}</b></div><span>Yolculuk</span></div></div>
      <div class="menu-iz">
        <button data-m="hesap">${ic('car')}<span>Hesap ve araç</span></button>
        ${D.cfg.destek?.tel ? `<a href="tel:${esc(D.cfg.destek.tel)}">${ic('headset')}<span>Destek</span></a>` : ''}
      </div>
      ${D.cfg.davet?.acik ? `<button class="dv-bant" data-m="davet"><span class="dv-bant-i">${ic('gift')}</span><span class="grow"><b>Sürücü arkadaşını davet et</b><small>O ${D.cfg.davet.yeniGun} gün, sen ${D.cfg.davet.davetciGun} gün ücretsiz çalış</small></span>${ic('chevron-right')}</button>` : ''}
      <div class="liste-k">
        <a class="row" href="${YASAL_URL}" target="_blank" rel="noopener"><span class="ic">${ic('file-text')}</span><span class="grow t1">Sözleşmeler ve gizlilik</span>${ic('external-link')}</a>
        <button class="row" data-m="cikis"><span class="ic">${ic('logout')}</span><span class="grow t1">Çıkış yap</span></button>
        ${api.deneme ? `<button class="row" data-m="sifirla"><span class="ic">${ic('refresh')}</span><span class="grow t1">Deneme verisini sıfırla</span></button>` : ''}
      </div>`;
  }, sekme === true);
}
function kazancAc(sekme) {
  if (sekme !== true && sekmeAcik()) return sekmeSec('kazanc');
  sayfa('kazanc', 'Kazançlarım', () => {
    const gunler = [];
    for (let i = 6; i >= 0; i--) {
      const bas = gunBasi() - i * 864e5, son = bas + 864e5;
      const l = D.kazanc.filter(x => x.bitis >= bas && x.bitis < son);
      gunler.push({ bas, tutar: l.reduce((s, x) => s + (x.teklif || 0), 0), sayi: l.length });
    }
    const en = Math.max(1, ...gunler.map(g => g.tutar));
    const bugun = gunler[6], hafta = gunler.reduce((s, g) => s + g.tutar, 0), haftaSayi = gunler.reduce((s, g) => s + g.sayi, 0);
    const gunAd = ms => (ms === gunBasi() ? 'Bugün' : new Date(ms).toLocaleDateString('tr-TR', { weekday: 'short' }));
    return `<div class="kz-ust"><div><div class="t2">Bugün</div><div class="big">${TL(bugun.tutar)}</div><div class="t3">${bugun.sayi} yolculuk · komisyon 0 ₺</div></div></div>
      <div class="kz-grafik" role="img" aria-label="Son 7 günün kazancı">${gunler.map(g => `<div class="kz-g${g.bas === gunBasi() ? ' bugun' : ''}"><span class="kz-t">${g.tutar ? TL(g.tutar).replace(' ₺', '') : ''}</span><span class="kz-c" style="height:${Math.max(4, Math.round((g.tutar / en) * 100))}%"></span><span class="kz-a">${gunAd(g.bas)}</span></div>`).join('')}</div>
      <div class="two"><div class="card"><div class="t3">Son 7 gün</div><div class="price">${TL(hafta)}</div><div class="t3">${haftaSayi} yolculuk</div></div><div class="card"><div class="t3">Toplam kazanç</div><div class="price">${TL(D.dr.toplamKazanc || 0)}</div><div class="t3">${D.dr.yolculukSayisi || 0} yolculuk</div></div></div>
      <div class="lbl">Son yolculukların</div>
      ${D.kazanc.length ? D.kazanc.map(x => `<div class="row statik"><span class="ic">${ic(x.tip === 'kurye' ? 'package' : x.odeme === 'nakit' ? 'cash' : 'building-bank')}</span><span class="grow"><span class="t1 tek">${esc(x.varis.adres)}</span><span class="t3">${esc(tarihSaat(x.bitis))} · ${odemeAdi(x.odeme)}${x.puan ? ` · ${x.puan}★` : ''}</span></span><span class="t1">${TL(x.teklif)}</span></div>`).join('') : `<div class="bos">${ic('chart-bar')}Son 7 günde yolculuk yok.</div>`}`;
  }, sekme === true);
}
function paketAc(sekme) {
  if (sekme !== true && sekmeAcik()) return sekmeSec('paket');
  sayfa('paket', 'Paketim', () => {
    const c = D.cfg.paket, ok = paketVar();
    const fy = p => paketFiyati(p, D.dr);
    const g = c.gunluk ? fy(c.gunluk) : 0, h = c.haftalik ? fy(c.haftalik) : 0, avantaj = g * 7 - h;
    const bekleyen = D.odemeler.find(o => o.durum === 'bekliyor' && Date.now() - o.olusturma < 30 * 60000);
    return `${ok ? `<div class="paket-aktif"><div class="t2">Aktif paketin</div><div class="big3">${esc(D.dr.paketTip || '')} paket</div><div class="t2">Kalan süre: ${kalanSure(D.dr.paketBitis - Date.now())} · bitiş ${tarihSaat(D.dr.paketBitis)}</div></div>` : `<div class="card warn"><div class="t1">Aktif paketin yok</div><div class="t2">Paket alınca talepler hemen görünür.</div></div>`}
      ${Object.entries(c).filter(([, p]) => p.acik).map(([k, p]) => `<div class="pk${k === 'haftalik' ? ' best' : ''}"><div><div class="t1">${esc(p.ad)} paket</div><div class="t2">${p.gun} gün sınırsız yolculuk</div>${k === 'haftalik' && avantaj > 0 ? `<div class="mt2"><span class="pill yes">Günlüğe göre ${TL(avantaj)} avantaj</span></div>` : ''}</div><div class="r"><div class="price">${TL(fy(p))}</div><button class="btn sm" data-al="${k}">${ok ? 'Uzat' : 'Satın al'}</button></div></div>`).join('')}
      ${bekleyen ? `<p class="hint">${ic('clock')}<span>Ödemen bekleniyor. Ödeme sayfasını kapattıysan tekrar satın alabilirsin.</span></p>` : ''}
      <p class="note">Paket süresince yolculuklardan komisyon alınmaz, kazancın tamamı senin. Ödeme iyzico güvencesiyle kartla yapılır; makbuz e-postana gelir.</p>
      ${D.odemeler.length ? `<div class="lbl">Ödemelerin</div>${D.odemeler.map(o => `<div class="row statik"><span class="ic${o.durum === 'basarili' ? ' yes' : o.durum === 'basarisiz' ? ' red' : ''}">${ic(o.durum === 'basarili' ? 'check' : o.durum === 'basarisiz' ? 'x' : 'clock')}</span><span class="grow"><span class="t1">${esc(o.paketAd)}${o.yontem === 'davet' ? '' : ' paket'}</span><br><span class="t3">${tarihSaat(o.olusturma)} · ${{ basarili: 'Ödendi', basarisiz: 'Başarısız', bekliyor: 'Bekliyor', inceleme: 'İnceleniyor' }[o.durum] || o.durum}${o.yontem === 'hediye' ? ' · Hediye' : o.yontem === 'davet' ? ' · Davet ödülü' : ''}</span></span><span class="t1">${TL(o.fiyat)}</span></div>`).join('')}` : ''}`;
  }, sekme === true);
}
function hesapAc() {
  sayfa('hesap', 'Hesap ve araç', () => {
    const d = D.dr, a = d.arac || {};
    return `<div class="kisi statik"><div class="av">${esc(ini(`${d.ad} ${d.soyad}`))}</div><div class="grow"><div class="t1">${esc(`${d.ad} ${d.soyad}`)}</div><div class="t3">${esc(telGoster(d.tel))}</div></div></div>
      <div class="kisi statik"><div class="arac-g"><img src="${d.premium && a.tip === 'otomobil' ? YAN.prem : TIP_YAN[a.tip] || YAN.eko}" alt=""></div><div class="grow"><div class="t1">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))}</div><div class="t3">${esc(ARAC_TIP.find(x => x[0] === a.tip)?.[1] || '')}${d.premium ? ' · Premium' : ''}</div></div><div class="plate">${esc(a.plaka || '')}</div></div>
      <div class="lbl">IBAN · yolcuların sana göndermesi için</div>
      <div class="addc"><input class="inp" id="iban" placeholder="TR00 0000 0000 0000 0000 0000 00" value="${esc((d.iban || '').replace(/(.{4})/g, '$1 ').trim())}" autocomplete="off" aria-label="IBAN"><button class="btn sm" id="ibank">Kaydet</button></div>
      <p class="err" id="ie"></p>
      <div class="lbl">Belgelerin</div>
      <div class="liste-k">${belgelerFor(a.tip).map(([, ad]) => `<div class="row statik"><span class="ic yes">${ic('check')}</span><span class="grow t1">${ad}</span><span class="pill yes">Onaylı</span></div>`).join('')}</div>
      <button class="btn3 tehlike-y mt" id="hsil">${ic('trash')}Hesabımı sil</button>`;
  });
}
// Sürücü davet sayfası: davet ettiğin sürücü onaylanınca ikiniz de ücretsiz gün kazanırsınız
function davetAc() {
  const dv = D.cfg.davet || {};
  sayfa('davet', '', () => `<div class="dv-ust"><div class="dv-ik">${ic('gift')}</div><div class="h m0">Sürücü arkadaşını davet et</div>
      <p class="t2">Kodunla başvuran sürücü onaylanınca <b>o ${dv.yeniGun} gün</b>, <b>sen ${dv.davetciGun} gün</b> ücretsiz çalışırsın. Davet sınırı yok.</p></div>
    <div class="dv-kod"><span class="t3">Davet kodun</span><b id="dvkod">${esc(D.davetKodu || '······')}</b><button class="btn3" id="dvkopya">${ic('copy')}Kopyala</button></div>
    <button class="btn mt" id="dvpaylas">${ic('share-3')}Davet et</button>
    <div class="dv-adim">${[['send', 'Kodunu ya da linki gönder'], ['id-badge-2', 'Arkadaşın başvururken kodunu yazsın'], ['gift', `Onaylanınca o ${dv.yeniGun}, sen ${dv.davetciGun} gün kazanırsın`]].map(([i, t]) => `<div><span>${ic(i)}</span>${t}</div>`).join('')}</div>`);
  const k = sayfalar.davet.e;
  const metin = () => `Gidiyo'da komisyonsuz çalış: davet kodum ${D.davetKodu} ile başvurursan ilk ${dv.yeniGun} gün ücretsiz. ${WEB_URL}/?davet=${D.davetKodu}#surucu`;
  const kopya = async (m, ok) => { try { await navigator.clipboard.writeText(m); toast(ok); } catch { toast('Kopyalanamadı, elle seç: ' + m); } };
  (async () => {
    try { D.davetKodu ||= (await api.call('getInviteCode', {})).kod; const x = $('#dvkod', k); if (x) x.textContent = D.davetKodu; }
    catch (er) { toast(hataMesaji(er), true); }
  })();
  k.addEventListener('click', async ev => {
    if (!D.davetKodu) return;
    if (ev.target.closest('#dvkopya')) kopya(D.davetKodu, 'Davet kodun kopyalandı');
    else if (ev.target.closest('#dvpaylas')) {
      try { if (navigator.share) { await navigator.share({ title: 'Gidiyo Sürücü davet', text: metin() }); return; } } catch (er) { if (er.name === 'AbortError') return; }
      kopya(metin(), 'Davet mesajı kopyalandı');
    }
  });
}
function sayfaOlaylari(k, ad) {
  k.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    const m = b.dataset.m;
    if (m === 'kazanc') kazancAc();
    else if (m === 'paket') paketAc();
    else if (m === 'hesap') hesapAc();
    else if (m === 'davet') davetAc();
    else if (m === 'sifirla') api.sifirla();
    else if (m === 'cikis') {
      if (D.aktif) { toast('Devam eden yolculuk bitmeden çıkış yapamazsın', true); return; }
      if (!(await onayla('Çıkış yap', 'Meşgul duruma geçip hesabından çıkacaksın.', { evet: 'Çıkış yap' }))) return;
      try { if (D.dr.online) await api.call('setOnline', { online: false }); } catch { /* yine de çık */ }
      Object.values(sayfalar).forEach(s => s.e.remove());
      api.signOut();
    }
  });
  k.querySelectorAll('[data-al]').forEach(b => b.onclick = () => paketAl(b.dataset.al, b));
  $('#ibank', k)?.addEventListener('click', e => isle(e.currentTarget, async () => { await api.call('updateIban', { iban: $('#iban', k).value }); toast('IBAN kaydedildi'); }, { hataYeri: $('#ie', k) }));
  $('#hsil', k)?.addEventListener('click', async e => {
    const b = e.currentTarget;
    if (!(await onayla('Hesabını sil', 'Sürücü kaydın ve belgelerin silinir; kalan paket süren iade edilmez. Bu işlem geri alınamaz.', { evet: 'Hesabımı sil', tehlike: true }))) return;
    isle(b, async () => { await api.call('deleteAccount', { app: 'surucu' }); Object.values(sayfalar).forEach(s => s.e.remove()); toast('Hesabın silindi'); await api.signOut(); });
  });
}

async function paketAl(tip, b) {
  await isle(b, async () => {
    const r = await api.call('startPackagePayment', { tip });
    if (r.deneme) {
      const p = D.cfg.paket[tip];
      if (await onayla('Deneme ödemesi', `${p.ad} paket · ${TL(paketFiyati(p, D.dr))}. Deneme modunda kart istenmez.`, { evet: 'Ödemeyi tamamla' })) { await api.odemeTamamla(r.odemeId); toast('Paketin tanımlandı'); }
      return;
    }
    await disAc(r.url);
  });
}

/* ---------- başvuru ---------- */
function basvuruEkrani() {
  const d = D.dr;
  if (d.durum === 'inceleme') {
    kok.innerHTML = `<div class="full"><div class="ok bell">${ic('hourglass')}</div><h1 class="h center">Başvurun inceleniyor</h1>
      <p class="t2 center">Belgelerini kontrol ediyoruz. Onaylanınca SMS ile haber vereceğiz; genellikle 1 iş günü sürer.</p>
      <div class="card mt"><div class="t1">${esc(`${d.ad} ${d.soyad}`)}</div><div class="t2">${esc([d.arac?.renk, d.arac?.marka, d.arac?.model].filter(Boolean).join(' '))} · ${esc(d.arac?.plaka || '')}</div></div>
      <button class="btn2 mt" id="duzenle">Başvuruyu düzenle</button><button class="btn3 mt" id="cikis">${ic('logout')}Çıkış yap</button></div>`;
    $('#duzenle').onclick = () => { D.basvuruDuzenle = true; basvuruFormu(); };
    $('#cikis').onclick = () => api.signOut();
    if (!D.basvuruDuzenle) return;
  }
  basvuruFormu();
}
function basvuruFormu() {
  const d = D.dr, a = d.arac || {};
  D.basvuru ||= { belgeler: { ...(d.belgeler || {}) }, tip: a.tip || 'otomobil' };
  const sehirler = D.cfg.sehirler.filter(s => s.acik);
  const not = { eksik: 'Başvurunda eksik var', reddedildi: 'Başvurun onaylanmadı' }[d.durum];
  kok.innerHTML = `<div class="full basvuru">
    <div class="hd"><span class="lg buyuk">${SEMBOL}</span><div class="grow"><div class="giris-marka" style="font-size:20px">Gidiyo Sürücü</div><div class="t2">Başvuru formu</div></div><button class="btn3" id="cikis">${ic('logout')}Çıkış</button></div>
    ${not ? `<p class="hint err2">${ic('alert-triangle')}<span><b>${not}.</b> ${esc(d.incelemeNot || '')}</span></p>` : ''}
    <form id="bf" novalidate>
    <div class="h2 mt">Kişisel bilgiler</div>
    <div class="two"><label class="fld"><span>Ad</span><input class="inp" name="ad" value="${esc(d.ad || '')}" autocomplete="given-name" required></label><label class="fld"><span>Soyad</span><input class="inp" name="soyad" value="${esc(d.soyad || '')}" autocomplete="family-name" required></label></div>
    <label class="fld"><span>T.C. kimlik numarası</span><input class="inp" name="tckn" inputmode="numeric" maxlength="11" value="${esc(d.tckn || '')}" autocomplete="off" required></label>
    <label class="fld"><span>E-posta · ödeme makbuzların buraya gelir</span><input class="inp" name="eposta" type="email" value="${esc(d.eposta || '')}" autocomplete="email" required></label>
    <label class="fld"><span>IBAN (isteğe bağlı) · yolcular IBAN’la ödeyebilsin</span><input class="inp" name="iban" value="${esc(d.iban || '')}" autocomplete="off" placeholder="TR00 0000 …"></label>
    <label class="fld"><span>Çalışacağın şehir</span><select class="sel" name="sehir">${sehirler.map(s => `<option value="${s.id}"${s.id === d.sehir ? ' selected' : ''}>${esc(s.ad)}</option>`).join('')}</select></label>
    <div class="h2 mt">Aracın</div>
    <div class="svc">${ARAC_TIP.map(([k, ad]) => `<button type="button" class="st${D.basvuru.tip === k ? ' on' : ''}" data-tip="${k}"><img class="st-g" src="${TIP_YAN[k]}" alt="">${ad}</button>`).join('')}</div>
    <div class="two"><label class="fld"><span>Marka</span><input class="inp" name="marka" value="${esc(a.marka || '')}" required></label><label class="fld"><span>Model</span><input class="inp" name="model" value="${esc(a.model || '')}" required></label></div>
    <div class="two"><label class="fld"><span>Renk</span><input class="inp" name="renk" value="${esc(a.renk || '')}" required></label><label class="fld"><span>Model yılı</span><input class="inp" name="yil" inputmode="numeric" maxlength="4" value="${esc(a.yil || '')}"></label></div>
    <label class="fld"><span>Plaka</span><input class="inp" name="plaka" value="${esc(a.plaka || '')}" placeholder="46 ABC 123" autocapitalize="characters" required></label>
    <div class="h2 mt">Belgeler</div>
    <p class="t2">Fotoğrafını çek ya da PDF yükle. Belgeler yalnızca yönetim ekibine görünür.</p>
    ${BELGELER.map(([k, ad, i]) => `<label class="belge${D.basvuru.belgeler[k] ? ' tamam' : ''}" data-belge="${k}"${belgeListesi(D.basvuru.tip).includes(k) ? '' : ' hidden'}><span class="ic${D.basvuru.belgeler[k] ? ' yes' : ''}">${ic(D.basvuru.belgeler[k] ? 'check' : i)}</span><span class="grow"><span class="t1">${ad}</span><br><span class="t2" data-durum>${D.basvuru.belgeler[k] ? 'Yüklendi · değiştirmek için dokun' : 'Yüklemek için dokun'}</span></span><input type="file" accept="image/*,application/pdf" hidden></label>`).join('')}
    ${D.cfg.davet?.acik && !d.davetEden ? `<div class="h2 mt">Davet kodu</div><label class="fld"><span>Seni davet eden varsa kodunu yaz · onaylanınca ${D.cfg.davet.yeniGun} gün ücretsiz çalışırsın</span><input class="inp dv-inp" name="davet" value="${esc(davetParam())}" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="Örn. K7MPA3"></label>` : ''}
    <label class="check mt"><input type="checkbox" name="onay"><span><a href="${YASAL_URL}#surucu" target="_blank" rel="noopener">Sürücü Sözleşmesi</a>’ni ve <a href="${YASAL_URL}#kvkk" target="_blank" rel="noopener">Aydınlatma Metni</a>’ni okudum, kabul ediyorum.</span></label>
    <p class="err" id="be"></p>
    <button class="btn mt" id="bg">Başvuruyu gönder</button>
    </form></div>`;
  const f = $('#bf');
  $('#cikis').onclick = () => api.signOut();
  $$('[data-tip]', f).forEach(b => b.onclick = () => {
    D.basvuru.tip = b.dataset.tip;
    $$('[data-tip]', f).forEach(x => x.classList.toggle('on', x === b));
    const gerekli = belgeListesi(D.basvuru.tip);
    $$('[data-belge]', f).forEach(l => { l.hidden = !gerekli.includes(l.dataset.belge); });
    f.querySelector('[name=plaka]').placeholder = D.basvuru.tip === 'taksi' ? '46 T 1234' : '46 ABC 123';
  });
  $$('[data-belge]', f).forEach(l => {
    const inp = l.querySelector('input');
    inp.onchange = async () => {
      const dosya = inp.files[0];
      if (!dosya) return;
      const durum = l.querySelector('[data-durum]');
      if (dosya.size > 15 * 1024 * 1024) { durum.textContent = 'Dosya çok büyük (en fazla 15 MB)'; return; }
      durum.textContent = 'Yükleniyor…';
      try {
        const uzanti = dosya.type === 'application/pdf' ? 'pdf' : 'jpg';
        const yol = await api.upload(`belgeler/${D.kul.uid}/${l.dataset.belge}-${Date.now()}.${uzanti}`, dosya);
        D.basvuru.belgeler[l.dataset.belge] = yol;
        l.classList.add('tamam');
        l.querySelector('.ic').className = 'ic yes';
        l.querySelector('.ic').innerHTML = ic('check');
        durum.textContent = 'Yüklendi · değiştirmek için dokun';
      } catch (e) { durum.textContent = 'Yüklenemedi: ' + hataMesaji(e); }
    };
  });
  f.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const er = $('#be');
    if (!tcknGecerli(v.tckn)) { er.textContent = 'T.C. kimlik numarası geçersiz.'; return; }
    if (!plakaGecerli(v.plaka)) { er.textContent = 'Plakayı doğru yaz (örnek: 46 ABC 123).'; return; }
    if (belgeListesi(D.basvuru.tip).some(k => !D.basvuru.belgeler[k])) { er.textContent = 'Tüm belgeleri yükle.'; return; }
    if (!v.onay) { er.textContent = 'Sözleşmeyi ve aydınlatma metnini onayla.'; return; }
    isle($('#bg'), async () => {
      await api.call('submitApplication', { ad: v.ad, soyad: v.soyad, tckn: v.tckn, eposta: v.eposta, iban: v.iban, sehir: v.sehir, onay: true, davetKodu: v.davet || undefined, arac: { tip: D.basvuru.tip, marka: v.marka, model: v.model, renk: v.renk, yil: v.yil, plaka: v.plaka }, belgeler: D.basvuru.belgeler });
      D.basvuruDuzenle = false; D.basvuru = null;
      toast('Başvurun alındı');
    }, { hataYeri: er });
  };
}

setInterval(() => { if (D.aktif) { guncelleEta(); if (D.aktif.durum === 'yolda') rotaCiz(); } }, 4000);
