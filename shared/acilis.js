// Açılış animasyonu: sembol yol gibi kendini çizer, pin yerine oturur, "gidiyo" yazısı harf harf gelir, sonra uygulamaya geçilir.
// Sayfadaki <div id="acilis"> öğesini kullanır. Uygulama hazır olunca hazir() çağrılır; animasyon bitmeden kapanmaz.
import { SEMBOL_D, SEMBOL_IZ, HARFLER } from './logo.js';

const SW = 308, SH = 387;               // sembol ölçüleri
const YH = SH / 1.31, YS = YH / 209;    // yazı yüksekliği ve ölçeği
const ARA = SH * 0.16, YX = SW + ARA, YY = SH * 0.10;
const TW = YX + 582 * YS;               // logonun toplam genişliği
const X0 = (TW - SW) / 2;               // başta sembol ortada
const BITIS = 2250, CIKIS = 460;

export function acilisBaslat(tur = 'yolcu') {
  const kok = document.getElementById('acilis');
  const bos = { hazir() {} };
  if (!kok) return bos;
  const kayit = new URLSearchParams(location.search).has('kayit');
  if (navigator.webdriver && !kayit) { kok.remove(); return bos; }
  const sade = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !kayit;

  kok.className = `acilis ${tur}`;
  kok.style.animation = 'none'; // yedek kapanış yerine zamanlamayı bu dosya yönetir
  kok.setAttribute('role', 'status');
  kok.innerHTML = `<svg class="acilis-logo" viewBox="-12 -12 ${(TW + 24).toFixed(1)} ${SH + 24}" aria-hidden="true">
      <defs><mask id="acilis-maske"><path class="a-iz" d="${SEMBOL_IZ}" fill="none" stroke="#fff" stroke-width="128" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>
      <g class="a-kay"><g class="a-zipla"><g transform="translate(0.5 -0.25)"><path class="a-sembol" d="${SEMBOL_D}" fill-rule="evenodd" mask="url(#acilis-maske)"/></g></g></g>
      <g transform="translate(${YX.toFixed(2)} ${YY.toFixed(2)}) scale(${YS.toFixed(5)})">${HARFLER.map(d => `<path class="a-harf" d="${d}" fill-rule="evenodd"/>`).join('')}</g>
    </svg>${tur === 'surucu' ? '<div class="acilis-etiket">Sürücü</div>' : ''}<span class="acilis-gizli">Gidiyo açılıyor</span>`;

  const animler = [];
  const oynat = (el, kf, o) => { if (!el?.animate) return null; const a = el.animate(kf, { fill: 'both', ...o }); animler.push(a); return a; };
  const iz = kok.querySelector('.a-iz');
  const harfler = [...kok.querySelectorAll('.a-harf')];
  const etiket = kok.querySelector('.acilis-etiket');
  let L = 1400;
  try { L = iz.getTotalLength() + 10; } catch { /* eski tarayıcı */ }
  iz.style.strokeDasharray = `${L} ${L}`;

  if (sade) {
    iz.style.strokeDashoffset = 0;
  } else {
    // 1) sembol yol gibi çizilir
    oynat(iz, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 950, easing: 'cubic-bezier(.6,.04,.34,1)' });
    // 2) pin yerine oturur
    oynat(kok.querySelector('.a-zipla'), [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.4 }, { transform: 'scale(.985)', offset: 0.75 }, { transform: 'scale(1)' }], { delay: 880, duration: 430, easing: 'ease-out' });
    // 3) sembol sola kayar, yazı harf harf gelir
    oynat(kok.querySelector('.a-kay'), [{ transform: `translate(${X0.toFixed(1)}px,0) scale(1.6)` }, { transform: 'translate(0px,0) scale(1)' }], { delay: 1250, duration: 580, easing: 'cubic-bezier(.22,1,.36,1)' });
    harfler.forEach((h, i) => oynat(h, [{ transform: 'translateY(70px)', opacity: 0 }, { transform: 'translateY(0px)', opacity: 1 }], { delay: 1380 + i * 60, duration: 540, easing: 'cubic-bezier(.22,1,.36,1)' }));
    if (etiket) oynat(etiket, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }], { delay: 1820, duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  }

  // çıkış: önce logo hafifçe büyüyüp kaybolur, ardından zemin açılır
  const cikis = gecikme => {
    oynat(kok.querySelector('.acilis-logo'), [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.1)', opacity: 0 }], { delay: gecikme, duration: 240, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
    if (etiket) oynat(etiket, [{ opacity: 1 }, { opacity: 0 }], { delay: gecikme, duration: 200, easing: 'ease-in', fill: 'forwards' });
    oynat(kok, [{ opacity: 1 }, { opacity: 0 }], { delay: gecikme + 130, duration: CIKIS - 130, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  };

  // video kaydı için: zaman elle ilerletilir
  if (kayit) {
    cikis(BITIS + 400);
    animler.forEach(a => a.pause());
    window.__acilisKare = t => animler.forEach(a => { a.currentTime = t; });
    window.__acilisSure = BITIS + 400 + CIKIS;
    return bos;
  }

  let coz;
  const hazirSoz = new Promise(r => { coz = r; });
  setTimeout(() => coz(), 6000); // uygulama takılsa bile açılış ekranında kalınmaz
  const enAz = new Promise(r => setTimeout(r, sade ? 700 : BITIS));
  Promise.all([hazirSoz, enAz]).then(() => {
    kok.style.pointerEvents = 'none';
    cikis(0);
    const son = animler.at(-1); // zeminin kaybolması en son biter
    (son?.finished || Promise.resolve()).then(() => kok.remove(), () => kok.remove());
  });
  return { hazir: () => coz() };
}
