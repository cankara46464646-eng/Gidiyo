// Gidiyo canlı takip sayfası: yolcunun paylaştığı bağlantıyla yolculuk ya da gönderi haritada izlenir.
// Telefon numarası gibi kişisel bilgiler gösterilmez; sunucu yalnızca takip için gerekeni verir.
import '../shared/theme.css';
import './app.css';
import { $, esc, ic, temaBaslat } from '../shared/ui.js';
import { haritaOlustur, yolAl } from '../shared/harita.js';
import { SEMBOL } from '../shared/logo.js';
import { FIREBASE, FN_BOLGE, DENEME } from '../shared/env.js';
import { kmArasi } from '../functions/src/core.js';

temaBaslat();
const kok = $('#app');
const token = new URLSearchParams(location.search).get('t') || '';
const ADIMLAR = ['yolda', 'geldi', 'yolculukta', 'odeme'];
const BASLIK = {
  yolculuk: { araniyor: 'Sürücü aranıyor', yolda: 'Sürücü yolcuyu almaya gidiyor', geldi: 'Sürücü alış noktasında', yolculukta: 'Yolculuk devam ediyor', odeme: 'Varış noktasına gelindi' },
  kurye: { araniyor: 'Kurye aranıyor', yolda: 'Kurye paketi almaya gidiyor', geldi: 'Kurye paketi alıyor', yolculukta: 'Paket yolda', odeme: 'Paket teslim ediliyor' }
};
let harita = null, son = null, sigdi = '';

async function bilgiAl() {
  if (DENEME || !FIREBASE) {
    // deneme: deneme başlatıcısının kaydettiği verilerden okunur
    const [{ MemStore }, { H }] = await Promise.all([import('../functions/src/memstore.js'), import('../functions/src/core.js')]);
    let kayit = null;
    try { kayit = JSON.parse(localStorage.getItem('gidiyo-deneme-v1') || 'null'); } catch { /* yok */ }
    if (!kayit) return { bitti: true, deneme: true };
    return H.takipBilgi({}, { t: token }, { S: new MemStore({ data: kayit.d }) });
  }
  const r = await fetch(`https://${FN_BOLGE}-${FIREBASE.projectId}.cloudfunctions.net/takip?t=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Takip bilgisi alınamadı.');
  return j;
}

function bittiEkrani(m, alt) {
  kok.innerHTML = `<div class="tk-bitti"><span class="lg buyuk">${SEMBOL}</span><h1 class="h">${esc(m)}</h1><p class="t2">${esc(alt)}</p><a class="btn" href="../index.html">${ic('arrow-right')}Gidiyo’yu tanı</a></div>`;
}

async function kur() {
  kok.innerHTML = `<div class="map" id="map"></div>
    <div class="top"><a class="pillbtn" href="../index.html" aria-label="Gidiyo ana sayfa"><span class="lg">${SEMBOL}</span>Gidiyo</a><span class="tk-canli"><b></b>Canlı takip</span></div>
    <div class="sheet" id="sheet"><div class="iskelet"></div><div class="iskelet"></div></div>`;
  harita = await haritaOlustur($('#map'), { merkez: { lat: 37.5753, lng: 36.9228 }, zoom: 13 });
}

function ciz(b) {
  const tip = b.tip === 'kurye' ? 'kurye' : 'yolculuk';
  const a = b.surucu?.arac || {};
  const hedef = ['araniyor', 'yolda'].includes(b.durum) ? b.alis : b.varis;
  let kalan = '';
  if (b.konum && hedef && b.durum !== 'odeme') {
    const dk = Math.max(1, Math.round((kmArasi(b.konum, hedef) * 1.3 / 26) * 60));
    kalan = `<div class="tk-eta"><span class="v">${dk} dk</span><span class="t2">${['araniyor', 'yolda'].includes(b.durum) ? 'alış noktasına' : 'varışa'} tahmini</span></div>`;
  }
  const adim = ADIMLAR.indexOf(b.durum);
  $('#sheet').innerHTML = `
    <h1 class="h" style="margin-bottom:8px">${esc(BASLIK[tip][b.durum] || 'Takip')}</h1>
    ${adim >= 0 ? `<div class="tk-adimlar" aria-hidden="true">${ADIMLAR.map((_, i) => `<span class="${i <= adim ? 'on' : ''}"></span>`).join('')}</div>` : ''}
    ${kalan}
    ${b.surucu ? `<div class="tk-surucu"><span class="ic">${ic(a.tip === 'motosiklet' ? 'motorbike' : 'car')}</span><span class="grow"><span class="t1" style="display:block">${esc(b.surucu.ad)}</span><span class="t2">${esc([a.renk, a.marka, a.model].filter(Boolean).join(' '))}</span></span>${a.plaka ? `<span class="plate">${esc(a.plaka)}</span>` : ''}</div>` : ''}
    <div class="tk-adres"><div><b style="background:var(--route)"></b><span class="tek">${esc(b.alis?.adres || 'Alış noktası')}</span></div><div><b style="background:var(--pin)"></b><span class="tek">${esc(b.varis?.adres || 'Varış noktası')}</span></div></div>
    <p class="note center">Konum birkaç saniyede bir yenilenir. Telefon numarası gibi bilgiler bu sayfada gösterilmez.</p>`;
  if (!harita) return;
  const yol = yolAl(b);
  harita.rota('r', yol?.length ? yol : [b.alis, b.varis]);
  harita.isaret('a', b.alis, { tur: 'alis' });
  harita.isaret('b', b.varis, { tur: 'varis' });
  if (b.konum) {
    const sinif = a.tip === 'taksi' ? 'taksi' : a.tip === 'motosiklet' ? 'moto' : 'eko';
    harita.isaret('arac', b.konum, { tur: 'arac', sinif, renk: '#00E05A', yon: b.konum.yon || 0 });
  }
  const anahtar = b.durum;
  if (sigdi !== anahtar) {
    sigdi = anahtar;
    const alt = ($('#sheet')?.offsetHeight || 260) + 20;
    harita.sigdir(['araniyor', 'yolda', 'geldi'].includes(b.durum) ? [b.konum, b.alis] : [b.konum, b.alis, b.varis], { alt, ust: 120, sol: 50, sag: 50 });
  }
}

async function dongu() {
  try {
    const b = await bilgiAl();
    if (b.bitti) {
      const m = b.durum === 'tamamlandi' ? (son?.tip === 'kurye' ? 'Paket teslim edildi' : 'Yolculuk tamamlandı') : b.durum === 'iptal' ? 'Bu yolculuk iptal edildi' : 'Takip sona erdi';
      bittiEkrani(m, b.durum === 'tamamlandi' ? 'Takip bağlantısı artık kapalı.' : 'Bu bağlantıyla takip edilecek devam eden bir yolculuk yok.');
      return;
    }
    if (!harita) await kur();
    son = b; ciz(b);
  } catch (e) {
    if (!harita) bittiEkrani('Takip açılamadı', e.message || 'Bağlantıyı kontrol edip tekrar dene.');
  }
  setTimeout(dongu, DENEME || !FIREBASE ? 3000 : 5000);
}

if (!/^[a-z0-9]{20}$/.test(token)) bittiEkrani('Takip bağlantısı geçersiz', 'Bağlantının tamamını kopyaladığından emin ol.');
else dongu();
