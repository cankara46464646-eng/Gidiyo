// Gidiyo yönetim paneli
import '../shared/theme.css';
import './app.css';
import { $, $$, esc, TL, f1, ic, ini, isle, toast, pencere, onayla, temaBaslat, tarihSaat, kalanSure, gunBasi, telGoster, odemeAdi, ARAC_IKON, BOY_IKON } from '../shared/ui.js';
import { apiYukle } from '../shared/api.js';
import { girisEkrani } from '../shared/giris.js';
import { haritaOlustur, yolAl } from '../shared/harita.js';
import { SEMBOL } from '../shared/logo.js';
import { DEFAULT_CONFIG, BOYLAR, DURUM_ADI, AKTIF_DURUMLAR, ETIKET_SURUCU, ETIKET_YOLCU, oner, onerKurye, sinirlar, puanOrt, normTel } from '../functions/src/core.js';

temaBaslat();
const kok = $('#app');
const api = await apiYukle('yonetim');

const D = {
  kul: null, cfg: DEFAULT_CONFIG, bolum: null, gun: 0,
  loclar: [], aktifler: [], bugun: [], bekleyen: [], hafta: [], sorunlu: [],
  liste: [], listeYuk: false, filtre: {}, arama: {}, taslak: null, degisti: false, canliSigdi: false
};
const W = {};
const onbellek = new Map();
let harita = null, cizZaman = null;

const BOLUMLER = [
  ['ozet', 'Özet', 'layout-dashboard', 'Takip'],
  ['canli', 'Canlı harita', 'map-2', 'Takip'],
  ['yolculuk', 'Yolculuklar', 'route', 'Takip'],
  ['basvuru', 'Başvurular', 'id-badge-2', 'Kişiler'],
  ['surucu', 'Sürücüler', 'steering-wheel', 'Kişiler'],
  ['yolcu', 'Yolcular', 'users', 'Kişiler'],
  ['odeme', 'Ödemeler', 'credit-card', 'Gelir'],
  ['fiyat', 'Fiyatlar', 'receipt-2', 'Ayarlar'],
  ['paket', 'Paketler', 'package', 'Ayarlar'],
  ['sehir', 'Şehirler', 'map-pin', 'Ayarlar'],
  ['destek', 'Destek', 'headset', 'Ayarlar']
];
const AYAR = new Set(['fiyat', 'paket', 'sehir', 'destek']);
const BELGELER = [['ehliyet', 'Ehliyet'], ['kimlik', 'Kimlik'], ['adliSicil', 'Adli sicil kaydı'], ['ruhsat', 'Araç ruhsatı'], ['aracFoto', 'Araç fotoğrafı'], ['taksiBelge', 'Taksi çalışma ruhsatı / şoför kartı']];
const ARAC_TIP = { otomobil: 'Otomobil', motosiklet: 'Motosiklet', taksi: 'Taksi' };
const PILL = { araniyor: 'amber', planli: 'amber', bulunamadi: 'red', iptal: 'red', yolda: 'yes', geldi: 'yes', yolculukta: 'yes', odeme: 'yes', tamamlandi: '' };
const ODEME_DURUM = { basarili: ['yes', 'Başarılı'], bekliyor: ['amber', 'Bekliyor'], basarisiz: ['red', 'Başarısız'], inceleme: ['red', 'Kontrol et'] };
const YONTEM = { iyzico: ['credit-card', 'Kartla'], elle: ['hand-finger', 'Elle tanımlandı'], hediye: ['gift', 'Hediye'], davet: ['gift', 'Davet ödülü'] };

/* ---------- yardımcılar ---------- */
const kopya = o => JSON.parse(JSON.stringify(o));
const al = (o, yol) => yol.split('.').reduce((a, k) => a?.[k], o);
function koy(o, yol, v) { const p = yol.split('.'); const son = p.pop(); p.reduce((a, k) => a[k], o)[son] = v; }
const dinle = (ad, f) => { W[ad]?.(); W[ad] = f(); };
const birak = on => { for (const k of Object.keys(W)) if (!on || k.startsWith(on)) { W[k]?.(); delete W[k]; } };
const tekBelge = p => new Promise(res => { let u = null; u = api.watchDoc(p, v => { res(v); setTimeout(() => u?.(), 0); }, () => res(null)); });
const kucuk = s => String(s ?? '').toLocaleLowerCase('tr');
const ad2 = d => `${d?.ad || ''} ${d?.soyad || ''}`.trim();
const sinifAdi = t => (t.tip === 'kurye' ? `Kurye · ${BOYLAR[t.paketBoy]?.ad || ''}` : D.cfg.sinif[t.sinif]?.ad || t.sinif || '');
const tripIkon = t => (t.tip === 'kurye' ? BOY_IKON[t.paketBoy] || 'package' : ARAC_IKON[t.sinif] || 'car');
const durumPill = d => `<span class="pill ${PILL[d] ?? ''}">${esc(DURUM_ADI[d] || d)}</span>`;
const paketVar = d => (d?.paketBitis || 0) > Date.now();
const telLink = t => (t ? `<a class="btn2 sm" href="tel:+90${esc(t)}">${ic('phone')}${esc(telGoster(t))}</a>` : '');
const telIkon = t => `<a class="ikbtn" href="tel:+90${esc(t)}" aria-label="Ara: ${esc(telGoster(t))}" title="${esc(telGoster(t))}">${ic('phone')}</a>`;
const bosListe = (ikon, m) => `<div class="bos">${ic(ikon)}${esc(m)}</div>`;
const yukleniyor = () => '<div class="iskelet"></div><div class="iskelet"></div><div class="iskelet"></div>';

/* ---------- giriş ---------- */
api.watchConfig(c => {
  D.cfg = c;
  if (D.bolum && AYAR.has(D.bolum) && !D.degisti) { D.taslak = kopya(c); bolumCiz(true); }
});
api.onAuth(k => {
  birak(); D.kul = k; D.bolum = null; harita = null;
  if (!k) { girisEkrani(kok, api, { baslik: 'Yönetim girişi', alt: 'Yönetim paneli' }); return; }
  if (!k.admin) {
    kok.innerHTML = `<div class="yetkisiz"><span class="lg buyuk" style="margin:0 auto 16px">${SEMBOL}</span><h1 class="h">Bu hesabın yönetici yetkisi yok</h1><p class="t2">Numara: ${esc(telGoster(k.tel))}. Yetki yeni verildiyse çıkış yapıp tekrar giriş yap.</p><button class="btn mt" id="cikis">Çıkış yap</button></div>`;
    $('#cikis').onclick = () => api.signOut();
    return;
  }
  kabuk();
});
addEventListener('beforeunload', e => { if (D.degisti) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('hashchange', () => { if (D.kul?.admin) bolumAc(location.hash.slice(1)); });

function kabuk() {
  kok.innerHTML = `<div class="yn">
    <aside class="yan">
      <div class="marka"><span class="lg">${SEMBOL}</span><span><b>Gidiyo</b><span class="t3">Yönetim${api.deneme ? ' · deneme' : ''}</span></span><button class="btn3 mcikis" id="mcikis" aria-label="Çıkış yap">${ic('logout')}</button></div>
      <nav class="nav" id="nav" aria-label="Bölümler"></nav>
      <div class="alt">${api.deneme ? `<button class="dn-gec-y" data-dn-sec type="button">${ic('arrows-exchange')}Uygulama değiştir</button><button id="sifirla">${ic('refresh')}Denemeyi sıfırla</button>` : ''}<button id="cikis">${ic('logout')}Çıkış yap</button></div>
    </aside>
    <main class="ana" id="ana"><div class="ana-ic" id="ic"></div></main>
  </div>`;
  const cik = async () => { if (await onayla('Çıkış yapılsın mı?', 'Yönetim panelinden çıkış yapacaksın.', { evet: 'Çıkış yap' })) api.signOut(); };
  $('#cikis').onclick = cik; $('#mcikis').onclick = cik;
  $('#sifirla')?.addEventListener('click', async () => { if (await onayla('Deneme sıfırlansın mı?', 'Tüm deneme kayıtları silinir, baştan başlar.', { evet: 'Sıfırla', tehlike: true })) api.sifirla(); });
  $('#nav').onclick = e => { const b = e.target.closest('[data-b]'); if (b) bolumAc(b.dataset.b); };
  $('#ic').addEventListener('click', tikla);
  $('#ic').addEventListener('input', ayarGirdi);
  genelDinle();
  bolumAc(location.hash.slice(1) || 'ozet');
}

function navCiz() {
  const n = $('#nav');
  if (!n) return;
  let grup = '', h = '';
  for (const [k, ad, ikon, g] of BOLUMLER) {
    if (g !== grup) { grup = g; h += `<div class="grup">${esc(g)}</div>`; }
    const say = k === 'basvuru' && D.bekleyen.length ? `<span class="say">${D.bekleyen.length}</span>` : '';
    h += `<button data-b="${k}" class="${D.bolum === k ? 'on' : ''}"${D.bolum === k ? ' aria-current="page"' : ''}>${ic(ikon)}${esc(ad)}${say}</button>`;
  }
  n.innerHTML = h;
  n.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/* ---------- canlı veriler ---------- */
function genelDinle() {
  dinle('loc', () => api.watchQuery('driverLocs', [['online', '==', true]], {}, l => { D.loclar = l; guncelle('ozet', 'canli'); }));
  dinle('aktif', () => api.watchQuery('trips', [['aktif', '==', true]], { orderBy: 'guncelleme', desc: true, limit: 300 }, l => { D.aktifler = l; guncelle('ozet', 'canli', 'yolculuk'); }));
  dinle('bekleyen', () => api.watchQuery('drivers', [['durum', '==', 'inceleme']], { orderBy: 'basvuruZaman', desc: true, limit: 200 }, l => { D.bekleyen = l; navCiz(); guncelle('ozet', 'basvuru'); }));
  dinle('sorunlu', () => api.watchQuery('payments', [['durum', '==', 'inceleme']], { limit: 50 }, l => { D.sorunlu = l; guncelle('ozet', 'odeme'); }));
  gunDinle();
}
function gunDinle() {
  D.gun = gunBasi();
  dinle('bugun', () => api.watchQuery('trips', [['durum', '==', 'tamamlandi'], ['bitis', '>=', D.gun]], { orderBy: 'bitis', desc: true, limit: 2000 }, l => { D.bugun = l; guncelle('ozet'); }));
  dinle('hafta', () => api.watchQuery('payments', [['durum', '==', 'basarili'], ['guncelleme', '>=', D.gun - 6 * 864e5]], { orderBy: 'guncelleme', desc: true, limit: 2000 }, l => { D.hafta = l; guncelle('ozet', 'odeme'); }));
}
setInterval(() => { if (D.kul?.admin && gunBasi() !== D.gun) gunDinle(); }, 60000);

function guncelle(...bolumler) {
  if (!bolumler.includes(D.bolum) || cizZaman) return;
  cizZaman = setTimeout(() => { cizZaman = null; bolumCiz(); }, 150);
}

/* ---------- bölüm yönetimi ---------- */
async function bolumAc(ad) {
  if (!BOLUM[ad]) ad = 'ozet';
  if (ad === D.bolum) return;
  if (D.degisti && !(await onayla('Kaydedilmemiş değişiklik var', 'Bu sayfadan çıkarsan yaptığın değişiklikler kaybolur.', { evet: 'Çık', hayir: 'Kal', tehlike: true }))) {
    history.replaceState(null, '', '#' + D.bolum); return;
  }
  birak('b:');
  D.bolum = ad; D.degisti = false; D.liste = []; D.listeYuk = false; harita = null; D.canliSigdi = false;
  if (location.hash.slice(1) !== ad) history.replaceState(null, '', '#' + ad);
  if (AYAR.has(ad)) D.taslak = kopya(D.cfg);
  navCiz();
  $('#ana').scrollTop = 0;
  $('#ic').innerHTML = '';
  BOLUM[ad].kur($('#ic'));
  bolumCiz();
}
function bolumCiz(ayarDahil = false) {
  const b = BOLUM[D.bolum];
  if (!b) return;
  if (AYAR.has(D.bolum)) { if (ayarDahil) { $('#ic').innerHTML = ''; b.kur($('#ic')); } cubukGuncelle(); return; }
  b.ciz?.();
}
const baslik = (h, ek = '') => `<div class="bas"><h1 class="h">${esc(h)}</h1>${ek}</div>`;
const chips = (ad, secenekler) => `<div class="chips" role="tablist" data-chips="${ad}">${secenekler.map(([k, m, say]) => `<button role="tab" data-chip="${k}" class="${(D.filtre[ad] ?? secenekler[0][0]) === k ? 'on' : ''}" aria-selected="${(D.filtre[ad] ?? secenekler[0][0]) === k}">${esc(m)}${say ? `<span class="say">${say}</span>` : ''}</button>`).join('')}</div>`;
const filtre = (ad, ilk) => D.filtre[ad] ?? ilk;

function tikla(e) {
  const t = e.target.closest('[data-trip],[data-surucu],[data-yolcu],[data-git],[data-chip],[data-acik]');
  if (!t) return;
  if (t.dataset.trip) tripDetay(t.dataset.trip);
  else if (t.dataset.surucu) surucuDetay(t.dataset.surucu);
  else if (t.dataset.yolcu) yolcuDetay(t.dataset.yolcu);
  else if (t.dataset.git) { location.hash = t.dataset.git; }
  else if (t.dataset.chip) {
    const g = t.closest('[data-chips]').dataset.chips;
    D.filtre[g] = t.dataset.chip;
    $$('[data-chip]', t.parentElement).forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-selected', b === t); });
    BOLUM[D.bolum].filtreDegisti?.();
    bolumCiz();
  } else if (t.dataset.acik) {
    koy(D.taslak, t.dataset.acik, !al(D.taslak, t.dataset.acik));
    t.classList.toggle('on'); t.setAttribute('aria-checked', t.classList.contains('on'));
    D.degisti = true; cubukGuncelle(); BOLUM[D.bolum].onizle?.();
  }
}

/* ---------- satırlar ---------- */
function tripSatir(t) {
  onbellek.set('t' + t.id, t);
  const kim = [t.yolcuAd || 'Yolcu', t.surucu ? `${t.surucu.ad} · ${t.surucu.arac?.plaka || ''}` : ''].filter(Boolean).join(' → ');
  return `<button class="row tik" data-trip="${esc(t.id)}">
    <span class="ic">${ic(tripIkon(t))}</span>
    <span class="grow"><span class="t1 tek">${esc(t.alis?.adres || 'Alış')} → ${esc(t.varis?.adres || 'Varış')}</span>
    <span class="t2 tek">${esc(sinifAdi(t))} · ${esc(kim)} · ${esc(tarihSaat(t.guncelleme || t.olusturma))}</span></span>
    <span class="r"><span class="t1">${TL(t.teklif)}</span>${durumPill(t.durum)}</span>
  </button>`;
}
function surucuSatir(d) {
  onbellek.set('d' + d.id, d);
  const a = d.arac || {};
  const paket = d.durum === 'onayli' ? (paketVar(d) ? `<span class="pill yes">${esc(kalanSure(d.paketBitis - Date.now()))}</span>` : '<span class="pill red">Paket yok</span>') : `<span class="t3">${esc(tarihSaat(d.basvuruZaman))}</span>`;
  return `<button class="row tik" data-surucu="${esc(d.id)}">
    <span class="av k">${esc(ini(ad2(d) || '?'))}</span>
    <span class="grow"><span class="t1 tek">${d.online && d.durum === 'onayli' ? '<span class="cevrim" title="Çevrimiçi"></span> ' : ''}${esc(ad2(d) || 'İsimsiz')}</span>
    <span class="t2 tek">${esc(ARAC_TIP[a.tip] || '')} · ${esc([a.marka, a.model, a.renk].filter(Boolean).join(' '))}${d.durum === 'onayli' ? ` · ★ ${f1(puanOrt(d))} · ${d.yolculukSayisi || 0} yolculuk` : ''}</span></span>
    <span class="r">${a.plaka ? `<span class="plate">${esc(a.plaka)}</span>` : ''}${paket}</span>
  </button>`;
}
function yolcuSatir(u) {
  onbellek.set('u' + u.id, u);
  return `<button class="row tik" data-yolcu="${esc(u.id)}">
    <span class="av k">${esc(ini(ad2(u) || '?'))}</span>
    <span class="grow"><span class="t1 tek">${esc(ad2(u) || 'İsimsiz')}</span><span class="t2 tek">${esc(telGoster(u.tel))} · ${u.yolculukSayisi || 0} yolculuk · ★ ${f1(puanOrt(u))}</span></span>
    <span class="r t3">${esc(tarihSaat(u.olusturma))}</span>
  </button>`;
}
function odemeSatir(o) {
  const [ikon, yontem] = YONTEM[o.yontem] || ['credit-card', o.yontem || ''];
  let [renk, durum] = ODEME_DURUM[o.durum] || ['', o.durum];
  if (o.durum === 'bekliyor' && Date.now() - o.olusturma > 30 * 60000) { renk = ''; durum = 'Yarım kaldı'; }
  return `<button class="row tik" data-surucu="${esc(o.uid)}">
    <span class="ic">${ic(ikon)}</span>
    <span class="grow"><span class="t1 tek">${esc(o.surucuAd || 'Sürücü')}</span><span class="t2 tek">${esc(o.paketAd || '')} paket · ${esc(yontem)} · ${esc(tarihSaat(o.guncelleme || o.olusturma))}${o.hataMesaji ? ' · ' + esc(o.hataMesaji) : ''}</span></span>
    <span class="r"><span class="t1">${TL(o.fiyat)}</span><span class="pill ${renk}">${esc(durum)}</span></span>
  </button>`;
}

/* ================= BÖLÜMLER ================= */
const BOLUM = {};

/* ---------- Özet ---------- */
BOLUM.ozet = {
  kur(k) {
    k.innerHTML = `${baslik('Özet', `<span class="t2">${esc(new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }))}</span>`)}
      <div class="kutular" id="kutular"></div><div id="dikkat"></div>
      <div class="iki">
        <div class="panel"><div class="h2">Bugün hizmetlere göre</div><div id="dagilim"></div></div>
        <div class="panel"><div class="h2">Devam eden yolculuklar <button class="btn3" data-git="canli">Haritada gör ${ic('chevron-right')}</button></div><div id="sonaktif"></div></div>
      </div>`;
  },
  ciz() {
    const musait = D.loclar.filter(l => !l.mesgul).length;
    const aktif = D.aktifler.filter(t => AKTIF_DURUMLAR.includes(t.durum));
    const arayan = aktif.filter(t => t.durum === 'araniyor');
    const ciro = D.bugun.reduce((a, t) => a + (t.teklif || 0), 0);
    const haftaGelir = D.hafta.reduce((a, o) => a + (o.fiyat || 0), 0);
    const kutu = (git, ikon, b, deger, alt, vurgu = false) => `<button class="kutu${vurgu ? ' vurgu' : ''}" data-git="${git}"><div class="k1">${ic(ikon)}${esc(b)}</div><div class="k2">${deger}</div><div class="k3">${esc(alt)}</div></button>`;
    $('#kutular').innerHTML =
      kutu('canli', 'steering-wheel', 'Çevrimiçi sürücü', D.loclar.length, `${musait} müsait · ${D.loclar.length - musait} yolculukta`) +
      kutu('canli', 'route', 'Devam eden', aktif.length, `${arayan.length} yolculuk sürücü arıyor`) +
      kutu('yolculuk', 'circle-check', 'Bugün tamamlanan', D.bugun.length, `${TL(ciro)} yolculuk tutarı`) +
      kutu('basvuru', 'id-badge-2', 'Bekleyen başvuru', D.bekleyen.length, D.bekleyen.length ? 'İncelemeni bekliyor' : 'Hepsi incelendi', D.bekleyen.length > 0) +
      kutu('odeme', 'wallet', 'Paket geliri · 7 gün', TL(haftaGelir), `${D.hafta.filter(o => o.fiyat > 0).length} paket satıldı`);
    const now = Date.now(), uyari = [];
    const uzun = arayan.filter(t => now - (t.olusturma || now) > 5 * 60000);
    if (uzun.length) uyari.push(['canli', `${uzun.length} yolculuk 5 dakikadan uzun süredir sürücü arıyor. Bölgede sürücü az olabilir.`]);
    const takili = aktif.filter(t => t.durum !== 'araniyor' && now - (t.guncelleme || now) > 90 * 60000);
    if (takili.length) uyari.push(['yolculuk', `${takili.length} yolculuk 1,5 saattir güncellenmedi. Kontrol edip gerekirse kapat.`]);
    if (D.sorunlu.length) uyari.push(['odeme', `${D.sorunlu.length} ödemede tutar uyuşmuyor. iyzico panelinden kontrol et.`]);
    if (!D.loclar.length) uyari.push(['surucu', 'Şu an çevrimiçi sürücü yok.']);
    $('#dikkat').innerHTML = uyari.map(([g, m]) => `<button class="uyari" style="width:100%;text-align:left" data-git="${g}">${ic('alert-triangle')}<span class="grow">${esc(m)}</span>${ic('chevron-right')}</button>`).join('');
    const say = {};
    for (const t of D.bugun) { const k = t.tip === 'kurye' ? 'kurye' : t.sinif; say[k] = (say[k] || 0) + 1; }
    const anahtar = [...Object.keys(D.cfg.sinif), 'kurye'];
    const mx = Math.max(1, ...anahtar.map(k => say[k] || 0));
    const oranlar = D.bugun.filter(t => t.onerilen).map(t => t.teklif / t.onerilen);
    const ortOran = oranlar.length ? Math.round((oranlar.reduce((a, b) => a + b, 0) / oranlar.length) * 100) : null;
    const ortKm = D.bugun.length ? D.bugun.reduce((a, t) => a + (t.mesafeKm || 0), 0) / D.bugun.length : 0;
    $('#dagilim').innerHTML = (D.bugun.length ? anahtar.map(k => `<div class="cubuk"><span class="tek">${esc(k === 'kurye' ? 'Kurye' : D.cfg.sinif[k]?.ad || k)}</span><span class="c"><span style="width:${((say[k] || 0) / mx) * 100}%"></span></span><span class="n">${say[k] || 0}</span></div>`).join('')
      + `<p class="note">Yolcular ortalama önerilen fiyatın %${ortOran ?? '-'} kadarını teklif ediyor · ortalama mesafe ${f1(ortKm)} km</p>` : bosListe('chart-bar', 'Bugün henüz tamamlanan yolculuk yok.'));
    $('#sonaktif').innerHTML = aktif.length ? aktif.slice(0, 6).map(tripSatir).join('') : bosListe('route', 'Şu an devam eden yolculuk yok.');
  }
};

/* ---------- Canlı harita ---------- */
const isaretDurum = new Map();
BOLUM.canli = {
  kur(k) {
    k.innerHTML = `${baslik('Canlı harita', '<span class="t2" id="csay"></span>')}
      <div class="canli">
        <div class="hkutu"><div class="map" id="hmap"></div><div class="lejant"><span><b style="background:#00E05A"></b>Müsait sürücü</span><span><b style="background:#FFB020"></b>Yolculukta</span><span><b style="background:var(--route);border:2px solid var(--rcase)"></b>Sürücü bekleyen</span></div></div>
        <div class="panel yanliste"><div id="cf"></div><div id="cl" class="mt2"></div></div>
      </div>`;
    isaretDurum.clear();
    const s = D.cfg.sehirler.find(x => x.acik) || D.cfg.sehirler[0] || DEFAULT_CONFIG.sehirler[0];
    haritaOlustur($('#hmap'), { merkez: { lat: s.lat, lng: s.lng }, zoom: 13 }).then(h => {
      if (D.bolum !== 'canli' || !document.body.contains($('#hmap'))) return;
      harita = h; BOLUM.canli.ciz();
    });
  },
  ciz() {
    const aktif = D.aktifler.filter(t => AKTIF_DURUMLAR.includes(t.durum));
    const gr = { tumu: aktif, araniyor: aktif.filter(t => t.durum === 'araniyor'), yolda: aktif.filter(t => ['yolda', 'geldi'].includes(t.durum)), yolculukta: aktif.filter(t => ['yolculukta', 'odeme'].includes(t.durum)) };
    const f = filtre('canli', 'tumu');
    $('#cf').innerHTML = chips('canli', [['tumu', 'Tümü', gr.tumu.length], ['araniyor', 'Arıyor', gr.araniyor.length], ['yolda', 'Yolda', gr.yolda.length], ['yolculukta', 'Yolculukta', gr.yolculukta.length]]);
    $('#cl').innerHTML = gr[f].length ? gr[f].map(tripSatir).join('') : bosListe('route', 'Bu grupta yolculuk yok.');
    $('#csay').textContent = `${D.loclar.length} çevrimiçi sürücü · ${aktif.length} devam eden yolculuk`;
    if (!harita) return;
    const gorulen = new Set();
    for (const l of D.loclar) {
      if (typeof l.lat !== 'number') continue;
      const id = 'd:' + l.id; gorulen.add(id);
      const sinif = l.aracTip === 'taksi' ? 'taksi' : l.aracTip === 'motosiklet' ? 'moto' : 'eko';
      const durum = (l.mesgul ? 'm' : 'b') + sinif;
      if (isaretDurum.get(id) !== durum) { harita.isaretSil(id); isaretDurum.set(id, durum); }
      harita.isaret(id, { lat: l.lat, lng: l.lng }, { tur: 'arac', sinif, renk: l.mesgul ? '#FFB020' : '#00E05A', yon: l.yon || 0 });
    }
    for (const t of gr.araniyor) { const id = 't:' + t.id; gorulen.add(id); harita.isaret(id, t.alis, { tur: 'alis' }); }
    for (const id of harita.isaretler()) if (/^[dt]:/.test(id) && !gorulen.has(id)) { harita.isaretSil(id); isaretDurum.delete(id); }
    if (!D.canliSigdi) {
      const n = [...D.loclar.filter(l => typeof l.lat === 'number'), ...gr.araniyor.map(t => t.alis)];
      if (n.length) { harita.sigdir(n, { ust: 50, alt: 30, sol: 30, sag: 30 }); D.canliSigdi = true; }
    }
  }
};
function haritadaGoster(t) {
  if (!harita) return;
  ['s:r', 's:a', 's:b'].forEach(id => { harita.rotaSil?.(id); harita.isaretSil(id); });
  const yol = yolAl(t);
  harita.rota('s:r', yol?.length ? yol : [t.alis, t.varis]);
  harita.isaret('s:a', t.alis, { tur: 'alis' });
  harita.isaret('s:b', t.varis, { tur: 'varis' });
  const l = t.surucuId && D.loclar.find(x => x.id === t.surucuId);
  harita.sigdir([t.alis, t.varis, l && { lat: l.lat, lng: l.lng }], { ust: 60, alt: 40, sol: 40, sag: 40 });
  $('#hmap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- Yolculuklar ---------- */
BOLUM.yolculuk = {
  kur(k) {
    k.innerHTML = `${baslik('Yolculuklar', '<span class="t2" id="ytop"></span>')}
      <div class="arama"><input class="inp" id="yara" type="search" placeholder="Adres, yolcu, sürücü ya da plaka ara" value="${esc(D.arama.yolculuk || '')}"></div>
      <div id="ych"></div><div class="panel mt" id="yl"></div>`;
    $('#yara').oninput = e => { D.arama.yolculuk = e.target.value; BOLUM.yolculuk.ciz(); };
    BOLUM.yolculuk.filtreDegisti();
  },
  filtreDegisti() {
    const f = filtre('yolculuk', 'aktif');
    birak('b:');
    D.liste = []; D.listeYuk = f !== 'aktif';
    if (f === 'aktif') return;
    const sorgu = f === 'tumu' ? [[], { orderBy: 'olusturma', desc: true, limit: 150 }] : [[['durum', '==', f]], { orderBy: 'guncelleme', desc: true, limit: 150 }];
    dinle('b:yol', () => api.watchQuery('trips', sorgu[0], sorgu[1], l => { D.liste = l; D.listeYuk = false; if (D.bolum === 'yolculuk') BOLUM.yolculuk.ciz(); }));
  },
  ciz() {
    const f = filtre('yolculuk', 'aktif');
    const aktifSay = D.aktifler.filter(t => AKTIF_DURUMLAR.includes(t.durum)).length;
    $('#ych').innerHTML = chips('yolculuk', [['aktif', 'Devam eden', aktifSay], ['tumu', 'Son talepler'], ['tamamlandi', 'Tamamlanan'], ['iptal', 'İptal'], ['bulunamadi', 'Bulunamadı'], ['planli', 'Planlı']]);
    if (D.listeYuk) { $('#yl').innerHTML = yukleniyor(); return; }
    let l = f === 'aktif' ? D.aktifler.filter(t => AKTIF_DURUMLAR.includes(t.durum)) : D.liste;
    const q = kucuk(D.arama.yolculuk).trim();
    if (q) l = l.filter(t => kucuk([t.alis?.adres, t.varis?.adres, t.yolcuAd, t.surucu?.ad, t.surucu?.arac?.plaka, t.id].join(' ')).includes(q));
    $('#ytop').textContent = `${l.length} yolculuk${f === 'tamamlandi' ? ' · ' + TL(l.reduce((a, t) => a + (t.teklif || 0), 0)) : ''}`;
    $('#yl').innerHTML = l.length ? l.map(tripSatir).join('') : bosListe('route', q ? 'Aramana uyan yolculuk yok.' : 'Bu grupta yolculuk yok.');
  }
};

/* ---------- Başvurular ---------- */
BOLUM.basvuru = {
  kur(k) {
    k.innerHTML = `${baslik('Başvurular')}<div id="bch"></div><div class="panel mt" id="bl"></div>`;
    BOLUM.basvuru.filtreDegisti();
  },
  filtreDegisti() {
    const f = filtre('basvuru', 'inceleme');
    birak('b:'); D.liste = []; D.listeYuk = f !== 'inceleme';
    if (f === 'inceleme') return;
    dinle('b:bas', () => api.watchQuery('drivers', [['durum', '==', f]], { orderBy: 'basvuruZaman', desc: true, limit: 150 }, l => { D.liste = l; D.listeYuk = false; if (D.bolum === 'basvuru') BOLUM.basvuru.ciz(); }));
  },
  ciz() {
    const f = filtre('basvuru', 'inceleme');
    $('#bch').innerHTML = chips('basvuru', [['inceleme', 'Bekleyen', D.bekleyen.length], ['eksik', 'Eksik istenen'], ['reddedildi', 'Reddedilen / durdurulan']]);
    if (D.listeYuk) { $('#bl').innerHTML = yukleniyor(); return; }
    const l = f === 'inceleme' ? D.bekleyen : D.liste;
    $('#bl').innerHTML = l.length ? l.map(surucuSatir).join('') : bosListe('id-badge-2', f === 'inceleme' ? 'Bekleyen başvuru yok.' : 'Bu grupta kimse yok.');
  }
};

/* ---------- Sürücüler ---------- */
BOLUM.surucu = {
  kur(k) {
    k.innerHTML = `${baslik('Sürücüler', '<span class="t2" id="ssay"></span>')}
      <div class="arama"><input class="inp" id="sara" type="search" placeholder="Ad, telefon ya da plaka ara" value="${esc(D.arama.surucu || '')}"></div>
      <div id="sch"></div><div class="panel mt" id="sl">${yukleniyor()}</div>`;
    $('#sara').oninput = e => { D.arama.surucu = e.target.value; BOLUM.surucu.ciz(); };
    D.listeYuk = true;
    dinle('b:sur', () => api.watchQuery('drivers', [['durum', '==', 'onayli']], { limit: 2000 }, l => { D.liste = l; D.listeYuk = false; guncelle('surucu'); }));
  },
  ciz() {
    const l0 = D.liste;
    const gr = { tumu: l0, online: l0.filter(d => d.online), paketli: l0.filter(paketVar), paketsiz: l0.filter(d => !paketVar(d)) };
    $('#sch').innerHTML = chips('surucu', [['tumu', 'Tümü', l0.length], ['online', 'Çevrimiçi', gr.online.length], ['paketli', 'Paketi var', gr.paketli.length], ['paketsiz', 'Paketi yok', gr.paketsiz.length]]);
    if (D.listeYuk) return;
    let l = gr[filtre('surucu', 'tumu')];
    const q = kucuk(D.arama.surucu).trim(), qt = q.replace(/\D/g, '');
    if (q) l = l.filter(d => kucuk([ad2(d), d.arac?.plaka, d.arac?.marka, d.arac?.model].join(' ')).includes(q) || (qt.length >= 3 && String(d.tel || '').includes(qt.replace(/^0/, ''))));
    l = [...l].sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || ad2(a).localeCompare(ad2(b), 'tr'));
    $('#ssay').textContent = `${l0.length} onaylı sürücü`;
    $('#sl').innerHTML = l.length ? l.map(surucuSatir).join('') : bosListe('steering-wheel', q ? 'Aramana uyan sürücü yok.' : 'Bu grupta sürücü yok.');
  }
};

/* ---------- Yolcular ---------- */
BOLUM.yolcu = {
  kur(k) {
    k.innerHTML = `${baslik('Yolcular', '<span class="t2">Son kayıt olan 200 yolcu</span>')}
      <div class="arama"><input class="inp" id="uara" type="search" placeholder="Ad ya da telefon numarası ara" value="${esc(D.arama.yolcu || '')}"></div>
      <div class="panel" id="ul">${yukleniyor()}</div>`;
    let zaman;
    $('#uara').oninput = e => { D.arama.yolcu = e.target.value; BOLUM.yolcu.ciz(); clearTimeout(zaman); zaman = setTimeout(BOLUM.yolcu.telAra, 400); };
    D.listeYuk = true; D.telSonuc = null;
    dinle('b:yol', () => api.watchQuery('users', [], { orderBy: 'olusturma', desc: true, limit: 200 }, l => { D.liste = l; D.listeYuk = false; guncelle('yolcu'); }));
  },
  async telAra() {
    const t = normTel(D.arama.yolcu || '');
    D.telSonuc = null;
    if (t && !D.liste.some(u => u.tel === t)) { D.telSonuc = await api.getQuery('users', [['tel', '==', t]], { limit: 1 }); if (D.bolum === 'yolcu') BOLUM.yolcu.ciz(); }
  },
  ciz() {
    if (D.listeYuk) return;
    const q = kucuk(D.arama.yolcu).trim(), qt = q.replace(/\D/g, '').replace(/^0/, '');
    let l = D.liste;
    if (q) l = l.filter(u => kucuk(ad2(u)).includes(q) || (qt.length >= 3 && String(u.tel || '').includes(qt)));
    if (D.telSonuc?.length) l = [...D.telSonuc, ...l.filter(u => u.id !== D.telSonuc[0].id)];
    $('#ul').innerHTML = l.length ? l.map(yolcuSatir).join('') : bosListe('users', q ? 'Bu aramaya uyan yolcu yok. Telefonla ararken numaranın tamamını yaz.' : 'Henüz yolcu yok.');
  }
};

/* ---------- Ödemeler ---------- */
BOLUM.odeme = {
  kur(k) {
    k.innerHTML = `${baslik('Ödemeler')}<div class="kutular" id="okut"></div><div id="ouy"></div><div id="och"></div><div class="panel mt" id="ol">${yukleniyor()}</div>`;
    D.listeYuk = true;
    dinle('b:ode', () => api.watchQuery('payments', [], { orderBy: 'olusturma', desc: true, limit: 200 }, l => { D.liste = l; D.listeYuk = false; guncelle('odeme'); }));
  },
  ciz() {
    const satis = D.hafta.filter(o => o.fiyat > 0);
    const bugun = satis.filter(o => (o.guncelleme || o.olusturma) >= D.gun);
    const kutu = (ikon, b, v, alt) => `<div class="kutu"><div class="k1">${ic(ikon)}${esc(b)}</div><div class="k2">${v}</div><div class="k3">${esc(alt)}</div></div>`;
    $('#okut').innerHTML = kutu('wallet', 'Bugün', TL(bugun.reduce((a, o) => a + o.fiyat, 0)), `${bugun.length} paket`) +
      kutu('calendar', 'Son 7 gün', TL(satis.reduce((a, o) => a + o.fiyat, 0)), `${satis.length} paket`) +
      kutu('gift', 'Hediye edilen · 7 gün', D.hafta.filter(o => !o.fiyat).length, 'Ücretsiz tanımlanan paket');
    $('#ouy').innerHTML = D.sorunlu.length ? `<div class="uyari">${ic('alert-triangle')}<span>${D.sorunlu.length} ödemede tutar uyuşmadı, paket tanımlanmadı. iyzico panelinden kontrol et. Ödeme alındıysa sürücüye Sürücüler bölümünden paketi elle tanımla.</span></div>` : '';
    const l0 = D.liste;
    const gr = { tumu: l0, basarili: l0.filter(o => o.durum === 'basarili'), bekliyor: l0.filter(o => o.durum === 'bekliyor'), sorunlu: l0.filter(o => ['inceleme', 'basarisiz'].includes(o.durum)) };
    $('#och').innerHTML = chips('odeme', [['tumu', 'Tümü'], ['basarili', 'Başarılı'], ['bekliyor', 'Bekleyen'], ['sorunlu', 'Sorunlu', gr.sorunlu.length]]);
    if (D.listeYuk) return;
    const l = gr[filtre('odeme', 'tumu')];
    $('#ol').innerHTML = l.length ? l.map(odemeSatir).join('') : bosListe('credit-card', 'Bu grupta ödeme yok.');
  }
};

/* ---------- Ayarlar: ortak form ---------- */
const sayiAlan = (yol, etiket, ek = {}) => `<label class="fld"><span>${esc(etiket)}</span><input class="inp" type="number" inputmode="decimal" step="${ek.adim ?? 1}" min="${ek.min ?? 0}"${ek.max != null ? ` max="${ek.max}"` : ''} data-yol="${yol}" value="${esc(al(D.taslak, yol) ?? '')}"></label>`;
const metinAlan = (yol, etiket, ek = {}) => `<label class="fld"><span>${esc(etiket)}</span><input class="inp" type="${ek.tip || 'text'}" data-yol="${yol}" data-metin="1" maxlength="${ek.max || 80}" value="${esc(al(D.taslak, yol) ?? '')}" placeholder="${esc(ek.yer || '')}"></label>`;
const acKapa = (yol, etiket) => `<button type="button" class="tg${al(D.taslak, yol) ? ' on' : ''}" role="switch" aria-checked="${!!al(D.taslak, yol)}" aria-label="${esc(etiket)}" data-acik="${yol}"><span></span></button>`;
const kaydetCubuk = () => `<div class="kaydet-cubuk" id="kc"><span class="t2" id="kcm"></span><button class="btn2 sm" id="geri">${ic('arrow-back-up')}Geri al</button><button class="btn sm" id="kaydet">${ic('device-floppy')}Kaydet</button></div><p class="err" id="kce"></p>`;
function ayarGirdi(e) {
  const i = e.target.closest('[data-yol]');
  if (!i || !D.taslak) return;
  const v = i.dataset.metin ? i.value : i.value === '' ? null : Number(i.value);
  koy(D.taslak, i.dataset.yol, v);
  D.degisti = true; cubukGuncelle(); BOLUM[D.bolum].onizle?.();
}
function cubukGuncelle() {
  const m = $('#kcm');
  if (!m) return;
  m.textContent = D.degisti ? 'Kaydedilmemiş değişiklik var' : 'Tüm değişiklikler kayıtlı';
  $('#geri').disabled = !D.degisti; $('#kaydet').disabled = !D.degisti;
  $('#kaydet').classList.toggle('dim', !D.degisti);
  if (!$('#kaydet').onclick) {
    $('#kaydet').onclick = e => isle(e.currentTarget, async () => {
      const h = dogrula(D.taslak);
      if (h) throw new Error(h);
      await api.saveConfig(D.taslak);
      D.degisti = false; cubukGuncelle(); toast('Ayarlar kaydedildi');
    }, { hataYeri: $('#kce') });
    $('#geri').onclick = () => { D.taslak = kopya(D.cfg); D.degisti = false; bolumCiz(true); };
  }
}
function dogrula(c) {
  const sayi = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  for (const [k, s] of Object.entries(c.sinif)) {
    if (!sayi(s.acilis, 0, 5000) || !sayi(s.km, 0, 1000) || !sayi(s.dk, 0, 500)) return `${s.ad || k}: ücretleri 0 ya da daha büyük bir sayı olarak gir.`;
    if (!sayi(s.kisi, 1, 8)) return `${s.ad || k}: koltuk sayısı 1 ile 8 arasında olmalı.`;
    if (s.taksimetre && (!sayi(s.indiBindi, 0, 5000) || !sayi(s.bekleme, 0, 500))) return `${s.ad || k}: indi-bindi ve bekleme ücretini kontrol et.`;
  }
  if (!sayi(c.kurye.acilis, 0, 5000) || !sayi(c.kurye.km, 0, 1000) || Object.values(c.kurye.boy).some(v => !sayi(v, 0, 5000))) return 'Kurye ücretlerini kontrol et.';
  if (!sayi(c.minOran, 30, 100)) return 'En düşük teklif önerilen fiyatın %30 ile %100 arasında olmalı.';
  if (!sayi(c.maxOran, 100, 500)) return 'En yüksek teklif önerilen fiyatın %100 ile %500 arasında olmalı.';
  if (!sayi(c.aramaYaricapKm, 1, 50)) return 'Arama yarıçapı 1 ile 50 km arasında olmalı.';
  if (!sayi(c.aramaSuresiDk, 1, 60)) return 'Arama süresi 1 ile 60 dakika arasında olmalı.';
  if (!sayi(c.haberVerSuresiDk, 5, 240)) return '"Bulunca haber ver" süresi 5 ile 240 dakika arasında olmalı.';
  for (const [k, p] of Object.entries(c.paket)) {
    if (!String(p.ad || '').trim()) return 'Paket adı boş olamaz.';
    if (!sayi(p.fiyat, 1, 100000)) return `${p.ad || k} paketinin fiyatı en az 1 ₺ olmalı.`;
    if (p.taksiFiyat != null && p.taksiFiyat !== '' && !sayi(p.taksiFiyat, 0, 100000)) return `${p.ad || k} paketinin taksi fiyatını kontrol et (0 = normal fiyat).`;
    if (!sayi(p.gun, 1, 365) || !Number.isInteger(p.gun)) return `${p.ad || k} paketinin süresi 1 ile 365 gün arasında tam sayı olmalı.`;
  }
  if (!sayi(c.davet?.yeniGun, 0, 30) || !Number.isInteger(c.davet.yeniGun) || !sayi(c.davet?.davetciGun, 0, 30) || !Number.isInteger(c.davet.davetciGun)) return 'Davet ödülü günleri 0 ile 30 arasında tam sayı olmalı.';
  if (c.kampanya?.acik && !String(c.kampanya.metin || '').trim()) return 'Kampanya şeridi açıkken şerit yazısı boş olamaz.';
  if (!c.sehirler.length) return 'En az bir şehir olmalı.';
  for (const s of c.sehirler) {
    if (!String(s.ad || '').trim()) return 'Şehir adı boş olamaz.';
    if (!sayi(s.lat, 35, 43) || !sayi(s.lng, 25, 45)) return `${s.ad}: konum Türkiye sınırları içinde olmalı (enlem 35–43, boylam 25–45).`;
    if (!sayi(s.yaricap, 1, 200)) return `${s.ad}: hizmet yarıçapı 1 ile 200 km arasında olmalı.`;
  }
  const e = String(c.destek?.eposta || '').trim();
  if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return 'Destek e-posta adresini kontrol et.';
  const t = String(c.destek?.tel || '').trim();
  if (t && !/^[0-9 +()-]{7,20}$/.test(t)) return 'Destek telefonunu kontrol et.';
  return null;
}

/* ---------- Fiyatlar ---------- */
BOLUM.fiyat = {
  kur(k) {
    const c = D.taslak;
    k.innerHTML = `${baslik('Fiyatlar')}
      <p class="t2" style="margin:-6px 0 16px">Önerilen fiyat = açılış + km × km ücreti + dakika × dakika ücreti. 5 ₺’ye yuvarlanır. Yolcu bu fiyatı sınırlar içinde değiştirip teklif verir, sürücü kabul eder. Taksi bundan ayrıdır: taksimetreyle çalışır.</p>
      ${Object.entries(c.sinif).map(([key, s]) => `<div class="panel"><div class="kart-baslik"><span class="ic">${ic(ARAC_IKON[key] || 'car')}</span><span class="t1">${esc(s.ad)}<span class="t3" style="display:block;font-weight:500">${esc(s.aciklama || '')}</span></span>${acKapa(`sinif.${key}.acik`, `${s.ad} açık`)}</div>
        ${s.taksimetre ? `<p class="t2" style="margin:0 0 10px">Taksi pazarlıkla değil belediyenin (UKOME) taksimetre tarifesiyle ücretlendirilir. Yolcuya tahmini aralık gösterilir, yolculuk sonunda sürücü taksimetre tutarını girer. Tarife değişince buradan güncelle.</p>
        <div class="form-izgara">${sayiAlan(`sinif.${key}.acilis`, 'Açılış ₺')}${sayiAlan(`sinif.${key}.km`, 'Km başına ₺', { adim: 0.5 })}${sayiAlan(`sinif.${key}.indiBindi`, 'İndi-bindi (en az) ₺')}${sayiAlan(`sinif.${key}.bekleme`, 'Bekleme dk ₺', { adim: 0.5 })}${sayiAlan(`sinif.${key}.kisi`, 'Koltuk', { min: 1, max: 8 })}</div></div>`
        : `<div class="form-izgara">${sayiAlan(`sinif.${key}.acilis`, 'Açılış ₺')}${sayiAlan(`sinif.${key}.km`, 'Km başına ₺', { adim: 0.5 })}${sayiAlan(`sinif.${key}.dk`, 'Dakika başına ₺', { adim: 0.5 })}${sayiAlan(`sinif.${key}.kisi`, 'Koltuk', { min: 1, max: 8 })}</div></div>`}`).join('')}
      <div class="panel"><div class="kart-baslik"><span class="ic">${ic('package')}</span><span class="t1">Kurye<span class="t3" style="display:block;font-weight:500">Şehir içi gönderi. Paket boyutuna göre ek ücret eklenir.</span></span>${acKapa('kurye.acik', 'Kurye açık')}</div>
        <div class="form-izgara">${sayiAlan('kurye.acilis', 'Açılış ₺')}${sayiAlan('kurye.km', 'Km başına ₺', { adim: 0.5 })}${Object.keys(c.kurye.boy).map(b => sayiAlan(`kurye.boy.${b}`, `${BOYLAR[b]?.ad || b} ek ₺`)).join('')}</div></div>
      <div class="iki">
        <div class="panel"><div class="h2">Teklif sınırları</div><p class="t2">Yolcunun teklifi, önerilen fiyatın bu yüzdeleri arasında olabilir.</p><div class="form-izgara">${sayiAlan('minOran', 'En düşük %', { min: 30, max: 100 })}${sayiAlan('maxOran', 'En yüksek %', { min: 100, max: 500 })}</div></div>
        <div class="panel"><div class="h2">Sürücü arama</div><p class="t2">Talep bu yarıçaptaki sürücülere gider, süre dolunca yolcuya "bulunamadı" denir.</p><div class="form-izgara">${sayiAlan('aramaYaricapKm', 'Yarıçap km', { min: 1, max: 50 })}${sayiAlan('aramaSuresiDk', 'Arama süresi dk', { min: 1, max: 60 })}${sayiAlan('haberVerSuresiDk', '"Haber ver" süresi dk', { min: 5, max: 240 })}</div></div>
      </div>
      <div class="panel mt"><div class="h2">Önizleme</div><div class="form-izgara" style="max-width:360px"><label class="fld"><span>Mesafe km</span><input class="inp" id="okm" type="number" min="0.5" step="0.5" value="${D.onizKm ?? 5}"></label><label class="fld"><span>Süre dk</span><input class="inp" id="odk" type="number" min="1" value="${D.onizDk ?? 15}"></label></div><div class="onizle" id="oniz"></div></div>
      ${kaydetCubuk()}`;
    $('#okm').oninput = e => { D.onizKm = Number(e.target.value) || 0; BOLUM.fiyat.onizle(); };
    $('#odk').oninput = e => { D.onizDk = Number(e.target.value) || 0; BOLUM.fiyat.onizle(); };
    BOLUM.fiyat.onizle();
  },
  onizle() {
    const c = D.taslak, km = D.onizKm ?? 5, dk = D.onizDk ?? 15, el = $('#oniz');
    if (!el) return;
    if (dogrula(c)) { el.innerHTML = `<div class="t2">${esc(dogrula(c))}</div>`; return; }
    const kart = (ad, v, kapali) => { const s = sinirlar(c, v); return `<div${kapali ? ' style="opacity:.5"' : ''}><span class="t2">${esc(ad)}${kapali ? ' · kapalı' : ''}</span><b>${TL(v)}</b><span class="t3">Teklif ${TL(s.min)} – ${TL(s.max)}</span></div>`; };
    el.innerHTML = Object.entries(c.sinif).map(([k, s]) => kart(s.ad, oner(c, k, km, dk), !s.acik)).join('') +
      Object.keys(c.kurye.boy).map(b => kart(`Kurye · ${BOYLAR[b]?.ad || b}`, onerKurye(c, b, km), !c.kurye.acik)).join('');
  }
};

/* ---------- Paketler ---------- */
BOLUM.paket = {
  kur(k) {
    k.innerHTML = `${baslik('Paketler ve davet')}
      <p class="t2" style="margin:-6px 0 16px">Sürücüler paket alır, paket süresince komisyonsuz çalışır. Ticari taksi sürücüleri "taksi sürücüsü fiyatı"nı öder (0 yazarsan normal fiyatı öder). Fiyat değişikliği yeni satışlarda geçerli olur, alınmış paketler etkilenmez.</p>
      ${Object.entries(D.taslak.paket).map(([key, p]) => `<div class="panel"><div class="kart-baslik"><span class="ic">${ic('package')}</span><span class="t1">${esc(p.ad)} paket</span>${acKapa(`paket.${key}.acik`, `${p.ad} satışta`)}</div>
        <div class="form-izgara">${metinAlan(`paket.${key}.ad`, 'Paket adı', { max: 20 })}${sayiAlan(`paket.${key}.fiyat`, 'Fiyat ₺', { min: 1 })}${sayiAlan(`paket.${key}.taksiFiyat`, 'Taksi sürücüsü fiyatı ₺', { min: 0 })}${sayiAlan(`paket.${key}.gun`, 'Süre (gün)', { min: 1, max: 365 })}</div></div>`).join('')}
      <div class="panel"><div class="kart-baslik"><span class="ic">${ic('gift')}</span><span class="t1">Davet ödülü<span class="t3" style="display:block;font-weight:500">Davet koduyla başvuran sürücü onaylanınca ücretsiz gün alır. Davet eden sürücüyse o da kazanır. Para çıkmaz, yalnızca paket günü verilir.</span></span>${acKapa('davet.acik', 'Davet ödülü açık')}</div>
        <div class="form-izgara">${sayiAlan('davet.yeniGun', 'Yeni sürücüye gün', { min: 0, max: 30 })}${sayiAlan('davet.davetciGun', 'Davet eden sürücüye gün', { min: 0, max: 30 })}</div></div>
      <div class="panel"><div class="kart-baslik"><span class="ic">${ic('speakerphone')}</span><span class="t1">Kampanya şeridi<span class="t3" style="display:block;font-weight:500">Yolcu ana ekranında aramanın üstünde görünen yeşil şerit. Butonu davet sayfasını açar.</span></span>${acKapa('kampanya.acik', 'Kampanya şeridi açık')}</div>
        <div class="form-izgara">${metinAlan('kampanya.metin', 'Şerit yazısı', { max: 80, yer: 'Taksici tanıdığın var mı? Davet et…' })}${metinAlan('kampanya.buton', 'Buton yazısı', { max: 16, yer: 'Davet et' })}</div></div>
      ${kaydetCubuk()}`;
  }
};

/* ---------- Şehirler ---------- */
const slug = s => kucuk(s).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
BOLUM.sehir = {
  kur(k) {
    k.innerHTML = `${baslik('Şehirler')}
      <p class="t2" style="margin:-6px 0 16px">Yolculuk ve kurye yalnızca açık şehirlerin hizmet alanında çağrılabilir. Alan, merkezden yarıçap kadar uzaklıktır. Konumu Google Haritalar’da şehir merkezine uzun basıp kopyalayabilirsin.</p>
      ${D.taslak.sehirler.map((s, i) => `<div class="panel"><div class="kart-baslik"><span class="ic">${ic('map-pin')}</span><span class="t1">${esc(s.ad)}</span>${acKapa(`sehirler.${i}.acik`, `${s.ad} açık`)}</div>
        <div class="form-izgara">${metinAlan(`sehirler.${i}.ad`, 'Şehir adı', { max: 40 })}${sayiAlan(`sehirler.${i}.lat`, 'Merkez enlem', { adim: 0.0001, min: 35, max: 43 })}${sayiAlan(`sehirler.${i}.lng`, 'Merkez boylam', { adim: 0.0001, min: 25, max: 45 })}${sayiAlan(`sehirler.${i}.yaricap`, 'Yarıçap km', { min: 1, max: 200 })}</div>
        ${D.taslak.sehirler.length > 1 ? `<div class="eylem"><button class="btn3" data-sil="${i}">${ic('trash')}Şehri kaldır</button></div>` : ''}</div>`).join('')}
      <div class="panel"><div class="h2">${ic('map-pin-plus')} Yeni şehir</div>
        <div class="form-izgara"><label class="fld"><span>Şehir adı</span><input class="inp" id="ysad" maxlength="40" placeholder="Örnek: Gaziantep"></label><label class="fld"><span>Merkez enlem</span><input class="inp" id="yslat" type="number" step="0.0001" placeholder="37.0662"></label><label class="fld"><span>Merkez boylam</span><input class="inp" id="yslng" type="number" step="0.0001" placeholder="37.3833"></label><label class="fld"><span>Yarıçap km</span><input class="inp" id="ysr" type="number" value="25"></label></div>
        <p class="err" id="yse"></p><div class="eylem"><button class="btn2" id="ysek">${ic('plus')}Listeye ekle</button></div>
        <p class="note">Yeni şehir kapalı eklenir. Sürücüler başvururken bu şehri seçebilir. Hazır olunca açıp kaydet.</p></div>
      ${kaydetCubuk()}`;
    $('#ysek').onclick = () => {
      const ad = $('#ysad').value.trim(), lat = Number($('#yslat').value), lng = Number($('#yslng').value), r = Number($('#ysr').value);
      const id = slug(ad);
      if (ad.length < 2) { $('#yse').textContent = 'Şehir adını yaz.'; return; }
      if (D.taslak.sehirler.some(s => s.id === id)) { $('#yse').textContent = 'Bu şehir zaten listede.'; return; }
      if (!(lat >= 35 && lat <= 43 && lng >= 25 && lng <= 45)) { $('#yse').textContent = 'Konum Türkiye sınırları içinde olmalı (enlem 35–43, boylam 25–45).'; return; }
      if (!(r >= 1 && r <= 200)) { $('#yse').textContent = 'Yarıçap 1 ile 200 km arasında olmalı.'; return; }
      D.taslak.sehirler.push({ id, ad, acik: false, lat, lng, yaricap: r });
      D.degisti = true; bolumCiz(true); toast(`${ad} eklendi. Kaydetmeyi unutma.`);
    };
    $$('[data-sil]', k).forEach(b => { b.onclick = async () => {
      const s = D.taslak.sehirler[Number(b.dataset.sil)];
      if (!(await onayla(`${s.ad} kaldırılsın mı?`, 'Bu şehirdeki yolcular araç çağıramaz, sürücüler yeni talep alamaz. Kaydedince geçerli olur.', { evet: 'Kaldır', tehlike: true }))) return;
      D.taslak.sehirler.splice(Number(b.dataset.sil), 1); D.degisti = true; bolumCiz(true);
    }; });
  }
};

/* ---------- Destek ---------- */
BOLUM.destek = {
  kur(k) {
    k.innerHTML = `${baslik('Destek')}
      <div class="panel"><div class="h2">Destek iletişim bilgileri</div><p class="t2">Yolcu ve sürücü uygulamasındaki Yardım ekranında görünür.</p>
        <div class="form-izgara">${metinAlan('destek.tel', 'Destek telefonu', { tip: 'tel', yer: '0850 000 00 00', max: 20 })}${metinAlan('destek.eposta', 'Destek e-postası', { tip: 'email', yer: 'destek@gidiyo.com', max: 80 })}</div></div>
      <div class="panel"><div class="h2">Yönetici ekleme</div><p class="t2">Yönetici yetkisi güvenlik için yalnızca sunucudan verilir. Yetki verilecek kişi önce bu panele telefonuyla bir kez giriş yapar, sonra bilgisayarda şu komut çalıştırılır:</p>
        <pre class="card" style="white-space:pre-wrap;font-size:13px;margin:8px 0 0">node functions/scripts/yonetici-yap.mjs 05xx xxx xx xx</pre>
        <p class="note">Senin hesabın: ${esc(telGoster(D.kul?.tel))}</p></div>
      ${kaydetCubuk()}`;
  }
};

/* ================= AYRINTI PENCERELERİ ================= */
function tripDetay(id) {
  const t = onbellek.get('t' + id);
  if (!t) return;
  const kurye = t.tip === 'kurye';
  const zamanlar = [
    ['olusturma', 'Talep oluşturuldu', 'send'], ['planZaman', 'Planlanan saat', 'calendar'], ['kabulZaman', 'Sürücü kabul etti', 'circle-check'],
    ['gelisZaman', 'Sürücü alış noktasına geldi', 'map-pin'], ['baslangic', kurye ? 'Paket teslim alındı' : 'Yolculuk başladı', 'player-play'],
    ['varisZaman', 'Varış noktasına gelindi', 'flag'], ['bitis', t.durum === 'iptal' ? 'İptal edildi' : 'Tamamlandı', t.durum === 'iptal' ? 'ban' : 'check']
  ].filter(([k]) => t[k]);
  const iptalEden = { yolcu: 'Yolcu', surucu: 'Sürücü', yonetim: 'Yönetim', sistem: 'Sistem' }[t.iptalEden] || '';
  const acik = !['tamamlandi', 'iptal'].includes(t.durum);
  const a = t.surucu?.arac || {};
  pencere(`<div class="genis">
    <div class="hd"><span class="ic">${ic(tripIkon(t))}</span><div class="grow"><div class="h2" style="margin:0">${esc(sinifAdi(t))}</div><div class="t2">#${esc(t.id.slice(-6).toUpperCase())} · ${esc(tarihSaat(t.olusturma))}</div></div>${durumPill(t.durum)}</div>
    ${t.durum === 'iptal' ? `<div class="uyari">${ic('info-circle')}<span>${esc(iptalEden)} iptal etti${t.iptalNeden ? ': ' + esc(t.iptalNeden) : ''}</span></div>` : ''}
    ${(t.kodHata || 0) >= 3 ? `<div class="uyari">${ic('alert-triangle')}<span>${t.kodHata} kez hatalı kod girildi.</span></div>` : ''}
    <div class="adres"><div><b style="background:var(--route)"></b><span class="tek">${esc(t.alis?.adres)}</span></div><div><b style="background:var(--pin)"></b><span class="tek">${esc(t.varis?.adres)}</span></div></div>
    <div class="bilgi">
      <div><span class="t3">Teklif</span><b>${TL(t.teklif)}</b></div><div><span class="t3">Önerilen</span><b>${TL(t.onerilen)}</b></div>
      <div><span class="t3">Ödeme</span><b>${esc(odemeAdi(t.odeme))}</b></div><div><span class="t3">Mesafe · süre</span><b>${f1(t.mesafeKm)} km · ${Math.round(t.sureDk || 0)} dk</b></div>
      ${t.puan ? `<div><span class="t3">Yolcunun puanı</span><b>★ ${t.puan}</b></div>` : ''}${t.yolcuyaPuan ? `<div><span class="t3">Sürücünün puanı</span><b>★ ${t.yolcuyaPuan}</b></div>` : ''}${t.iptalSayisi ? `<div><span class="t3">Sürücü bırakma</span><b>${t.iptalSayisi} kez</b></div>` : ''}
    </div>
    ${t.etiketler?.length ? `<div class="card"><span class="t3">Yolcu sürücüyü beğendi</span><div>${t.etiketler.map(e => esc(ETIKET_SURUCU[e] || e)).join(' · ')}</div></div>` : ''}
    ${t.yorum ? `<div class="card"><span class="t3">Yolcu yorumu</span><div>${esc(t.yorum)}</div></div>` : ''}
    ${t.yolcuyaEtiket?.length ? `<div class="card"><span class="t3">Sürücü yolcuyu beğendi</span><div>${t.yolcuyaEtiket.map(e => esc(ETIKET_YOLCU[e] || e)).join(' · ')}</div></div>` : ''}
    <div id="tmesaj"></div>
    <div class="lbl">Kişiler</div>
    <div class="row"><span class="av k">${esc(ini(t.yolcuAd))}</span><span class="grow"><span class="t1">${esc(t.yolcuAd || 'Yolcu')}</span><span class="t2" style="display:block">Yolcu · ★ ${f1(t.yolcuPuan ?? 5)}</span></span><span id="ytel"></span><button class="btn3" data-yolcu="${esc(t.yolcuId)}">Profil</button></div>
    ${t.surucu ? `<div class="row"><span class="av k">${esc(ini(t.surucu.ad))}</span><span class="grow"><span class="t1">${esc(t.surucu.ad)} <span class="plate">${esc(a.plaka)}</span></span><span class="t2" style="display:block">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))} · ★ ${f1(t.surucu.puan ?? 5)}</span></span><span id="stel"></span><button class="btn3" data-surucu="${esc(t.surucuId)}">Profil</button></div>` : '<p class="t2">Sürücü atanmadı.</p>'}
    ${kurye && t.alici ? `<div class="row"><span class="ic">${ic('user')}</span><span class="grow"><span class="t1">${esc(t.alici.ad)}</span><span class="t2" style="display:block">Alıcı</span></span></div>` : ''}
    <div class="lbl">Zaman çizelgesi</div>
    <ul class="akis">${zamanlar.map(([k, m, i]) => `<li>${ic(i)}<span>${esc(m)}</span><span class="t3">${esc(tarihSaat(t[k]))}</span></li>`).join('')}</ul>
    <div class="eylem" id="te">
      ${D.bolum === 'canli' && harita && acik ? `<button class="btn2" id="hg">${ic('map-2')}Haritada göster</button>` : ''}
      ${acik ? `<button class="btn2" id="kapatT">${ic('ban')}Yolculuğu kapat</button>` : ''}
      <button class="btn" id="tamam">Kapat</button>
    </div></div>`, (k, kapat) => {
    $('#tamam', k).onclick = kapat;
    k.addEventListener('click', e => { const b = e.target.closest('[data-yolcu],[data-surucu]'); if (!b) return; kapat(); if (b.dataset.yolcu) yolcuDetay(b.dataset.yolcu); else surucuDetay(b.dataset.surucu); });
    $('#hg', k)?.addEventListener('click', () => { kapat(); haritadaGoster(t); });
    $('#kapatT', k)?.addEventListener('click', () => {
      $('#te', k).innerHTML = `<label class="fld" style="flex:1 1 100%"><span>Kapatma nedeni (yolcu ve sürücüye bildirim gider)</span><input class="inp" id="neden" maxlength="120" placeholder="Örnek: Yolcu destek hattından iptal istedi"></label><p class="err" id="ne" style="flex:1 1 100%"></p><button class="btn2" id="vaz">Vazgeç</button><button class="btn tehlike" id="evet">Yolculuğu kapat</button>`;
      $('#neden', k).focus();
      $('#vaz', k).onclick = () => { kapat(); tripDetay(id); };
      $('#evet', k).onclick = e => isle(e.currentTarget, async () => {
        await api.call('adminCancelTrip', { tripId: t.id, neden: $('#neden', k).value.trim() });
        toast('Yolculuk kapatıldı'); kapat();
      }, { hataYeri: $('#ne', k) });
    });
    api.getQuery(`trips/${t.id}/mesajlar`, [], { orderBy: 'zaman' }).then(l => {
      const e = $('#tmesaj', k);
      if (e && l.length) e.innerHTML = `<div class="lbl">Mesajlar (${l.length})</div><div class="mesajlar">${l.map(m => `<div class="msj ${m.kimden}"><span class="t3">${m.kimden === 'yolcu' ? 'Yolcu' : 'Sürücü'} · ${esc(tarihSaat(m.zaman))}</span><div>${esc(m.metin)}</div></div>`).join('')}</div>`;
    }).catch(er => console.warn('Mesajlar', er));
    tekBelge(`users/${t.yolcuId}`).then(u => { const e = $('#ytel', k); if (e && u?.tel) e.innerHTML = telIkon(u.tel); });
    if (t.surucuId) tekBelge(`drivers/${t.surucuId}`).then(d => { const e = $('#stel', k); if (e && d?.tel) e.innerHTML = telIkon(d.tel); });
  });
}

async function surucuDetay(uid) {
  const d = (await tekBelge(`drivers/${uid}`)) || null;
  if (!d) { toast('Sürücü kaydı bulunamadı. Hesabını silmiş olabilir.', true); return; }
  d.id = uid;
  const a = d.arac || {}, onayli = d.durum === 'onayli', oto = a.tip === 'otomobil';
  const durumMetni = { yeni: ['', 'Başvuru yapmadı'], inceleme: ['amber', 'İnceleme bekliyor'], eksik: ['amber', 'Eksik istendi'], reddedildi: ['red', 'Reddedildi / durduruldu'], onayli: ['yes', 'Onaylı'] }[d.durum] || ['', d.durum];
  const paketler = Object.entries(D.cfg.paket);
  pencere(`<div class="genis">
    <div class="hd"><span class="av k">${esc(ini(ad2(d) || '?'))}</span><div class="grow"><div class="h2" style="margin:0">${esc(ad2(d) || 'İsimsiz')}</div><div class="t2">${esc(telGoster(d.tel))}${d.sehir ? ' · ' + esc(D.cfg.sehirler.find(s => s.id === d.sehir)?.ad || d.sehir) : ''}</div></div><span class="pill ${durumMetni[0]}">${esc(durumMetni[1])}</span></div>
    ${d.incelemeNot && !onayli ? `<div class="uyari">${ic('info-circle')}<span>Not: ${esc(d.incelemeNot)}</span></div>` : ''}
    <div class="eylem" style="margin-top:0">${telLink(d.tel)}</div>
    ${onayli ? `<div class="bilgi">
      <div><span class="t3">Durum</span><b>${d.online ? '<span class="cevrim"></span> Çevrimiçi' : 'Çevrimdışı'}</b></div>
      <div><span class="t3">Paket</span><b>${paketVar(d) ? `${esc(d.paketTip || '')} · ${esc(kalanSure(d.paketBitis - Date.now()))} kaldı` : 'Yok'}</b></div>
      <div><span class="t3">Puan</span><b>★ ${f1(puanOrt(d))} <span class="t3">(${d.puanSayi || 0})</span></b></div>
      <div><span class="t3">Yolculuk</span><b>${d.yolculukSayisi || 0}</b></div>
      <div><span class="t3">Toplam kazanç</span><b>${TL(d.toplamKazanc)}</b></div>
      <div><span class="t3">Talebi bırakma</span><b>${d.iptalSayisi || 0} kez</b></div>
    </div>` : ''}
    <div class="lbl">Kişisel bilgiler</div>
    <div class="bilgi">
      <div><span class="t3">T.C. kimlik no</span><b>${esc(d.tckn || '-')}</b></div><div><span class="t3">E-posta</span><b>${esc(d.eposta || '-')}</b></div>
      <div style="grid-column:span 2"><span class="t3">IBAN</span><b>${esc(d.iban ? d.iban.replace(/(.{4})/g, '$1 ').trim() : 'Eklenmedi')}</b></div>
      ${d.davetKodu ? `<div style="grid-column:span 2"><span class="t3">Davet</span><b>${ic('gift')} ${esc(d.davetKodu)} kodu ile geldi${d.davetOdulu ? ' · ödül verildi' : onayli ? '' : ' · onaylanınca ücretsiz gün alır'}</b></div>` : ''}
    </div>
    <div class="lbl">Araç</div>
    <div class="bilgi">
      <div><span class="t3">Tip</span><b>${esc(ARAC_TIP[a.tip] || '-')}${d.premium ? ' · Premium' : ''}</b></div><div><span class="t3">Araç</span><b>${esc([a.marka, a.model].filter(Boolean).join(' ') || '-')}</b></div>
      <div><span class="t3">Renk · yıl</span><b>${esc([a.renk, a.yil].filter(Boolean).join(' · ') || '-')}</b></div><div><span class="t3">Plaka</span><b>${a.plaka ? `<span class="plate">${esc(a.plaka)}</span>` : '-'}</b></div>
    </div>
    ${d.belgeler ? `<div class="lbl">Belgeler</div><div class="belgeler" id="belgeler">${BELGELER.filter(([k]) => k !== 'taksiBelge' || d.arac?.tip === 'taksi').map(([k, m]) => `<button type="button" data-belge="${k}" disabled><span class="on">${ic('file')}</span>${esc(m)}</button>`).join('')}</div>` : ''}
    ${onayli ? `<div class="lbl">Son yolculuklar</div><div id="sy">${yukleniyor()}</div><div class="lbl">Paket geçmişi</div><div id="sp">${yukleniyor()}</div>` : ''}
    <div class="lbl">İşlemler</div>
    ${onayli ? `
      <div class="card"><div class="t1">Paket tanımla</div><p class="t2">Elden ya da havaleyle ödeme aldıysan ya da hediye etmek istersen kullan. Kalan süresinin üstüne eklenir.</p>
        <div class="form-izgara mt2"><label class="fld"><span>Paket</span><select class="sel" id="pt">${paketler.map(([k, p]) => `<option value="${k}">${esc(p.ad)} · ${p.gun} gün · ${TL(p.fiyat)}</option>`).join('')}</select></label>
        <label class="fld"><span>Ödeme</span><select class="sel" id="pu"><option value="elle">Ödemesini aldım</option><option value="hediye">Ücretsiz (hediye)</option></select></label></div>
        <p class="err" id="pe"></p><div class="eylem" style="margin-top:6px"><button class="btn" id="pv">${ic('gift')}Paketi tanımla</button></div></div>
      ${oto ? `<div class="card"><div class="t1">Premium</div><p class="t2">${d.premium ? 'Bu sürücü Premium talepleri de alıyor.' : 'Aracı Premium sınıfa uygunsa aç. Premium talepleri de alır.'}</p><p class="err" id="pre"></p><div class="eylem" style="margin-top:6px"><button class="btn2" id="prem">${ic('diamond')}${d.premium ? 'Premium’u kapat' : 'Premium’u aç'}</button></div></div>` : ''}
      <div class="card"><div class="t1">Sürücüyü durdur</div><p class="t2">Çevrimdışı olur, talep alamaz. Sürücüye SMS gider. Sonra başvurusunu tekrar onaylayarak açabilirsin.</p>
        <label class="fld mt2"><span>Neden (sürücü görür)</span><input class="inp" id="dn" maxlength="300" placeholder="Örnek: Yolcu şikayetleri inceleniyor"></label><p class="err" id="de"></p>
        <div class="eylem" style="margin-top:6px"><button class="btn2" id="dur">${ic('player-pause')}Durdur</button></div></div>`
    : d.durum === 'yeni' ? '<p class="t2">Sürücü henüz başvuru formunu göndermedi.</p>' : `
      <div class="card">
        ${oto ? `<label class="check"><input type="checkbox" id="bprem"${d.premium ? ' checked' : ''}><span>Premium sınıfa da al (araç konforlu ve yeni ise)</span></label>` : ''}
        <label class="fld mt2"><span>Not (eksik ya da ret nedeni, sürücü görür ve SMS ile gider)</span><textarea class="inp" id="bnot" maxlength="300" placeholder="Örnek: Adli sicil kaydı okunmuyor, yeniden yükle.">${esc(d.incelemeNot || '')}</textarea></label>
        <p class="err" id="be"></p>
        <div class="eylem"><button class="btn2" id="bred">${ic('x')}Reddet</button><button class="btn2" id="beks">${ic('alert-triangle')}Eksik iste</button><button class="btn" id="bon">${ic('check')}Onayla</button></div>
      </div>`}
    <div class="eylem"><button class="btn2" id="kp">Kapat</button></div>
  </div>`, (k, kapat) => {
    $('#kp', k).onclick = kapat;
    const karar = (dugme, veri, mesaj, hataYeri) => isle(dugme, async () => { await api.call('reviewDriver', { uid, ...veri }); toast(mesaj); kapat(); }, { hataYeri });
    $('#bon', k)?.addEventListener('click', e => karar(e.currentTarget, { karar: 'onayli', premium: !!$('#bprem', k)?.checked, not: '' }, 'Başvuru onaylandı, sürücüye SMS gitti', $('#be', k)));
    $('#beks', k)?.addEventListener('click', e => {
      const not = $('#bnot', k).value.trim();
      if (not.length < 5) { $('#be', k).textContent = 'Eksikleri not alanına yaz. Sürücü bu notu görür.'; $('#bnot', k).focus(); return; }
      karar(e.currentTarget, { karar: 'eksik', not }, 'Eksikler sürücüye iletildi', $('#be', k));
    });
    $('#bred', k)?.addEventListener('click', async e => {
      const b = e.currentTarget;
      if (!(await onayla('Başvuru reddedilsin mi?', 'Sürücüye SMS gider. Sürücü bilgilerini düzeltip tekrar başvurabilir.', { evet: 'Reddet', tehlike: true }))) return;
      karar(b, { karar: 'reddedildi', not: $('#bnot', k).value.trim() }, 'Başvuru reddedildi', $('#be', k));
    });
    $('#pv', k)?.addEventListener('click', e => isle(e.currentTarget, async () => {
      const tip = $('#pt', k).value, ucretsiz = $('#pu', k).value === 'hediye';
      await api.call('grantPackage', { uid, tip, ucretsiz });
      toast(`${D.cfg.paket[tip].ad} paket tanımlandı`); kapat();
    }, { hataYeri: $('#pe', k) }));
    $('#prem', k)?.addEventListener('click', e => karar(e.currentTarget, { karar: 'onayli', premium: !d.premium }, d.premium ? 'Premium kapatıldı' : 'Premium açıldı', $('#pre', k)));
    $('#dur', k)?.addEventListener('click', async e => {
      const b = e.currentTarget;
      if (!(await onayla('Sürücü durdurulsun mu?', `${ad2(d)} çevrimdışı olur ve talep alamaz. Sürücüye SMS gider.`, { evet: 'Durdur', tehlike: true }))) return;
      karar(b, { karar: 'reddedildi', not: $('#dn', k).value.trim() || 'Hesabın yönetim tarafından durduruldu.' }, 'Sürücü durduruldu', $('#de', k));
    });
    belgeleriYukle(d, k);
    if (onayli) {
      api.getQuery('trips', [['surucuId', '==', uid]], { orderBy: 'olusturma', desc: true, limit: 10 }).then(l => { const e = $('#sy', k); if (e) e.innerHTML = l.length ? l.map(tripSatir).join('') : bosListe('route', 'Henüz yolculuk yok.'); }).catch(() => { const e = $('#sy', k); if (e) e.innerHTML = ''; });
      api.getQuery('payments', [['uid', '==', uid]], { orderBy: 'olusturma', desc: true, limit: 10 }).then(l => { const e = $('#sp', k); if (e) e.innerHTML = l.length ? l.map(odemeSatir).join('').replaceAll('data-surucu=', 'data-x=') : bosListe('credit-card', 'Henüz paket almadı.'); }).catch(() => { const e = $('#sp', k); if (e) e.innerHTML = ''; });
      k.addEventListener('click', e => { const b = e.target.closest('[data-trip]'); if (b) tripDetay(b.dataset.trip); });
    }
  });
}

async function belgeleriYukle(d, k) {
  if (!d.belgeler) return;
  for (const [key, m] of BELGELER) {
    const yol = d.belgeler[key], b = $(`[data-belge="${key}"]`, k);
    if (!b) continue;
    if (!yol) { b.innerHTML = `<span class="on">${ic('file-off')}</span>${esc(m)} · yok`; continue; }
    try {
      const url = await api.fileUrl(yol);
      const pdf = /\.pdf($|\?)/i.test(yol) || url.startsWith('data:application/pdf');
      if (pdf) {
        const a = document.createElement('a');
        a.href = url; a.target = '_blank'; a.rel = 'noopener';
        if (url.startsWith('data:')) a.download = `${key}.pdf`;
        a.innerHTML = `<span class="on">${ic('file-type-pdf')}</span>${esc(m)} · PDF’i aç`;
        b.replaceWith(a);
      } else {
        b.disabled = false;
        b.innerHTML = `<span class="on" style="background-image:url('${url.replace(/'/g, '%27')}')"></span>${esc(m)}`;
        b.onclick = () => isik(url, m);
      }
    } catch { b.innerHTML = `<span class="on">${ic('file-off')}</span>${esc(m)} · açılamadı`; }
  }
}
function isik(url, ad) {
  const d = document.createElement('div');
  d.className = 'isik'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', ad);
  d.innerHTML = `<img alt="${esc(ad)}"><button aria-label="Kapat">${ic('x')}</button>`;
  d.querySelector('img').src = url;
  const kapat = () => { d.remove(); removeEventListener('keydown', tus, true); };
  const tus = e => { if (e.key === 'Escape') { e.stopPropagation(); kapat(); } };
  d.onclick = kapat;
  addEventListener('keydown', tus, true);
  document.body.appendChild(d);
  d.querySelector('button').focus();
}

async function yolcuDetay(uid) {
  const u = await tekBelge(`users/${uid}`);
  if (!u) { toast('Yolcu kaydı bulunamadı. Hesabını silmiş olabilir.', true); return; }
  pencere(`<div class="genis">
    <div class="hd"><span class="av k">${esc(ini(ad2(u) || '?'))}</span><div class="grow"><div class="h2" style="margin:0">${esc(ad2(u) || 'İsimsiz')}</div><div class="t2">${esc(telGoster(u.tel))}${u.eposta ? ' · ' + esc(u.eposta) : ''}</div></div></div>
    <div class="eylem" style="margin-top:0">${telLink(u.tel)}</div>
    <div class="bilgi"><div><span class="t3">Yolculuk</span><b>${u.yolculukSayisi || 0}</b></div><div><span class="t3">Puan</span><b>★ ${f1(puanOrt(u))}</b></div><div><span class="t3">Kayıt</span><b>${esc(tarihSaat(u.olusturma))}</b></div></div>
    <div class="lbl">Son yolculuklar</div><div id="uy">${yukleniyor()}</div>
    <div class="eylem"><button class="btn2" id="kp">Kapat</button></div></div>`, (k, kapat) => {
    $('#kp', k).onclick = kapat;
    k.addEventListener('click', e => { const b = e.target.closest('[data-trip]'); if (b) tripDetay(b.dataset.trip); });
    api.getQuery('trips', [['yolcuId', '==', uid]], { orderBy: 'olusturma', desc: true, limit: 20 }).then(l => { const e = $('#uy', k); if (e) e.innerHTML = l.length ? l.map(tripSatir).join('') : bosListe('route', 'Henüz yolculuk yok.'); });
  });
}
