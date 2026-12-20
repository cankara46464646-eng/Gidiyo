// Gidiyo — yolcu uygulaması
import '../shared/theme.css';
import './app.css';
import { $, $$, esc, TL, f1, ic, ini, isle, toast, pencere, onayla, temaBaslat, tarihSaat, saat, odemeAdi, ARAC_IKON, BOY_IKON, telGoster, hataMesaji, temaTercihi, temaSec, TEMA_ADI } from '../shared/ui.js';
import { apiYukle } from '../shared/api.js';
import { acilisBaslat } from '../shared/acilis.js';
import { girisEkrani } from '../shared/giris.js';
import { haritaOlustur, yolAl, PIN_SVG } from '../shared/harita.js';
import { yerAra, yerDetay, adresBul } from '../shared/yerler.js';
import { konumAl, bildirimBaslat, ara, onePlanaGelince } from '../shared/cihaz.js';
import { WEB_URL, YASAL_URL, SURUM } from '../shared/env.js';
import { YAN } from '../shared/arac-gorselleri.js';
import { sohbetKur } from '../shared/sohbet.js';
import { DEFAULT_CONFIG, BOYLAR, DURUM_ADI, ETIKET_SURUCU, sinirlar, yakinSinirlari, kmArasi, puanOrt } from '../functions/src/core.js';

temaBaslat();
const acilis = acilisBaslat('yolcu');
const kok = $('#app');
const api = await apiYukle('yolcu');

const D = {
  kul: null, profil: null, cfg: DEFAULT_CONFIG,
  alis: null, alisAdres: '', konum: null, konumIzinYok: false,
  ekran: 'ana', tab: 'yol', sonYerler: [], sekme: 'ana', davetKodu: null,
  hedef: null, quote: null, sinif: 'eko', teklif: 0, odeme: 'nakit', ne: 'simdi', planGun: 0, planSaat: '', haberVer: false,
  kurye: { hedef: null, boy: 'kucuk', ad: '', tel: '' },
  trip: null, gizli: null, iletisim: null, puan: 0, etiketler: [], yorum: '', planlilar: [], yakin: [], surucuKonum: null
};
let harita, iptalListesi = [], tripIzle = null, gizliIzle = null, surucuIzle = null, yakinZaman = null;
const sohbet = sohbetKur(api, { ben: 'yolcu', karsiAdi: () => D.trip?.surucu?.ad || 'Sürücün', karsiAlt: () => D.trip?.surucu?.arac?.plaka || '' });

const PUAN_YAZI = ['', 'Çok kötü', 'Kötü', 'İdare eder', 'İyi', 'Mükemmel!'];
const selam = () => { const h = new Date().getHours(); return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar'; };
const aracResim = k => (YAN[k] ? `<img src="${YAN[k]}" alt="">` : ic(k === 'kurye' ? 'package' : ARAC_IKON[k] || 'car'));
const SURUCU_DURUM = ['yolda', 'geldi', 'yolculukta', 'odeme'];
const taksiMi = k => !!D.cfg.sinif[k]?.taksimetre;
const aralik = a => (a ? `${a.alt}–${TL(a.ust)}` : '');
// sınıf değişince ödeme yöntemi o sınıfta geçerli olsun (taksi: nakit/kart, diğerleri: nakit/IBAN)
function odemeDuzelt() {
  const tx = D.tab !== 'kur' && taksiMi(D.sinif);
  if (tx && D.odeme === 'iban') D.odeme = 'nakit';
  if (!tx && D.odeme === 'kart') D.odeme = 'nakit';
}
const odemeIkon = o => (o === 'nakit' ? 'cash' : o === 'kart' ? 'credit-card' : 'building-bank');

/* ---------- kabuk ---------- */
function kabuk() {
  kok.innerHTML = `
    <div class="map" id="map"></div>
    <div class="pinmerkez" id="pin" hidden>${PIN_SVG}</div>
    <div class="top" id="top"></div>
    <button class="fab" id="bul" aria-label="Konumumu bul">${ic('current-location')}</button>
    <div class="sheet" id="sheet"></div>
    <nav class="sekmeler" id="sekmeler" aria-label="Ana menü">
      ${[['ana', 'home', 'Ana Sayfa'], ['yol', 'route', 'Yolculuklar'], ['hesap', 'user-circle', 'Hesap']].map(([k, i, ad]) => `<button data-sekme="${k}"${k === 'ana' ? ' class="on" aria-current="page"' : ''}>${ic(i)}<span>${ad}</span></button>`).join('')}
    </nav>
    ${api.deneme ? `<button class="deneme" data-dn-sec type="button">Deneme modu${ic('arrows-exchange')}</button>` : ''}`;
  $('#bul').onclick = () => konumuBul(true);
  $$('[data-sekme]').forEach(b => b.onclick = () => sekmeSec(b.dataset.sekme));
}

/* ---------- başlangıç ---------- */
api.watchConfig(c => { D.cfg = c; if (D.kul) ciz(); });
api.onAuth(async k => {
  acilis.hazir();
  iptalListesi.forEach(f => f()); iptalListesi = [];
  sohbet.bitir();
  D.kul = k;
  if (!k) { girisEkrani(kok, api, { baslik: 'Telefon numaranla giriş yap', alt: 'Nereye istersen, uygun fiyata' }); return; }
  kabuk();
  harita = await haritaOlustur($('#map'), { merkez: { lat: D.cfg.sehirler[0].lat, lng: D.cfg.sehirler[0].lng }, zoom: 15 });
  harita.hareketBitince(c => { merkezDegisti(c); if (!D.trip) aracCiz(); });
  harita.hareketBasinca(() => $('#pin')?.classList.add('kalk'));
  iptalListesi.push(api.watchDoc(`users/${k.uid}`, p => { const ilk = !D.profil; D.profil = p; if (ilk && p?.odemeTercih) { D.odeme = p.odemeTercih; odemeDuzelt(); } if (p && !p.ad) adSor(); ciz(); }));
  iptalListesi.push(api.watchQuery('trips', [['yolcuId', '==', k.uid], ['aktif', '==', true]], { limit: 1 }, l => tripGeldi(l[0] || null)));
  iptalListesi.push(api.watchQuery('trips', [['yolcuId', '==', k.uid], ['durum', '==', 'planli']], { orderBy: 'planZaman' }, l => { D.planlilar = l; if (D.ekran === 'ana' && !D.trip) ciz(); }));
  konumuBul(false);
  yakinAraclar();
  sonYerleriAl();
  bildirimBaslat(t => api.updateDoc(`users/${k.uid}`, { fcm: t }));
  ciz();
});
onePlanaGelince(() => { if (D.kul && !D.trip) yakinAraclar(); });

async function konumuBul(elle) {
  try {
    const p = await konumAl();
    D.konumIzinYok = false;
    D.konum = { lat: p.lat, lng: p.lng };
    if (elle && D.ekran !== 'ana') { harita?.merkezle(D.konum); return; }
    alisAyarla(D.konum);
  } catch {
    // deneme modunda konum izni yoksa şehir merkezindeki örnek konum kullanılır
    if (api.deneme) { D.konum = { lat: D.cfg.sehirler[0].lat, lng: D.cfg.sehirler[0].lng }; if (elle && D.ekran !== 'ana') harita?.merkezle(D.konum); else alisAyarla(D.konum); return; }
    D.konumIzinYok = true;
    if (elle) toast('Konum alınamadı. Alış noktasını haritadan seçebilirsin.', true);
    if (!D.alis) alisAyarla({ lat: D.cfg.sehirler[0].lat, lng: D.cfg.sehirler[0].lng });
  }
}
async function alisAyarla(p, adres) {
  D.alis = { lat: p.lat, lng: p.lng };
  D.alisAdres = adres || 'Konum alınıyor…';
  if (!D.trip && D.ekran === 'ana') anaOdak();
  ciz();
  if (!adres) { D.alisAdres = await adresBul(p); ciz(); const qa = $('#qa'); if (qa && document.activeElement !== qa) qa.value = D.alisAdres; }
}
async function sonYerleriAl() {
  try {
    const l = await api.getQuery('trips', [['yolcuId', '==', D.kul.uid]], { orderBy: 'olusturma', desc: true, limit: 20 });
    const g = new Set(), s = [];
    for (const t of l) {
      if (t.durum !== 'tamamlandi' || t.tip === 'kurye' || g.has(t.varis.adres)) continue;
      g.add(t.varis.adres);
      s.push({ ad: t.varis.ad || t.varis.adres.split(',')[0], adres: t.varis.adres, lat: t.varis.lat, lng: t.varis.lng });
      if (s.length === 4) break;
    }
    D.sonYerler = s;
    if (D.ekran === 'ana' && !D.trip) ciz();
  } catch (e) { console.warn('Son yerler', e); }
}

/* ---------- yakındaki araçlar ---------- */
async function yakinAraclar() {
  clearTimeout(yakinZaman);
  if (!D.kul || (D.trip && D.trip.durum !== 'araniyor')) return;
  try {
    const m = D.alis || { lat: D.cfg.sehirler[0].lat, lng: D.cfg.sehirler[0].lng };
    const parca = await Promise.all(yakinSinirlari(m, 4).map(([a, b]) => api.getQuery('driverLocs', [['geohash', '>=', a], ['geohash', '<=', b]], { orderBy: 'geohash', limit: 40 })));
    const ilk = !D.yakinGeldi;
    D.yakin = parca.flat().filter(l => l.online && !l.mesgul && kmArasi(l, m) <= 4);
    D.yakinGeldi = true;
    aracCiz();
    if (ilk && D.ekran === 'ana' && !D.trip) anaOdak();
    alisEtiketi();
    if (D.ekran === 'secim') $$('[data-eta]').forEach(e => { e.textContent = etaMetni(e.dataset.eta); });
  } catch (e) { console.warn('Yakın araçlar', e); }
  yakinZaman = setTimeout(yakinAraclar, 8000);
}
function aracCiz() {
  if (!harita) return;
  const goster = new Set();
  if (D.trip?.surucuId && D.surucuKonum) {
    const s = D.trip.sinif === 'kurye' ? (D.trip.kuryeArac === 'motosiklet' ? 'kurye' : 'eko') : D.trip.sinif;
    harita.isaret('surucu', D.surucuKonum, { tur: 'arac', sinif: s, yon: D.surucuKonum.yon });
    goster.add('surucu');
  } else if (!D.trip || D.trip.durum === 'araniyor') {
    // birbirine çok yakın araçlardan biri gösterilir: haritada üst üste binmesinler (önce zaten görünenler, sonra alışa yakın olanlar)
    const m = D.alis || D.konum, gorunen = new Set(harita.isaretler()), konan = [];
    // ekranda ~56 px'ten yakın araçlardan yalnızca biri (yakınlaştırınca hepsi görünür)
    const lat = m?.lat ?? 37.57, z = harita.zoom?.() ?? 15;
    const enAzKm = Math.max(0.06, (56 * 156543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** z / 1000);
    const sira = [...D.yakin].sort((a, b) => (gorunen.has('a' + b.id) - gorunen.has('a' + a.id)) || (m ? kmArasi(a, m) - kmArasi(b, m) : 0));
    for (const l of sira) {
      if (konan.some(q => kmArasi(q, l) < enAzKm)) continue;
      konan.push(l);
      const s = (l.siniflar || [])[0] || (l.aracTip === 'motosiklet' ? 'moto' : 'eko');
      harita.isaret('a' + l.id, { lat: l.lat, lng: l.lng }, { tur: 'arac', sinif: s, yon: l.yon });
      goster.add('a' + l.id);
    }
  }
  for (const id of harita.isaretler()) if ((id.startsWith('a') && id !== 'alis' && id !== 'ae') || id === 'surucu') if (!goster.has(id)) harita.isaretSil(id);
}
// en yakın uygun aracın alış noktasına kaç dakikada gelebileceği
function enYakinDk(sinif) {
  if (!D.alis) return null;
  let en = Infinity;
  for (const l of D.yakin) if (!sinif || (l.siniflar || []).includes(sinif)) en = Math.min(en, kmArasi(l, D.alis));
  return en === Infinity ? null : Math.max(1, Math.ceil(en * 1.3 * 2.4));
}
const etaMetni = k => { const dk = enYakinDk(k); return dk == null ? 'Şu an yakında yok' : `${dk} dk uzakta · varış ${saat(Date.now() + (dk + (D.quote?.dk || 0)) * 60000)}`; };
function alisEtiketi() {
  if (!harita) return;
  const goster = D.alis && !D.trip && ['ana', 'secim', 'kurye'].includes(D.ekran);
  if (goster) harita.isaret('ae', D.alis, { tur: 'alisetiket', eta: enYakinDk(D.ekran === 'secim' && D.tab !== 'kur' ? D.sinif : null), metin: 'Alış noktası' });
  else harita.isaretSil('ae');
  if (D.konum && !D.trip && (!goster || kmArasi(D.konum, D.alis) > 0.03)) harita.isaret('ben', D.konum, { tur: 'ben' });
  else harita.isaretSil('ben');
}

/* ---------- aktif yolculuk ---------- */
function tripGeldi(t) {
  const once = D.trip;
  D.trip = t;
  if (t && D.sekme !== 'ana') sekmeSec('ana');
  if (!t) {
    gizliIzle?.(); surucuIzle?.(); gizliIzle = surucuIzle = null;
    sohbet.bitir();
    D.gizli = null; D.surucuKonum = null; D.iletisim = null;
    if (once) { D.ekran = 'ana'; D.hedef = null; D.quote = null; harita?.rotaSil('r'); harita?.isaretSil('varis'); harita?.isaretSil('alis'); harita?.isaretSil('radar'); yakinAraclar(); sonYerleriAl(); }
    ciz(); if (once) anaOdak(); return;
  }
  $('#arama')?.remove();
  D.ekran = 'yolculuk';
  if (!gizliIzle || once?.id !== t.id) { gizliIzle?.(); gizliIzle = api.watchDoc(`trips/${t.id}/gizli/kod`, g => { D.gizli = g; ciz(); }); }
  if (t.surucuId && (!surucuIzle || once?.surucuId !== t.surucuId)) {
    surucuIzle?.();
    surucuIzle = api.watchDoc(`driverLocs/${t.surucuId}`, l => { D.surucuKonum = l ? { lat: l.lat, lng: l.lng, yon: l.yon } : null; aracCiz(); guncelleEta(); });
  }
  if (!t.surucuId && surucuIzle) { surucuIzle(); surucuIzle = null; D.surucuKonum = null; }
  if (SURUCU_DURUM.includes(t.durum)) sohbet.baslat(t.id, () => ciz()); else sohbet.bitir();
  if (once?.durum !== t.durum) { D.iletisim = null; D.puan = 0; D.etiketler = []; D.yorum = ''; }
  ciz();
  rotaCiz(once?.durum !== t.durum || once?.id !== t.id);
}

/* ---------- harita çizimi ---------- */
const sheetYuksekligi = () => $('#sheet')?.offsetHeight || 300;
// ana ekranda alış noktası ve en yakın birkaç araç birlikte görünsün
function anaOdak() {
  if (!D.alis) return;
  const yakinlar = D.yakin.map(l => ({ lat: l.lat, lng: l.lng, km: kmArasi(l, D.alis) })).filter(l => l.km <= 2.5).sort((a, b) => a.km - b.km).slice(0, 3);
  requestAnimationFrame(() => harita?.sigdir([D.alis, ...yakinlar], { alt: sheetYuksekligi() + 30, ust: 150, sol: 110, sag: 110 }));
}
function rotaCiz(sigdir) {
  if (!harita) return;
  let a = null, b = null, yol = null;
  if (D.trip) { a = D.trip.alis; b = D.trip.varis; yol = yolAl(D.trip); }
  else if (D.ekran === 'secim' && D.quote) { a = D.alis; b = D.tab === 'kur' ? D.kurye.hedef : D.hedef; yol = yolAl(D.quote); }
  if (D.trip?.durum === 'araniyor') harita.isaret('radar', D.trip.alis, { tur: 'radar' }); else harita.isaretSil('radar');
  if (!a || !b) { harita.rotaSil('r'); harita.isaretSil('varis'); harita.isaretSil('alis'); return; }
  harita.rota('r', yol?.length ? yol : [a, b]);
  if (D.trip) harita.isaret('alis', a, { tur: 'alis' }); else harita.isaretSil('alis');
  harita.isaret('varis', b, { tur: 'varis' });
  if (sigdir) requestAnimationFrame(() => harita.sigdir([a, b, D.trip?.durum === 'yolda' ? D.surucuKonum : null], { alt: sheetYuksekligi() + 30, ust: 110 }));
}
let merkezZaman;
function merkezDegisti(c) {
  $('#pin')?.classList.remove('kalk');
  if (D.ekran !== 'haritadan') return;
  clearTimeout(merkezZaman);
  D.secilen = { lat: c.lat, lng: c.lng };
  const e = $('#secadres');
  if (e) e.textContent = 'Adres bulunuyor…';
  merkezZaman = setTimeout(async () => { D.secilenAdres = await adresBul(D.secilen); const x = $('#secadres'); if (x) x.textContent = D.secilenAdres; }, 400);
}

/* ---------- üst çubuk ---------- */
function ust() {
  const guv = D.trip && SURUCU_DURUM.includes(D.trip.durum);
  return `<span></span>${guv ? `<button class="guv" id="guvenlik">${ic('shield-check')}Güvenlik</button>` : ''}`;
}

/* ---------- ana ekran ---------- */
function anaGorunum() {
  const c = D.cfg, p = D.profil || {}, y = p.yerler || {};
  if (!c.sehirler.some(s => s.acik)) return `<div class="ok off">${ic('map-pin-off')}</div><div class="h center">Hizmet şu an kapalı</div><p class="t2 center">Kısa süre içinde tekrar açılacak.</p>`;
  const kisayol = [
    y.ev ? `<button class="ky" data-kayitli="ev">${ic('home')}<span><b>Ev</b><small>${esc(y.ev.ad)}</small></span></button>` : `<button class="ky" data-ekle="ev">${ic('home-plus')}<span><b>Ev ekle</b></span></button>`,
    y.is ? `<button class="ky" data-kayitli="is">${ic('briefcase')}<span><b>İş</b><small>${esc(y.is.ad)}</small></span></button>` : `<button class="ky" data-ekle="is">${ic('briefcase')}<span><b>İş ekle</b></span></button>`,
    ...D.sonYerler.map((s, i) => `<button class="ky" data-son="${i}">${ic('clock')}<span><b>${esc(s.ad)}</b></span></button>`)
  ].join('');
  // hizmetler: ilk ikisi büyük kart, kalanlar küçük
  const acik = k => c.sinif[k]?.acik;
  const taksiK = Object.keys(c.sinif).find(k => acik(k) && c.sinif[k].taksimetre);
  const yolSiniflari = Object.keys(c.sinif).filter(k => acik(k) && !c.sinif[k].taksimetre && k !== 'moto').map(k => c.sinif[k].ad);
  const hizmetler = [
    taksiK && { k: 'taksi', ad: 'Taksi', alt: 'Taksimetreyle, pazarlıksız', g: aracResim('taksi'), cls: 'taksi' },
    yolSiniflari.length && { k: 'yol', ad: 'Yolculuk', alt: `${yolSiniflari.join(' · ')} · teklif ver`, g: aracResim(acik('prem') ? 'prem' : 'eko'), cls: 'yol' },
    c.kurye.acik && { k: 'kur', ad: 'Kurye', alt: 'Şehir içi paket', g: aracResim('kurye'), cls: 'kur' },
    acik('moto') && { k: 'moto', ad: 'Motor', alt: 'Trafiğe takılma', g: aracResim('moto'), cls: 'moto' },
    { k: 'plan', ad: 'Planla', alt: 'İleri tarihe', g: `<span class="hz-ik">${ic('calendar-time')}</span>`, cls: 'plan' }
  ].filter(Boolean);
  const buyuk = hizmetler.slice(0, 2), kucuk = hizmetler.slice(2);
  const kart = (h, b) => `<button class="hz ${b ? 'b' : 'k'} ${h.cls}" data-hizmet="${h.k}"><span class="hz-g">${h.g}</span><span class="hz-y"><b>${h.ad}</b><small>${esc(h.alt)}</small></span></button>`;
  const km = c.kampanya || {};
  const plan = D.planlilar[0];
  return `${km.acik && km.metin ? `<div class="kmp"><span class="kmp-y">${esc(km.metin)}</span><button class="kmp-b" id="kampanya">${esc(km.buton || 'Davet et')}</button></div><div class="kmp-alt"></div>` : ''}
    <button class="nereye" id="nereye">${ic('search')}<span>Nereye gidiyorsun?</span></button>
    ${D.konumIzinYok ? `<button class="hint tam" id="alisdegis">${ic('map-pin')}<span>Konum izni yok. Alış noktanı haritadan seçmek için dokun.</span></button>` : `<button class="alis-mini" id="alisdegis"><span class="dot a"></span><span class="grow tek">${esc(D.alisAdres || 'Konum alınıyor…')}</span><span class="t3">Değiştir</span></button>`}
    <div class="kisayol">${kisayol}</div>
    <div class="hizmet-b n${buyuk.length}">${buyuk.map(h => kart(h, true)).join('')}</div>
    ${kucuk.length ? `<div class="hizmet-k n${kucuk.length}">${kucuk.map(h => kart(h, false)).join('')}</div>` : ''}
    ${plan ? `<button class="yaklasan" data-sekmeye="yol">${ic('calendar-event')}<span class="grow"><span class="t1">Yaklaşan yolculuk · ${esc(tarihSaat(plan.planZaman))}</span><br><span class="t3 tek">${esc(plan.varis.adres)}</span></span>${D.planlilar.length > 1 ? `<span class="pill">+${D.planlilar.length - 1}</span>` : ''}${ic('chevron-right')}</button>` : ''}`;
}

function kuryeGorunum() {
  const K = D.kurye;
  return `<div class="sc-ust"><button class="back" id="kgeri" aria-label="Geri">${ic('chevron-left')}</button><div class="grow"><div class="h2 m0">Paket gönder</div><div class="t3">Şehir içinde, aynı gün teslim</div></div></div>
    ${rotaKutusu(D.alisAdres, K.hedef?.adres, 'khedef')}
    <div class="lbl">Paket boyutu</div>
    <div class="boy">${Object.entries(BOYLAR).map(([k, b]) => `<button class="bx${K.boy === k ? ' on' : ''}" data-boy="${k}">${ic(BOY_IKON[k])}<span class="t1">${b.ad}</span><span class="t3">${b.aciklama}</span></button>`).join('')}</div>
    <div class="lbl">Alıcı</div>
    <input class="inp mb" id="kad" placeholder="Alıcının adı soyadı" value="${esc(K.ad)}" autocomplete="off" aria-label="Alıcının adı soyadı">
    <input class="inp" id="ktel" type="tel" inputmode="tel" placeholder="Alıcının cep telefonu" value="${esc(K.tel)}" autocomplete="off" aria-label="Alıcının cep telefonu">
    <p class="note">Alıcıya teslim kodu SMS ile gider. Kurye kodu almadan paketi teslim etmiş sayılmaz.</p>
    <div class="sabit-alt"><p class="err" id="ke"></p><button class="btn" id="kfiyat">Fiyatı gör</button></div>`;
}
const rotaKutusu = (a, b, id) => `<div class="rb">
  <button class="rb-s" id="${id}a"><span class="dot a"></span><span class="grow"><span class="t3">Alış</span><span class="t1 tek">${esc(a || 'Konum alınıyor…')}</span></span>${ic('pencil')}</button>
  <span class="rb-c" aria-hidden="true"></span>
  <button class="rb-s" id="${id}b"><span class="dot b"></span><span class="grow"><span class="t3">Varış</span><span class="t1 tek${b ? '' : ' bos-y'}">${esc(b || 'Adres seç')}</span></span>${ic('pencil')}</button>
</div>`;

/* ---------- araç ve teklif seçimi ---------- */
function secimGorunum() {
  const c = D.cfg, q = D.quote, kur = D.tab === 'kur';
  const hedef = kur ? D.kurye.hedef : D.hedef;
  const anahtar = kur ? D.kurye.boy : D.sinif;
  const sn = q.sinir[anahtar] || sinirlar(c, q.fiyat[anahtar]);
  const liste = kur
    ? Object.keys(q.fiyat).map(k => `<button class="arac${anahtar === k ? ' on' : ''}" data-kboy="${k}"><span class="arac-g">${ic(BOY_IKON[k])}</span><span class="grow"><span class="t1">${BOYLAR[k].ad} paket</span><span class="t3">${BOYLAR[k].aciklama}</span></span><span class="price">${TL(q.fiyat[k])}</span></button>`).join('')
    : Object.keys(q.fiyat).sort((a, b) => taksiMi(b) - taksiMi(a)).map(k => `<button class="arac${anahtar === k ? ' on' : ''}${taksiMi(k) ? ' tx' : ''}" data-csinif="${k}"><span class="arac-g">${aracResim(k)}</span><span class="grow"><span class="t1">${esc(c.sinif[k].ad)} <span class="koltuk">${ic('user')}${c.sinif[k].kisi}</span>${taksiMi(k) ? '<span class="tm-rozet">Taksimetre</span>' : ''}</span><span class="t3" data-eta="${k}">${etaMetni(k)}</span></span><span class="price">${taksiMi(k) && q.taksi ? `<small>~</small>${aralik(q.taksi)}` : TL(q.fiyat[k])}</span></button>`).join('');
  const plan = !kur && D.ne === 'plan';
  const tx = !kur && taksiMi(anahtar);
  const ts = c.sinif.taksi || {};
  return `<div class="sc-ust"><button class="back" id="geri" aria-label="Geri">${ic('chevron-left')}</button><div class="grow"><div class="t1 tek">${esc(hedef.adres)}</div><div class="t3">${f1(q.km)} km · yaklaşık ${q.dk} dk yol</div></div></div>
    <div class="arac-liste">${liste}</div>
    ${tx ? `<div class="tm-bilgi"><span class="ic tx">${ic('receipt-2')}</span><span class="grow"><span class="t1">Taksimetreyle ödersin</span><span class="t3">Tahmini ${aralik(q.taksi)} · tarife: açılış ${TL(ts.acilis)}, km ${TL(ts.km)}, en az ${TL(ts.indiBindi)}</span></span></div>` : `<div class="tk">
      <button id="eksi" aria-label="Teklifi 5 lira azalt"${D.teklif <= sn.min ? ' disabled' : ''}>${ic('minus')}</button>
      <div class="tk-o"><div class="t3">Teklifin</div><div class="tk-v">${TL(D.teklif)}</div><div class="t3">Önerilen ${TL(q.fiyat[anahtar])}</div></div>
      <button id="arti" aria-label="Teklifi 5 lira artır"${D.teklif >= sn.max ? ' disabled' : ''}>${ic('plus')}</button>
    </div>`}
    <div class="secenek">
      <div class="seg kucuk" role="group" aria-label="Ödeme"><button class="${D.odeme === 'nakit' ? 'on' : ''}" data-odeme="nakit">${ic('cash')}Nakit</button>${tx ? `<button class="${D.odeme === 'kart' ? 'on' : ''}" data-odeme="kart">${ic('credit-card')}Kart</button>` : `<button class="${D.odeme === 'iban' ? 'on' : ''}" data-odeme="iban">${ic('building-bank')}IBAN</button>`}</div>
      ${kur ? '' : `<div class="seg kucuk" role="group" aria-label="Zaman"><button class="${D.ne === 'simdi' ? 'on' : ''}" data-ne="simdi">${ic('bolt')}Şimdi</button><button class="${D.ne === 'plan' ? 'on' : ''}" data-ne="plan">${ic('calendar')}Planla</button></div>`}
    </div>
    ${plan ? `<div class="chips mt2"><button class="chip${D.planGun === 0 ? ' on' : ''}" data-gun="0">Bugün</button><button class="chip${D.planGun === 1 ? ' on' : ''}" data-gun="1">Yarın</button><select id="psaat" class="sel kisa" aria-label="Saat">${saatSecenek()}</select></div>` : `<label class="tog kucuk mt2"><span class="grow"><span class="t1">Bulunamazsa haber ver</span><br><span class="t3">${tx ? 'Talebin' : 'Teklifin'} ${D.cfg.haberVerSuresiDk} dk açık kalır</span></span><input type="checkbox" id="haber"${D.haberVer ? ' checked' : ''}><span class="sw" aria-hidden="true"></span></label>`}
    <div class="sabit-alt"><p class="err" id="se"></p>
    <button class="btn" id="gonder">${tx ? (plan ? `${ic('calendar')}Taksi planla` : `Taksi çağır · ~${aralik(q.taksi)}`) : plan ? `${ic('calendar')}Planla · ${TL(D.teklif)}` : kur ? `Kurye çağır · ${TL(D.teklif)}` : `Teklifi gönder · ${TL(D.teklif)}`}</button>
    <p class="t3 center mt2">${tx ? `Ücreti taksimetre belirler · ${D.odeme === 'kart' ? 'taksideki POS ile kartla ödersin' : 'nakit ödersin'}` : `Ödemeyi doğrudan ${kur ? 'kuryeye' : 'sürücüye'} yaparsın · kabul edilen tutarın dışında ücret yok`}</p></div>`;
}
function saatSecenekleri() {
  const s = [], simdi = new Date(), min = Date.now() + 35 * 60000;
  for (let h = 0; h < 24; h++) for (const m of [0, 30]) {
    const d = new Date(); d.setDate(simdi.getDate() + D.planGun); d.setHours(h, m, 0, 0);
    if (d.getTime() >= min) s.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return s;
}
function saatSecenek() {
  const s = saatSecenekleri();
  if (!s.includes(D.planSaat)) D.planSaat = s[0] || '';
  return s.length ? s.map(x => `<option${x === D.planSaat ? ' selected' : ''}>${x}</option>`).join('') : '<option value="">Uygun saat yok, yarını seç</option>';
}
function planZamani() {
  if (!D.planSaat) return null;
  const [h, m] = D.planSaat.split(':').map(Number);
  const d = new Date(); d.setDate(d.getDate() + D.planGun); d.setHours(h, m, 0, 0);
  return d.getTime();
}

function haritadanGorunum() {
  const baslik = { alis: 'Alış noktasını ayarla', kurye: 'Teslim noktasını seç', 'kaydet-ev': 'Ev adresini seç', 'kaydet-is': 'İş adresini seç' }[D.haritadanAmac] || 'Varış noktasını seç';
  return `<div class="sc-ust"><button class="back" id="geri2" aria-label="Geri">${ic('chevron-left')}</button><div class="grow"><div class="h2 m0">${baslik}</div><div class="t3">Haritayı kaydırıp iğneyi istediğin yere getir</div></div></div>
    <div class="secili"><span class="dot ${D.haritadanAmac === 'alis' ? 'a' : 'b'}"></span><span class="grow t1" id="secadres">${esc(D.secilenAdres || 'Adres bulunuyor…')}</span></div>
    <button class="btn mt" id="burasi">Burayı seç</button>`;
}

/* ---------- yolculuk ekranları ---------- */
function yolculukGorunum() {
  const t = D.trip, c = D.cfg, k = t.tip === 'kurye';
  if (t.durum === 'araniyor') {
    const sn = sinirlar(c, t.onerilen);
    const sayi = D.yakin.filter(l => k ? true : (l.siniflar || []).includes(t.sinif)).length;
    if (t.taksimetre) return `<div class="durum-b" id="durum"><div class="db-b">Taksi aranıyor</div><div class="t2">${sayi ? `Talebin yakındaki ${sayi} taksiye gitti` : 'Talebin yakındaki taksilere gönderildi'}</div></div>
      <div class="ilerleme" aria-hidden="true"><span></span></div>
      <div class="tk-kutu"><div><div class="t3">Tahmini ücret · taksimetre</div><div class="tk-v">${aralik(t.tahmin)}</div></div><span class="pill">${ic(odemeIkon(t.odeme))}${odemeAdi(t.odeme)}</span></div>
      ${t.haberVer ? `<p class="hint">${ic('bell')}<span>Bulunamazsa talebin ${c.haberVerSuresiDk} dakika açık kalır; eşleşince bildirim gelir.</span></p>` : ''}
      ${rotaOzeti(t)}
      <button class="btn3 tehlike-y mt" id="iptal">${ic('x')}Aramayı iptal et</button>`;
    return `<div class="durum-b" id="durum"><div class="db-b">${k ? 'Kurye aranıyor' : 'Sürücü aranıyor'}</div><div class="t2">${sayi ? `Teklifin yakındaki ${sayi} ${k ? 'kuryeye' : 'sürücüye'} gitti` : `Teklifin yakındaki ${k ? 'kuryelere' : 'sürücülere'} gönderildi`}</div></div>
      <div class="ilerleme" aria-hidden="true"><span></span></div>
      <div class="tk-kutu"><div><div class="t3">Teklifin</div><div class="tk-v">${TL(t.teklif)}</div></div><div class="chips">${[10, 20, 50].filter(x => t.teklif + x <= sn.max).map(x => `<button class="chip" data-artir="${x}">+${x} ₺</button>`).join('')}</div></div>
      ${t.teklif < t.onerilen ? `<p class="hint">${ic('bulb')}<span>Teklifin önerilen tutarın altında. Biraz artırırsan daha hızlı eşleşirsin.</span></p>` : ''}
      ${t.haberVer ? `<p class="hint">${ic('bell')}<span>Bulunamazsa teklifin ${c.haberVerSuresiDk} dakika açık kalır; eşleşince bildirim gelir.</span></p>` : ''}
      ${rotaOzeti(t)}
      <button class="btn3 tehlike-y mt" id="iptal">${ic('x')}Aramayı iptal et</button>`;
  }
  if (t.durum === 'bulunamadi') {
    const sn = sinirlar(c, t.onerilen);
    if (t.taksimetre) return `<div class="ok bell">${ic('mood-empty')}</div><div class="h center" id="durum">Taksi bulunamadı</div>
      <p class="t2 center">Şu an yakında boş taksi yok. Birkaç dakika sonra tekrar deneyebilirsin.</p>
      <button class="btn" data-artir="0">Tekrar dene</button>
      <button class="btn3 mt" id="kapat">Vazgeç</button>`;
    return `<div class="ok bell">${ic('mood-empty')}</div><div class="h center" id="durum">${k ? 'Kurye' : 'Sürücü'} bulunamadı</div>
      <p class="t2 center">Şu an teklifini kabul eden olmadı. Teklifini artırıp tekrar deneyebilirsin.</p>
      <div class="chips cc">${[10, 20, 50].filter(x => t.teklif + x <= sn.max).map(x => `<button class="chip" data-artir="${x}">+${x} ₺ · ${TL(t.teklif + x)}</button>`).join('')}</div>
      <button class="btn" data-artir="0">Aynı teklifle tekrar dene</button>
      <button class="btn3 mt" id="kapat">Vazgeç</button>`;
  }
  if (t.durum === 'tamamlandi') return puanGorunum(t);
  const d = t.surucu || {}, a = d.arac || {};
  const eta = etaHesapla();
  const baslik = {
    yolda: [k ? `Kuryen <b id="eta">${eta}</b> dk içinde geliyor` : t.taksimetre ? `Taksin <b id="eta">${eta}</b> dk içinde geliyor` : `Sürücün <b id="eta">${eta}</b> dk içinde geliyor`, k ? 'Paketi hazırla, teslim kodunu alıcıyla paylaşabilirsin' : 'Alış noktasında hazır ol'],
    geldi: [k ? 'Kuryen kapında' : t.taksimetre ? 'Taksin geldi' : 'Sürücün geldi', k ? 'Paketi teslim et' : 'Araca binince kodunu söyle'],
    yolculukta: [k ? `Paketin yolda · <b id="eta">${eta}</b> dk` : `Varış <b id="varis">${saat(Date.now() + eta * 60000)}</b>`, k ? `Teslim adresine gidiyor` : `Yolculuktasın · yaklaşık <span id="eta">${eta}</span> dk kaldı`],
    odeme: ['Vardın, ödemeyi yap', `${TL(t.teklif)} · ${t.taksimetre ? 'taksimetre · ' : ''}${{ nakit: 'nakit', kart: 'kartla (POS)', iban: 'IBAN ile' }[t.odeme]}`]
  }[t.durum];
  let kod = '';
  if (D.gizli && (['yolda', 'geldi'].includes(t.durum) || (k && t.durum === 'yolculukta'))) {
    kod = k ? `<div class="kod-sat"><span class="grow"><span class="t1">Teslim kodu</span><br><span class="t3">${esc(t.alici?.ad || 'Alıcı')} teslimde söyleyecek</span></span>${kodKutusu(D.gizli.teslimKodu)}</div>`
      : `<div class="kod-sat"><span class="grow"><span class="t1">Yolculuk kodun</span><br><span class="t3">Araca binince söyle</span></span>${kodKutusu(D.gizli.kod)}</div>`;
  }
  let odeme = '';
  if (t.durum === 'odeme') {
    odeme = `<div class="paybox"><div class="t2">${t.taksimetre ? `Taksimetre tutarı · ${t.odeme === 'kart' ? 'taksideki POS cihazıyla kartla öde' : 'nakit öde'}` : t.odeme === 'nakit' ? 'Sürücüne nakit öde' : 'Sürücünün IBAN’ına gönder'}</div><div class="big">${TL(t.teklif)}</div>
      ${t.taksimetre && t.tahmin ? `<div class="t3">Tahmin ${aralik(t.tahmin)} idi</div>` : ''}
      ${t.odeme === 'iban' ? (D.iletisim?.iban ? `<div class="iban"><span>${esc(D.iletisim.iban.replace(/(.{4})/g, '$1 ').trim())}</span><button class="btn3" id="ibankopya">${ic('copy')}Kopyala</button></div><div class="t2">${esc(D.iletisim.adSoyad || '')}</div>` : '<button class="btn3" id="ibangoster">IBAN’ı göster</button>') : ''}
      <div class="t3 mt2">Sürücün ödemeyi aldığını onaylayınca yolculuk kapanır.</div></div>`;
    if (t.odeme === 'iban' && !D.iletisim && !D.iletisimYukleniyor) iletisimAl();
  }
  const okunmamis = sohbet.okunmamis();
  return `<div class="durum-b" id="durum"><div class="db-b">${baslik[0]}</div><div class="t2">${baslik[1]}</div></div>
    <div class="kisi"><div class="av">${esc(ini(d.ad))}</div><div class="grow"><div class="t1">${esc(d.ad || '')} <span class="star">${ic('star-filled')}${d.puan != null ? f1(d.puan) : ''}</span></div><div class="t3">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))}</div></div><div class="plate">${esc(a.plaka || '')}</div></div>
    ${kod}${odeme}
    ${t.durum !== 'odeme' ? `<div class="msj-sat"><button class="msj-btn" id="mesaj">${ic('message-circle')}<span class="grow">${k ? 'Kuryene' : 'Sürücüne'} mesaj yaz</span>${okunmamis ? `<span class="rozet">${okunmamis}</span>` : ''}</button><button class="ara-btn" id="ara" aria-label="${k ? 'Kuryeyi' : 'Sürücüyü'} ara">${ic('phone')}</button></div>` : ''}
    ${rotaOzeti(t)}
    <button class="row" id="paylas"><span class="ic">${ic('share-3')}</span><span class="grow"><span class="t1">${k ? 'Gönderiyi paylaş' : 'Yolculuğunu paylaş'}</span><br><span class="t3">Canlı takip linki · bitince geçersiz olur</span></span>${ic('chevron-right')}</button>
    ${['yolda', 'geldi'].includes(t.durum) ? `<button class="btn3 tehlike-y mt" id="iptal">${ic('x')}${k ? 'Gönderiyi' : 'Yolculuğu'} iptal et</button>` : ''}`;
}
function puanGorunum(t) {
  const k = t.tip === 'kurye', d = t.surucu || {};
  const etiket = D.puan >= 4 ? `<div class="lbl center">Neyi beğendin?</div><div class="chips cc">${Object.entries(ETIKET_SURUCU).map(([e, ad]) => `<button class="chip${D.etiketler.includes(e) ? ' on' : ''}" data-etiket="${e}" aria-pressed="${D.etiketler.includes(e)}">${esc(ad)}</button>`).join('')}</div>` : '';
  const sorun = D.puan && D.puan <= 3 ? `<button class="row" id="sorun"><span class="ic red">${ic('message-report')}</span><span class="grow"><span class="t1">Bir sorun mu yaşadın?</span><br><span class="t3">Destek ekibimize bildir</span></span>${ic('chevron-right')}</button>` : '';
  return `<div class="puan-ust" id="durum"><div class="av buyuk">${esc(ini(d.ad))}</div><div class="h center">${k ? 'Teslimat nasıldı?' : 'Yolculuğun nasıldı?'}</div><div class="t2 center">${esc(d.ad || '')} · ${esc(d.arac?.plaka || '')}</div></div>
    <div class="stars buyuk">${[1, 2, 3, 4, 5].map(i => `<button data-puan="${i}" class="${i <= D.puan ? 'on' : ''}" aria-label="${i} yıldız">${ic(i <= D.puan ? 'star-filled' : 'star')}</button>`).join('')}</div>
    <div class="puan-yazi">${D.puan ? PUAN_YAZI[D.puan] : 'Puan vermek için yıldızlara dokun'}</div>
    ${etiket}
    ${D.puan ? `<textarea class="inp mt" id="yorum" maxlength="300" placeholder="Yorum ekle (isteğe bağlı)" aria-label="Yorum">${esc(D.yorum)}</textarea>` : ''}
    ${sorun}
    <div class="ozet-s"><span>${ic(k ? 'package' : 'route')}${f1(t.mesafeKm)} km</span><span>${ic(odemeIkon(t.odeme))}${TL(t.teklif)} · ${odemeAdi(t.odeme)}</span></div>
    <div class="sabit-alt"><button class="btn" id="bitti">${D.puan ? 'Gönder' : 'Şimdi değil'}</button></div>`;
}
const kodKutusu = kod => `<div class="code sm">${[...String(kod || '----')].map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
const rotaOzeti = t => `<div class="rb ozet"><div class="rb-s"><span class="dot a"></span><span class="grow"><span class="t3">Alış</span><span class="t1 tek">${esc(t.alis.adres)}</span></span></div><span class="rb-c" aria-hidden="true"></span><div class="rb-s"><span class="dot b"></span><span class="grow"><span class="t3">${t.tip === 'kurye' ? `Teslim · ${esc(t.alici?.ad || '')}` : 'Varış'}</span><span class="t1 tek">${esc(t.varis.adres)}</span></span></div></div>
  <div class="row statik"><span class="ic">${ic(odemeIkon(t.odeme))}</span><span class="grow"><span class="t1">${odemeAdi(t.odeme)}</span><br><span class="t3">${t.tip === 'kurye' ? `${BOYLAR[t.paketBoy]?.ad || ''} paket · ` : ''}${f1(t.mesafeKm)} km · ${t.taksimetre ? 'ücreti taksimetre belirler' : `ödeme doğrudan ${t.tip === 'kurye' ? 'kuryeye' : 'sürücüye'}`}</span></span><span class="price">${t.taksimetre && t.durum !== 'odeme' && t.durum !== 'tamamlandi' ? `<small>~</small>${aralik(t.tahmin)}` : TL(t.teklif)}</span></div>`;
function etaHesapla() {
  const t = D.trip;
  if (!t || !D.surucuKonum) return t?.sureDk || 1;
  const hedef = t.durum === 'yolda' ? t.alis : t.varis;
  return Math.max(1, Math.ceil(kmArasi(D.surucuKonum, hedef) * 1.3 * 2.3));
}
function guncelleEta() {
  const e = etaHesapla();
  $$('#eta').forEach(x => { x.textContent = e; });
  const v = $('#varis'); if (v) v.textContent = saat(Date.now() + e * 60000);
}
async function iletisimAl() {
  D.iletisimYukleniyor = true;
  try { D.iletisim = await api.call('contactInfo', { tripId: D.trip.id }); ciz(); }
  catch (e) { toast(hataMesaji(e), true); }
  finally { D.iletisimYukleniyor = false; }
}

/* ---------- ana çizim ---------- */
function ciz() {
  if (!D.kul || !$('#sheet')) return;
  $('#top').innerHTML = ust();
  const sh = $('#sheet');
  const anahtar = D.ekran + (D.trip?.durum || '') + D.tab;
  const kaydir = sh.dataset.k === anahtar ? sh.scrollTop : 0;
  const odak = document.activeElement?.id && sh.contains(document.activeElement) ? document.activeElement.id : null;
  sh.dataset.k = anahtar;
  let html;
  if (D.ekran === 'haritadan') html = haritadanGorunum();
  else if (D.trip) html = yolculukGorunum();
  else if (D.ekran === 'secim' && D.quote) html = secimGorunum();
  else if (D.ekran === 'kurye') html = kuryeGorunum();
  else html = anaGorunum();
  sh.innerHTML = html;
  const sekmeVar = !D.trip && D.ekran === 'ana';
  kok.classList.toggle('sekmeli', sekmeVar);
  $('#sekmeler').hidden = !sekmeVar;
  if (!sekmeVar && D.sekme !== 'ana') sekmeSec('ana');
  sh.className = 'sheet' + (D.trip?.durum === 'tamamlandi' ? ' uzun' : !D.trip && D.ekran === 'secim' ? ' orta' : '');
  sh.scrollTop = kaydir;
  if (odak && ['yorum', 'kad', 'ktel'].includes(odak)) { const e = $('#' + odak); e?.focus({ preventScroll: true }); if (e?.setSelectionRange) e.setSelectionRange(e.value.length, e.value.length); }
  $('#bul').style.bottom = `${sheetYuksekligi() + 12}px`;
  $('#bul').hidden = !!D.trip || D.ekran === 'secim';
  const pin = $('#pin'); if (pin) pin.hidden = D.ekran !== 'haritadan';
  alisEtiketi();
  baglaOlaylar();
}

function baglaOlaylar() {
  const sh = $('#sheet');
  $('#guvenlik')?.addEventListener('click', guvenlikAc);
  // ana
  $('#nereye', sh)?.addEventListener('click', () => { D.tab = 'yol'; D.ne = 'simdi'; aramaAc('hedef'); });
  $('#kampanya', sh)?.addEventListener('click', davetAc);
  $$('[data-sekmeye]', sh).forEach(b => b.onclick = () => sekmeSec(b.dataset.sekmeye));
  $('#alisdegis', sh)?.addEventListener('click', () => haritadanBasla('alis'));
  $$('[data-hizmet]', sh).forEach(b => b.onclick = () => {
    const h = b.dataset.hizmet;
    D.ne = h === 'plan' ? 'plan' : 'simdi';
    if (h === 'kur') { D.tab = 'kur'; aramaAc('kurye'); return; }
    D.tab = 'yol';
    if (h === 'taksi') D.sinif = Object.keys(D.cfg.sinif).find(k => taksiMi(k)) || D.sinif;
    else if (h === 'moto') D.sinif = 'moto';
    else if (taksiMi(D.sinif) || (h === 'yol' && D.sinif === 'moto')) D.sinif = 'eko';
    odemeDuzelt();
    aramaAc('hedef');
  });
  $$('[data-kayitli]', sh).forEach(b => b.onclick = () => hedefSecildi({ ...D.profil.yerler[b.dataset.kayitli] }));
  $$('[data-ekle]', sh).forEach(b => b.onclick = () => aramaAc('kaydet-' + b.dataset.ekle));
  $$('[data-son]', sh).forEach(b => b.onclick = () => hedefSecildi({ ...D.sonYerler[+b.dataset.son] }));
  $$('[data-planiptal]', sh).forEach(b => b.onclick = () => planIptal(b.dataset.planiptal));
  // kurye
  $('#kgeri', sh)?.addEventListener('click', () => { D.ekran = 'ana'; D.tab = 'yol'; ciz(); anaOdak(); });
  $('#khedefa', sh)?.addEventListener('click', () => aramaAc('kurye', 'alis'));
  $('#khedefb', sh)?.addEventListener('click', () => aramaAc('kurye'));
  $$('[data-boy]', sh).forEach(b => b.onclick = () => { D.kurye.boy = b.dataset.boy; ciz(); });
  const kad = $('#kad', sh), ktel = $('#ktel', sh);
  if (kad) kad.oninput = () => { D.kurye.ad = kad.value; };
  if (ktel) ktel.oninput = () => { D.kurye.tel = ktel.value; };
  $('#kfiyat', sh)?.addEventListener('click', e => kuryeFiyat(e.currentTarget));
  // seçim
  $('#geri', sh)?.addEventListener('click', () => { D.ekran = D.tab === 'kur' ? 'kurye' : 'ana'; D.quote = null; rotaCiz(); ciz(); anaOdak(); });
  $$('[data-csinif]', sh).forEach(b => b.onclick = () => { D.sinif = b.dataset.csinif; D.teklif = D.quote.fiyat[D.sinif]; odemeDuzelt(); ciz(); });
  $$('[data-kboy]', sh).forEach(b => b.onclick = () => { D.kurye.boy = b.dataset.kboy; D.teklif = D.quote.fiyat[D.kurye.boy]; ciz(); });
  $('#eksi', sh)?.addEventListener('click', () => teklifDegis(-5));
  $('#arti', sh)?.addEventListener('click', () => teklifDegis(5));
  $$('[data-odeme]', sh).forEach(b => b.onclick = () => { D.odeme = b.dataset.odeme; ciz(); });
  $$('[data-ne]', sh).forEach(b => b.onclick = () => { D.ne = b.dataset.ne; ciz(); if (D.ne === 'plan') { const x = $('#sheet'); x.scrollTop = x.scrollHeight; } });
  $$('[data-gun]', sh).forEach(b => b.onclick = () => { D.planGun = +b.dataset.gun; ciz(); });
  const ps = $('#psaat', sh);
  if (ps) ps.onchange = () => { D.planSaat = ps.value; };
  const hb = $('#haber', sh);
  if (hb) hb.onchange = () => { D.haberVer = hb.checked; };
  $('#gonder', sh)?.addEventListener('click', e => gonder(e.currentTarget));
  // haritadan seç
  $('#geri2', sh)?.addEventListener('click', () => { D.ekran = D.onceki || 'ana'; ciz(); rotaCiz(true); if (D.ekran === 'ana') anaOdak(); });
  $('#burasi', sh)?.addEventListener('click', e => haritadanBitir(e.currentTarget));
  // yolculuk
  $$('[data-artir]', sh).forEach(b => b.onclick = () => isle(b, async () => { await api.call('raiseOffer', { tripId: D.trip.id, miktar: +b.dataset.artir }); toast(+b.dataset.artir ? 'Teklifin artırıldı' : 'Tekrar aranıyor'); }));
  $('#iptal', sh)?.addEventListener('click', yolculukIptal);
  $('#kapat', sh)?.addEventListener('click', e => isle(e.currentTarget, () => api.call('closeTrip', { tripId: D.trip.id })));
  $$('[data-puan]', sh).forEach(b => b.onclick = () => { D.puan = +b.dataset.puan; if (D.puan < 4) D.etiketler = []; ciz(); });
  $$('[data-etiket]', sh).forEach(b => b.onclick = () => { const e = b.dataset.etiket; D.etiketler = D.etiketler.includes(e) ? D.etiketler.filter(x => x !== e) : [...D.etiketler, e]; ciz(); });
  const yr = $('#yorum', sh);
  if (yr) yr.oninput = () => { D.yorum = yr.value; };
  $('#sorun', sh)?.addEventListener('click', destekAc);
  $('#bitti', sh)?.addEventListener('click', e => isle(e.currentTarget, async () => {
    if (D.puan) { await api.call('rateTrip', { tripId: D.trip.id, puan: D.puan, etiketler: D.etiketler, yorum: D.yorum.trim() || undefined }); toast('Teşekkürler, değerlendirmen kaydedildi'); }
    else await api.call('closeTrip', { tripId: D.trip.id });
  }));
  $('#mesaj', sh)?.addEventListener('click', () => sohbet.ac());
  $('#ara', sh)?.addEventListener('click', e => isle(e.currentTarget, async () => { const r = await api.call('contactInfo', { tripId: D.trip.id }); if (r.tel) ara('0' + r.tel); else toast('Numara bulunamadı', true); }));
  $('#paylas', sh)?.addEventListener('click', takipPaylas);
  $('#ibangoster', sh)?.addEventListener('click', iletisimAl);
  $('#ibankopya', sh)?.addEventListener('click', () => kopyala(D.iletisim.iban, 'IBAN kopyalandı'));
}

/* ---------- adres arama sayfası ---------- */
// amac: hedef | kurye | kaydet-ev | kaydet-is ; alan: varis | alis
function aramaAc(amac, alan = 'varis') {
  $('#arama')?.remove();
  const kaydet = amac.startsWith('kaydet');
  const baslik = { hedef: D.ne === 'plan' ? 'Yolculuk planla' : 'Nereye gidiyorsun?', kurye: 'Paket nereye gidecek?', 'kaydet-ev': 'Ev adresin', 'kaydet-is': 'İş adresin' }[amac];
  const e = document.createElement('div');
  e.className = 'full arama';
  e.id = 'arama';
  e.innerHTML = `<div class="hd"><button class="back" id="ageri" aria-label="Geri">${ic('chevron-left')}</button><div class="h2 m0">${baslik}</div></div>
    ${kaydet ? `<label class="search">${ic('search')}<input id="q" placeholder="Adres ya da yer ara" autocomplete="off" aria-label="Adres ara"></label>` : `<div class="rk">
      <label class="rk-s"><span class="dot a"></span><input id="qa" value="${esc(D.alisAdres)}" placeholder="Alış noktası" autocomplete="off" aria-label="Alış noktası"></label>
      <span class="rk-c" aria-hidden="true"></span>
      <label class="rk-s"><span class="dot b"></span><input id="q" placeholder="${amac === 'kurye' ? 'Teslim adresi' : 'Nereye?'}" autocomplete="off" aria-label="${amac === 'kurye' ? 'Teslim adresi' : 'Varış noktası'}"></label>
    </div>`}
    <div id="sonuc"></div>`;
  kok.appendChild(e);
  const S = { alan, q: '', sonuc: [], araniyor: false, zaman: null };
  const qa = $('#qa', e), q = $('#q', e);
  const amacNe = () => (S.alan === 'alis' ? 'alis' : amac);
  function yaz() {
    const el = $('#sonuc', e), a = amacNe(), y = D.profil?.yerler || {};
    if (S.araniyor) { el.innerHTML = '<div class="iskelet"></div><div class="iskelet"></div><div class="iskelet"></div>'; return; }
    if (S.q) {
      el.innerHTML = (S.sonuc.length ? S.sonuc.map((r, i) => `<button class="row" data-yer="${i}"><span class="ic">${ic(r.ikon || 'map-pin')}</span><span class="grow"><span class="t1">${esc(r.ad)}</span><br><span class="t3">${esc(r.alt)}</span></span>${r.km != null ? `<span class="t3">${f1(r.km)} km</span>` : ''}</button>`).join('') : '<p class="t2 mt">Sonuç bulunamadı. Başka bir adres dene.</p>')
        + `<button class="row" data-haritadan><span class="ic">${ic('map-2')}</span><span class="grow t1">Haritadan seç</span>${ic('chevron-right')}</button>`;
      return;
    }
    let h = '';
    if (a === 'alis' && D.konum) h += `<button class="row" data-konumum><span class="ic yes">${ic('current-location')}</span><span class="grow"><span class="t1">Mevcut konumum</span></span></button>`;
    if (!kaydet) {
      for (const [k, ad, i] of [['ev', 'Ev', 'home'], ['is', 'İş', 'briefcase']]) {
        h += y[k] ? `<button class="row" data-kayit="${k}"><span class="ic">${ic(i)}</span><span class="grow"><span class="t1">${ad}</span><br><span class="t3">${esc(y[k].adres)}</span></span></button>`
          : `<button class="row" data-kayitekle="${k}"><span class="ic">${ic(i)}</span><span class="grow"><span class="t1">${ad} ekle</span><br><span class="t3">Tek dokunuşla git</span></span>${ic('plus')}</button>`;
      }
      if (a !== 'alis') h += D.sonYerler.map((s, i) => `<button class="row" data-sonyer="${i}"><span class="ic">${ic('clock')}</span><span class="grow"><span class="t1">${esc(s.ad)}</span><br><span class="t3">${esc(s.adres)}</span></span></button>`).join('');
    }
    h += `<button class="row" data-haritadan><span class="ic">${ic('map-2')}</span><span class="grow t1">Haritadan seç</span>${ic('chevron-right')}</button>`;
    el.innerHTML = h;
  }
  function araBaslat(v) {
    S.q = v.trim();
    clearTimeout(S.zaman);
    if (!S.q) { S.sonuc = []; S.araniyor = false; yaz(); return; }
    S.zaman = setTimeout(async () => {
      S.araniyor = true; yaz();
      try { S.sonuc = await yerAra(S.q, D.alis); } catch (er) { console.warn(er); S.sonuc = []; }
      S.araniyor = false; yaz();
    }, 260);
  }
  const kapat = () => e.remove();
  $('#ageri', e).onclick = () => { kapat(); if (D.ekran === 'ana') { D.tab = 'yol'; D.ne = 'simdi'; } };
  q.oninput = () => { S.alan = 'varis'; araBaslat(q.value); };
  q.onfocus = () => { if (S.alan !== 'varis') { S.alan = 'varis'; araBaslat(q.value); } };
  if (qa) {
    qa.oninput = () => { S.alan = 'alis'; araBaslat(qa.value); };
    qa.onfocus = () => { S.alan = 'alis'; qa.select(); araBaslat(''); };
  }
  e.addEventListener('click', async ev => {
    const b = ev.target.closest('button');
    if (!b || !e.contains(b)) return;
    const a = amacNe();
    if (b.dataset.yer != null) {
      try { await yerSecildi(await yerDetay(S.sonuc[+b.dataset.yer]), a); } catch (er) { toast(hataMesaji(er), true); }
    } else if (b.dataset.konumum != null) { await yerSecildi({ ...D.konum, adres: '' }, 'alis'); }
    else if (b.dataset.kayit) await yerSecildi({ ...D.profil.yerler[b.dataset.kayit] }, a);
    else if (b.dataset.sonyer) await yerSecildi({ ...D.sonYerler[+b.dataset.sonyer] }, a);
    else if (b.dataset.kayitekle) { kapat(); aramaAc('kaydet-' + b.dataset.kayitekle); }
    else if (b.dataset.haritadan != null) { kapat(); haritadanBasla(a); }
  });
  async function yerSecildi(d, a) {
    if (a === 'alis') {
      await alisAyarla(d, d.adres || undefined);
      if (qa) qa.value = D.alisAdres;
      S.alan = 'varis'; S.q = q.value.trim();
      if (amac === 'kurye' && D.kurye.hedef) { kapat(); ciz(); return; }
      q.focus(); araBaslat(q.value);
      return;
    }
    kapat();
    await hedefSecildi(d, a);
  }
  yaz();
  setTimeout(() => (alan === 'alis' ? qa : q)?.focus(), 60);
}
async function hedefSecildi(d, amac = 'hedef') {
  try {
    if (amac.startsWith('kaydet')) return yerKaydet(amac.slice(7), d);
    if (amac === 'kurye') { D.kurye.hedef = d; D.tab = 'kur'; D.ekran = 'kurye'; ciz(); anaOdak(); return; }
    D.tab = 'yol';
    D.hedef = d;
    await fiyatAl('yolculuk');
  } catch (e) { toast(hataMesaji(e), true); }
}
async function yerKaydet(k, d) {
  const yerler = { ...(D.profil?.yerler || {}) };
  yerler[k] = { ad: String(d.ad || d.adres || '').split(',')[0].slice(0, 60), adres: String(d.adres || d.ad || '').slice(0, 160), lat: d.lat, lng: d.lng };
  await api.updateDoc(`users/${D.kul.uid}`, { yerler });
  toast(k === 'ev' ? 'Ev adresin kaydedildi' : 'İş adresin kaydedildi');
}

/* ---------- işlemler ---------- */
async function fiyatAl(tip) {
  const hedef = tip === 'kurye' ? D.kurye.hedef : D.hedef;
  if (!D.alis) { toast('Önce alış noktasını ayarla', true); return; }
  const q = await api.call('quote', { alis: D.alis, varis: hedef, tip });
  D.quote = q;
  if (tip === 'kurye') D.teklif = q.fiyat[D.kurye.boy];
  else { if (!(D.sinif in q.fiyat)) D.sinif = Object.keys(q.fiyat)[0]; D.teklif = q.fiyat[D.sinif]; }
  D.ekran = 'secim'; D.haberVer = false; odemeDuzelt();
  ciz(); rotaCiz(true);
}
function kuryeFiyat(b) {
  const er = $('#ke'), K = D.kurye;
  if (!K.hedef) { er.textContent = 'Teslim adresini seç.'; return; }
  if (K.ad.trim().length < 2) { er.textContent = 'Alıcının adını yaz.'; return; }
  if (!/^0?5\d{9}$/.test(K.tel.replace(/\D/g, '').replace(/^90/, ''))) { er.textContent = 'Alıcının cep telefonunu doğru yaz.'; return; }
  isle(b, () => fiyatAl('kurye'), { hataYeri: er });
}
function teklifDegis(d) {
  const q = D.quote, k = D.tab === 'kur' ? D.kurye.boy : D.sinif;
  const sn = q.sinir[k];
  D.teklif = Math.min(sn.max, Math.max(sn.min, D.teklif + d));
  ciz();
}
async function gonder(b) {
  const er = $('#se');
  const kur = D.tab === 'kur';
  const plan = !kur && D.ne === 'plan' ? planZamani() : null;
  if (!kur && D.ne === 'plan' && !plan) { er.textContent = 'Planlamak için bir saat seç.'; return; }
  await isle(b, async () => {
    await api.call('createTrip', {
      quoteId: D.quote.quoteId, sinif: kur ? undefined : D.sinif, paketBoy: kur ? D.kurye.boy : undefined, teklif: D.teklif, odeme: D.odeme,
      haberVer: D.haberVer, planZaman: plan || undefined, alisAdres: D.alisAdres, varisAdres: (kur ? D.kurye.hedef : D.hedef).adres,
      alici: kur ? { ad: D.kurye.ad, tel: D.kurye.tel } : undefined
    });
    if (plan) {
      toast(`Yolculuğun planlandı: ${tarihSaat(plan)}`);
      D.ekran = 'ana'; D.quote = null; D.hedef = null; D.ne = 'simdi'; rotaCiz(); ciz(); anaOdak();
    }
    if (kur) D.kurye = { hedef: null, boy: 'kucuk', ad: '', tel: '' };
  }, { hataYeri: er });
}
async function yolculukIptal(e) {
  const t = D.trip;
  const metin = ['yolda', 'geldi'].includes(t.durum) ? 'Sürücün yola çıktı. Yine de iptal etmek istiyor musun?' : 'Teklifin geri çekilecek.';
  if (!(await onayla('İptal etmek istiyor musun?', metin, { evet: 'İptal et', hayir: 'Vazgeç', tehlike: true }))) return;
  await isle(e.currentTarget, async () => { await api.call('cancelTrip', { tripId: t.id }); toast(t.tip === 'kurye' ? 'Gönderi iptal edildi' : 'Yolculuk iptal edildi'); });
}
async function planIptal(id) {
  if (!(await onayla('Planlı yolculuğu iptal et', 'Bu planlı yolculuk silinecek.', { evet: 'İptal et', tehlike: true }))) return;
  isle(null, async () => { await api.call('cancelTrip', { tripId: id }); toast('Planlı yolculuk iptal edildi'); });
}
function takipAdresi() {
  const t = D.trip.takip;
  return api.deneme ? new URL(`../takip/index.html?deneme&t=${t}`, location.href).href : `${WEB_URL}/takip/?t=${t}`;
}
async function takipPaylas() {
  const url = takipAdresi();
  const metin = D.trip.tip === 'kurye' ? 'Gidiyo ile gönderdiğim paketi buradan takip edebilirsin' : 'Gidiyo yolculuğumu buradan takip edebilirsin';
  try { if (navigator.share) { await navigator.share({ title: 'Gidiyo takip', text: metin, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  kopyala(url, 'Takip linki kopyalandı · yolculuk bitince geçersiz olur');
}
// Acil durum kişisine SMS ile takip linki: uygulamada mesajlar açılır, olmazsa link kopyalanır
function acilKisiyeGonder() {
  const k = D.profil?.acilKisi; if (!k || !D.trip) return;
  const metin = `${D.profil.ad || 'Ben'} Gidiyo ile yolculukta. Canlı konum: ${takipAdresi()}`;
  const a = document.createElement('a');
  a.href = `sms:0${k.tel}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(metin)}`;
  a.click();
  kopyala(metin, `Mesaj hazır · ${k.ad} kişisine gönder (metin kopyalandı)`);
}
async function kopyala(m, ok) {
  try { await navigator.clipboard.writeText(m); toast(ok); } catch { pencere(`<div class="h2">Kopyala</div><input class="inp" readonly value="${esc(m)}"><button class="btn mt" data-k>Tamam</button>`, (k, kapat) => { k.querySelector('input').select(); k.querySelector('[data-k]').onclick = kapat; }); }
}
function haritadanBasla(amac) {
  D.onceki = D.ekran === 'haritadan' ? D.onceki : D.ekran; D.ekran = 'haritadan'; D.haritadanAmac = amac;
  harita.rotaSil('r'); harita.isaretSil('varis'); harita.isaretSil('alis');
  if (amac === 'alis' && D.alis) harita.merkezle(D.alis, 17);
  D.secilen = harita.merkez(); D.secilenAdres = '';
  ciz();
  merkezDegisti(harita.merkez());
}
async function haritadanBitir(b) {
  const p = D.secilen || harita.merkez();
  await isle(b, async () => {
    const adres = D.secilenAdres || await adresBul(p);
    const amac = D.haritadanAmac;
    if (amac === 'alis') { D.ekran = D.onceki === 'kurye' ? 'kurye' : 'ana'; await alisAyarla(p, adres); return; }
    D.ekran = D.onceki === 'kurye' ? 'kurye' : 'ana';
    const d = { lat: p.lat, lng: p.lng, ad: adres.split(',')[0], adres };
    if (amac.startsWith('kaydet')) { await yerKaydet(amac.slice(7), d); ciz(); anaOdak(); return; }
    await hedefSecildi(d, amac);
  });
}

/* ---------- güvenlik ve destek ---------- */
function guvenlikAc() {
  const t = D.trip, d = t?.surucu || {}, a = d.arac || {};
  pencere(`<div class="guv-ust">${ic('shield-check')}<div><div class="h2 m0">Güvenlik merkezi</div><div class="t3">Yolculuğun boyunca yanındayız</div></div></div>
    <div class="kisi statik"><div class="av">${esc(ini(d.ad))}</div><div class="grow"><div class="t1">${esc(d.ad || '')}</div><div class="t3">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))}</div></div><div class="plate">${esc(a.plaka || '')}</div></div>
    <button class="row" data-g="paylas"><span class="ic yes">${ic('share-3')}</span><span class="grow"><span class="t1">Canlı konumunu paylaş</span><br><span class="t3">Yakının yolculuğunu haritadan izlesin</span></span>${ic('chevron-right')}</button>
    ${D.cfg.destek?.tel ? `<a class="row" href="tel:${esc(D.cfg.destek.tel)}"><span class="ic">${ic('headset')}</span><span class="grow"><span class="t1">Gidiyo destek hattı</span><br><span class="t3">${esc(D.cfg.destek.tel)}</span></span>${ic('chevron-right')}</a>` : ''}
    ${D.profil?.acilKisi ? `<button class="row" data-g="acilkisi"><span class="ic">${ic('heart-handshake')}</span><span class="grow"><span class="t1">${esc(D.profil.acilKisi.ad)} ile paylaş</span><br><span class="t3">Acil durum kişine yolculuk linkini gönder</span></span>${ic('chevron-right')}</button>` : ''}
    <a class="acil" href="tel:112">${ic('urgent')}<span class="grow"><b>Acil yardım · 112</b><br><span>Tehlikedeysen hemen ara</span></span></a>
    <p class="t3 mt">Plakayı araca binmeden önce kontrol et. Yolculuk kodunu yalnızca araca bindiğinde söyle.</p>`, (k, kapat) => {
    k.querySelector('[data-g=paylas]').onclick = () => { kapat(); takipPaylas(); };
    const ak = k.querySelector('[data-g=acilkisi]');
    if (ak) ak.onclick = () => { kapat(); acilKisiyeGonder(); };
  });
}
function destekAc() {
  const ds = D.cfg.destek || {};
  pencere(`<div class="h2">Yardım ve destek</div><p class="t2">Bir sorun yaşadıysan bize ulaş, en kısa sürede dönelim.</p>
    ${ds.tel ? `<a class="row" href="tel:${esc(ds.tel)}"><span class="ic">${ic('phone')}</span><span class="grow"><span class="t1">Ara</span><br><span class="t3">${esc(ds.tel)}</span></span>${ic('chevron-right')}</a>` : ''}
    ${ds.eposta ? `<a class="row" href="mailto:${esc(ds.eposta)}"><span class="ic">${ic('mail')}</span><span class="grow"><span class="t1">E-posta</span><br><span class="t3">${esc(ds.eposta)}</span></span>${ic('chevron-right')}</a>` : ''}
    ${!ds.tel && !ds.eposta ? '<p class="t2">Destek bilgileri yakında eklenecek.</p>' : ''}
    <a class="acil mt" href="tel:112">${ic('urgent')}<span class="grow"><b>Acil durumda 112</b></span></a>`);
}

/* ---------- ad, menü, geçmiş, profil, adresler ---------- */
let adAcik = false;
function adSor() {
  if (adAcik) return;
  adAcik = true;
  pencere(`<div class="h2">Hoş geldin!</div><p class="t2">Sürücün seni nasıl tanısın?</p>
    <div class="two"><input class="inp" id="pad" placeholder="Adın" autocomplete="given-name" aria-label="Adın"><input class="inp" id="psoyad" placeholder="Soyadın" autocomplete="family-name" aria-label="Soyadın"></div>
    <p class="err" id="pe"></p><button class="btn mt" id="pk">Devam et</button>`, (k, kapat) => {
    $('#pk', k).onclick = e => {
      const ad = $('#pad', k).value.trim(), soyad = $('#psoyad', k).value.trim();
      if (ad.length < 2) { $('#pe', k).textContent = 'Adını yaz.'; return; }
      isle(e.currentTarget, async () => { await api.updateDoc(`users/${D.kul.uid}`, { ad: ad.slice(0, 40), soyad: soyad.slice(0, 40) }); adAcik = false; kapat(); }, { hataYeri: $('#pe', k) });
    };
  }, { zorunlu: true });
}
function sayfa(baslik, icerik, { sekme = false } = {}) {
  const e = document.createElement('div');
  e.className = 'full sayfa' + (sekme ? ' sekme-sayfa' : '');
  e.innerHTML = sekme ? `<div class="hd sekme-hd"><div class="h m0">${baslik}</div></div>${icerik}` : `<div class="hd"><button class="back" aria-label="Geri">${ic('chevron-left')}</button>${baslik ? `<div class="h m0">${baslik}</div>` : ''}</div>${icerik}`;
  if (sekme) kok.insertBefore(e, $('#sekmeler')); else kok.appendChild(e);
  e.querySelector('.back')?.addEventListener('click', () => { e.dispatchEvent(new Event('kapan')); e.remove(); });
  return e;
}
// alt sekmeler: Ana Sayfa (harita) · Yolculuklar · Hesap
function sekmeSec(k) {
  if (k !== 'ana' && (D.trip || D.ekran !== 'ana')) k = 'ana';
  $$('.sekme-sayfa').forEach(x => { x.dispatchEvent(new Event('kapan')); x.remove(); });
  D.sekme = k;
  $$('[data-sekme]').forEach(b => { const on = b.dataset.sekme === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (k === 'yol') yolculuklarAc();
  else if (k === 'hesap') menuAc();
}
function menuAc() {
  const e = sayfa('Hesap', '<div id="hsp"></div>', { sekme: true });
  const yaz = () => {
    const p = D.profil || {}, ad = `${p.ad || ''} ${p.soyad || ''}`.trim(), n = p.yolculukSayisi || 0, ak = p.acilKisi;
    const uye = p.olusturma ? new Date(p.olusturma).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }) : '';
    $('#hsp', e).innerHTML = `
    <button class="hsp-kart" data-m="profil" aria-label="Kişisel bilgiler">
      <div class="av hsp-av">${esc(ini(ad || 'G'))}</div>
      <div class="grow"><div class="hsp-ad">${esc(ad || 'Adını ekle')}</div><div class="hsp-tel">${esc(telGoster(p.tel))}</div></div>
      ${ic('chevron-right')}
      <div class="hsp-sayi"><div><b>${p.puanSayi ? f1(puanOrt(p)) : 'Yeni'}</b><span>${ic('star-filled')}Puanın</span></div><div><b>${n}</b><span>Yolculuk</span></div><div><b>${esc(uye || '—')}</b><span>Üyelik</span></div></div>
    </button>
    <div class="hsp-iz">
      <button data-m="adres">${ic('map-pin-heart')}<span>Adresler</span></button>
      <button data-m="davet">${ic('gift')}<span>Davet et</span></button>
      <button data-m="destek">${ic('headset')}<span>Destek</span></button>
    </div>
    <div class="hsp-bas">Hesap</div>
    <div class="liste-k">
      <button class="row" data-m="profil"><span class="ic">${ic('user')}</span><span class="grow"><span class="t1">Kişisel bilgiler</span><br><span class="t3">Ad, e-posta, telefon</span></span>${ic('chevron-right')}</button>
      <button class="row" data-m="odeme"><span class="ic">${ic(p.odemeTercih === 'iban' ? 'building-bank' : 'cash')}</span><span class="grow"><span class="t1">Ödeme tercihi</span><br><span class="t3">${p.odemeTercih === 'iban' ? 'IBAN ile havale' : 'Nakit'} · taksilerde kart da var</span></span>${ic('chevron-right')}</button>
    </div>
    <div class="hsp-bas">Güvenlik</div>
    <div class="liste-k">
      <label class="row"><span class="ic">${ic('phone-off')}</span><span class="grow"><span class="t1">Numaramı gizle</span><br><span class="t3">${p.telGizli ? 'Açık · sürücün seni yalnız mesajla arar' : 'Kapalı · sürücün seni arayabilir'}</span></span>
        <span class="tog yalin"><input type="checkbox" id="telgizli" ${p.telGizli ? 'checked' : ''} aria-label="Numaramı gizle"><span class="sw"></span></span></label>
      <button class="row" data-m="acil"><span class="ic">${ic('heart-handshake')}</span><span class="grow"><span class="t1">Acil durum kişisi</span><br><span class="t3 ${ak ? '' : 'vurgu'}">${ak ? `${esc(ak.ad)} · ${esc(telGoster(ak.tel))}` : 'Ekle · konumunu hızla paylaş'}</span></span>${ic('chevron-right')}</button>
    </div>
    <div class="hsp-bas">Uygulama</div>
    <div class="liste-k">
      <button class="row" data-m="gorunum"><span class="ic">${ic('sun-moon')}</span><span class="grow"><span class="t1">Görünüm</span><br><span class="t3">${TEMA_ADI[temaTercihi()]}</span></span>${ic('chevron-right')}</button>
      <a class="row" href="${YASAL_URL}" target="_blank" rel="noopener"><span class="ic">${ic('file-text')}</span><span class="grow t1">Koşullar ve gizlilik</span>${ic('external-link')}</a>
      ${api.deneme ? `<button class="row" data-m="sifirla"><span class="ic">${ic('refresh')}</span><span class="grow t1">Deneme verisini sıfırla</span></button>` : ''}
    </div>
    <button class="hsp-cikis" data-m="cikis">${ic('logout')}Çıkış yap</button>
    <div class="hsp-alt"><b>Gidiyo</b><span>Sürüm ${SURUM}</span></div>`;
  };
  yaz();
  const iptal = api.watchDoc(`users/${D.kul.uid}`, p => { if (p) { D.profil = p; yaz(); } });
  const temaD = () => yaz();
  window.addEventListener('tema-sec', temaD);
  e.addEventListener('kapan', () => { iptal(); window.removeEventListener('tema-sec', temaD); });
  e.addEventListener('change', ev => {
    if (ev.target.id !== 'telgizli') return;
    const v = ev.target.checked;
    api.updateDoc(`users/${D.kul.uid}`, { telGizli: v }).then(() => toast(v ? 'Numaran gizlendi' : 'Numaran sürücüyle paylaşılacak')).catch(er => { ev.target.checked = !v; toast(hataMesaji(er)); });
  });
  e.addEventListener('click', async ev => {
    const m = ev.target.closest('[data-m]')?.dataset.m;
    if (!m) return;
    if (m === 'adres') adreslerAc();
    else if (m === 'davet') davetAc();
    else if (m === 'destek') destekAc();
    else if (m === 'profil') profilAc();
    else if (m === 'odeme') odemeTercihAc();
    else if (m === 'acil') acilKisiAc();
    else if (m === 'gorunum') gorunumAc();
    else if (m === 'cikis') { if (await onayla('Çıkış yap', 'Hesabından çıkış yapılacak.', { evet: 'Çıkış yap' })) { sekmeSec('ana'); api.signOut(); } }
    else if (m === 'sifirla') api.sifirla();
  });
}
function secimPenceresi(baslik, alt, secenekler, simdiki, kaydet) {
  pencere(`<div class="h2">${baslik}</div>${alt ? `<p class="t2">${alt}</p>` : ''}
    <div class="secim-l">${secenekler.map(([v, ad, aciklama, ikon]) => `<button class="secim-s ${v === simdiki ? 'on' : ''}" data-v="${v}">${ic(ikon)}<span class="grow"><span class="t1">${ad}</span>${aciklama ? `<br><span class="t3">${aciklama}</span>` : ''}</span><span class="radyo"></span></button>`).join('')}</div>`, (k, kapat) => {
    k.querySelectorAll('[data-v]').forEach(b => b.onclick = () => isle(b, async () => { await kaydet(b.dataset.v); kapat(); }));
  });
}
function odemeTercihAc() {
  secimPenceresi('Ödeme tercihi', 'Yeni yolculuklarda önce bu seçili gelir, istersen her yolculukta değiştirirsin.', [
    ['nakit', 'Nakit', 'Ödemeyi sürücüye elden yaparsın', 'cash'],
    ['iban', 'IBAN ile havale', 'Yolculuk sonunda sürücünün IBAN’ı gösterilir', 'building-bank']
  ], D.profil?.odemeTercih || 'nakit', async v => {
    await api.updateDoc(`users/${D.kul.uid}`, { odemeTercih: v });
    if (!D.trip) { D.odeme = v; odemeDuzelt(); }
    toast('Ödeme tercihin kaydedildi');
  });
}
function gorunumAc() {
  secimPenceresi('Görünüm', '', [
    ['sistem', 'Telefona uyar', 'Telefonun açık/koyu ayarını izler', 'device-mobile'],
    ['acik', 'Açık', '', 'sun'],
    ['koyu', 'Koyu', 'Gece gözünü yormaz', 'moon']
  ], temaTercihi(), async v => temaSec(v));
}
function acilKisiAc() {
  const k0 = D.profil?.acilKisi || {};
  pencere(`<div class="h2">Acil durum kişisi</div><p class="t2">Yolculuk sırasında Güvenlik merkezinden canlı konumunu bu kişiye tek dokunuşla gönderirsin.</p>
    <label class="fld"><span>Adı</span><input class="inp" id="aad" value="${esc(k0.ad || '')}" maxlength="40" placeholder="Örn. Annem"></label>
    <label class="fld"><span>Cep telefonu</span><input class="inp" id="atel" value="${esc(k0.tel ? '0' + k0.tel : '')}" inputmode="tel" placeholder="05xx xxx xx xx"></label>
    <p class="err" id="ae"></p><button class="btn mt" id="ak">Kaydet</button>${k0.tel ? `<button class="btn3 tehlike-y mt" id="asil">${ic('trash')}Kişiyi kaldır</button>` : ''}`, (k, kapat) => {
    $('#ak', k).onclick = b => {
      const ad = $('#aad', k).value.trim(), tel = $('#atel', k).value.replace(/\D/g, '').replace(/^(90|0)/, '');
      if (ad.length < 2) { $('#ae', k).textContent = 'Kişinin adını yaz.'; return; }
      if (!/^5\d{9}$/.test(tel)) { $('#ae', k).textContent = 'Geçerli bir cep telefonu yaz (05xx…).'; return; }
      if (tel === D.profil?.tel) { $('#ae', k).textContent = 'Kendi numaranı ekleyemezsin.'; return; }
      isle(b.currentTarget, async () => { await api.updateDoc(`users/${D.kul.uid}`, { acilKisi: { ad: ad.slice(0, 40), tel } }); toast('Acil durum kişin kaydedildi'); kapat(); }, { hataYeri: $('#ae', k) });
    };
    const sil = $('#asil', k);
    if (sil) sil.onclick = b => isle(b.currentTarget, async () => { await api.updateDoc(`users/${D.kul.uid}`, { acilKisi: null }); toast('Kişi kaldırıldı'); kapat(); });
  });
}
const FILTRE = [['hepsi', 'Tümü'], ['taksi', 'Taksi'], ['yol', 'Yolculuk'], ['kur', 'Kurye']];
const turu = t => (t.tip === 'kurye' ? 'kur' : t.taksimetre || taksiMi(t.sinif) ? 'taksi' : 'yol');
function yolculuklarAc() {
  const e = sayfa('Yolculuklar', `<div class="filtre" role="group" aria-label="Yolculuk türü">${FILTRE.map(([k, ad]) => `<button data-f="${k}"${k === 'hepsi' ? ' class="on"' : ''}>${ad}</button>`).join('')}</div><div id="gl"><div class="iskelet"></div><div class="iskelet"></div></div>`, { sekme: true });
  let liste = null, filtre = 'hepsi';
  const durumRenk = d => (d === 'tamamlandi' ? 'yes' : d === 'iptal' || d === 'bulunamadi' ? 'red' : '');
  const kartHtml = t => `<div class="gecmis-k">
      <div class="gk-ust"><span class="gk-tur">${ic(t.tip === 'kurye' ? 'package' : ARAC_IKON[t.sinif] || 'car')}${t.tip === 'kurye' ? 'Kurye' : esc(D.cfg.sinif[t.sinif]?.ad || '')}</span><span class="pill ${durumRenk(t.durum)}">${esc(DURUM_ADI[t.durum] || t.durum)}</span></div>
      <div class="gk-rota"><div class="ft"><span class="dot a"></span><span class="grow tek">${esc(t.alis.adres)}</span></div><div class="ft"><span class="dot b"></span><span class="grow tek">${esc(t.varis.adres)}</span></div></div>
      <div class="gk-alt"><span class="t3">${esc(tarihSaat(t.planZaman || t.olusturma))}${t.surucu ? ` · ${esc(t.surucu.ad)}` : ''}${t.puan ? ` · ${t.puan}★` : ''}</span><b>${t.durum === 'planli' && t.taksimetre ? `~${aralik(t.tahmin)}` : TL(t.teklif)}</b></div>
      ${t.durum === 'planli' ? `<button class="btn3 tehlike-y gk-iptal" data-planiptal="${t.id}">${ic('x')}Planı iptal et</button>` : ''}
    </div>`;
  const yaz = () => {
    if (!liste) return;
    const uy = t => filtre === 'hepsi' || turu(t) === filtre;
    const plan = D.planlilar.filter(uy), gecmis = liste.filter(t => t.durum !== 'planli' && uy(t));
    const ad = FILTRE.find(f => f[0] === filtre)[1].toLocaleLowerCase('tr');
    $('#gl', e).innerHTML = plan.length || gecmis.length
      ? `${plan.length ? `<div class="lbl">Yaklaşan</div>${plan.map(kartHtml).join('')}` : ''}${gecmis.length ? `${plan.length ? '<div class="lbl">Geçmiş</div>' : ''}${gecmis.map(kartHtml).join('')}` : ''}`
      : `<div class="bos-b"><div class="bos-g">${aracResim(filtre === 'kur' ? 'kurye' : filtre === 'taksi' ? 'taksi' : 'eko')}</div><b>${filtre === 'hepsi' ? 'Henüz yolculuğun yok' : `Henüz ${ad} yolculuğun yok`}</b><span>İlk yolculuğun burada görünecek.</span><button class="btn" data-basla>${ic('search')}Nereye gidiyorsun?</button></div>`;
  };
  const iptal = api.watchQuery('trips', [['yolcuId', '==', D.kul.uid]], { orderBy: 'olusturma', desc: true, limit: 50 }, l => { liste = l; yaz(); });
  e.addEventListener('kapan', iptal);
  e.addEventListener('click', ev => {
    const f = ev.target.closest('[data-f]');
    if (f) { filtre = f.dataset.f; $$('[data-f]', e).forEach(x => x.classList.toggle('on', x === f)); yaz(); return; }
    const pi = ev.target.closest('[data-planiptal]');
    if (pi) { planIptal(pi.dataset.planiptal); return; }
    if (ev.target.closest('[data-basla]')) { sekmeSec('ana'); D.tab = 'yol'; D.ne = 'simdi'; aramaAc('hedef'); }
  });
}
// Davet: kod + paylaşım. Taksici/sürücü tanıdık davet kodla başvurursa ücretsiz gün kazanır.
async function davetAc() {
  const dv = D.cfg.davet || {};
  const e = sayfa('', `<div class="dv-ust"><div class="dv-g">${aracResim('taksi')}</div><div class="h m0">Sürücü tanıdığını davet et</div>
      <p class="t2">${dv.acik ? `Davet kodunla başvuran sürücü onaylanınca <b>${dv.yeniGun} gün ücretsiz</b> çalışır. Gidiyo komisyon almaz; kazandığı her kuruş onundur.` : 'Gidiyo’yu tanıdıklarınla paylaş.'}</p></div>
    <div class="dv-kod"><span class="t3">Davet kodun</span><b id="dvkod">······</b><button class="btn3" id="dvkopya">${ic('copy')}Kopyala</button></div>
    <button class="btn mt" id="dvpaylas">${ic('share-3')}Davet et</button>
    <div class="dv-adim">${[['send', 'Kodunu ya da linki gönder'], ['id-badge-2', 'Sürücü başvururken kodunu yazsın'], ['gift', `Onaylanınca ${dv.yeniGun || 0} gün ücretsiz paket`]].map(([i, t], n) => `<div><span>${ic(i)}</span><b>${n + 1}</b>${t}</div>`).join('')}</div>
    <p class="note">${dv.davetciGun ? `Sen de sürücüysen, davet ettiğin her sürücü için ${dv.davetciGun} gün kazanırsın.` : ''}</p>`);
  try {
    D.davetKodu ||= (await api.call('getInviteCode', {})).kod;
    $('#dvkod', e).textContent = D.davetKodu;
  } catch (er) { $('#dvkod', e).textContent = '—'; toast(hataMesaji(er), true); return; }
  const metin = () => `Gidiyo'da komisyonsuz çalış: davet kodum ${D.davetKodu} ile başvurursan ilk ${dv.yeniGun} gün ücretsiz. ${WEB_URL}/?davet=${D.davetKodu}#surucu`;
  $('#dvkopya', e).onclick = () => kopyala(D.davetKodu, 'Davet kodun kopyalandı');
  $('#dvpaylas', e).onclick = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Gidiyo davet', text: metin() }); return; } } catch (er) { if (er.name === 'AbortError') return; }
    kopyala(metin(), 'Davet mesajı kopyalandı, istediğin yere yapıştır');
  };
}
function adreslerAc() {
  const e = sayfa('Adreslerim', '<div id="al"></div><p class="note">Kayıtlı adreslerine ana ekrandan tek dokunuşla gidebilirsin.</p>');
  const yaz = () => {
    const y = D.profil?.yerler || {};
    $('#al', e).innerHTML = [['ev', 'Ev', 'home'], ['is', 'İş', 'briefcase']].map(([k, ad, i]) => `<div class="row statik"><span class="ic">${ic(i)}</span><span class="grow"><span class="t1">${ad}</span><br><span class="t3">${y[k] ? esc(y[k].adres) : 'Eklenmedi'}</span></span>
      <button class="btn3" data-degis="${k}">${y[k] ? 'Değiştir' : 'Ekle'}</button>${y[k] ? `<button class="x" data-sil="${k}" aria-label="${ad} adresini sil">${ic('trash')}</button>` : ''}</div>`).join('');
  };
  yaz();
  const iptal = api.watchDoc(`users/${D.kul.uid}`, yaz);
  e.addEventListener('kapan', iptal);
  e.addEventListener('click', ev => {
    const d = ev.target.closest('[data-degis]'), s = ev.target.closest('[data-sil]');
    if (d) aramaAc('kaydet-' + d.dataset.degis);
    if (s) isle(s, async () => { const yerler = { ...(D.profil?.yerler || {}) }; delete yerler[s.dataset.sil]; await api.updateDoc(`users/${D.kul.uid}`, { yerler }); toast('Adres silindi'); });
  });
}
function profilAc() {
  const p = D.profil || {};
  const e = sayfa('Profilim', `<label class="fld"><span>Adın</span><input class="inp" id="pad" value="${esc(p.ad || '')}" autocomplete="given-name"></label>
    <label class="fld"><span>Soyadın</span><input class="inp" id="psoyad" value="${esc(p.soyad || '')}" autocomplete="family-name"></label>
    <label class="fld"><span>E-posta (isteğe bağlı)</span><input class="inp" id="peposta" type="email" value="${esc(p.eposta || '')}" autocomplete="email"></label>
    <label class="fld"><span>Telefon</span><input class="inp" value="${esc(telGoster(p.tel))}" readonly></label>
    <p class="err" id="pe"></p>
    <button class="btn mt" id="pk">Kaydet</button>
    <button class="btn3 tehlike-y mt" id="psil">${ic('trash')}Hesabımı sil</button>`);
  $('#pk', e).onclick = b => {
    const ad = $('#pad', e).value.trim(), soyad = $('#psoyad', e).value.trim(), ep = $('#peposta', e).value.trim();
    if (ad.length < 2) { $('#pe', e).textContent = 'Adını yaz.'; return; }
    if (ep && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ep)) { $('#pe', e).textContent = 'E-posta adresi geçersiz.'; return; }
    isle(b.currentTarget, async () => { await api.updateDoc(`users/${D.kul.uid}`, { ad: ad.slice(0, 40), soyad: soyad.slice(0, 40), eposta: ep.slice(0, 80) }); toast('Profilin kaydedildi'); e.remove(); }, { hataYeri: $('#pe', e) });
  };
  $('#psil', e).onclick = async b => {
    const btn = b.currentTarget;
    if (!(await onayla('Hesabını sil', 'Profilin ve planlı yolculukların silinir. Bu işlem geri alınamaz.', { evet: 'Hesabımı sil', tehlike: true }))) return;
    isle(btn, async () => { await api.call('deleteAccount', { app: 'yolcu' }); $$('.full').forEach(x => x.remove()); toast('Hesabın silindi'); await api.signOut(); }, { hataYeri: $('#pe', e) });
  };
}

// sürücü konumu değişince süreler güncellensin
setInterval(() => { if (D.trip && ['yolda', 'yolculukta'].includes(D.trip.durum)) guncelleEta(); }, 5000);
