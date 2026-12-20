// Harita: Google Maps; anahtar yoksa ya da yüklenemezse sade yedek harita.
// Ortak arayüz: merkez(), merkezle(p, zoom), sigdir(noktalar, bosluk), isaret(id, p, secenek), isaretSil(id),
//               rota(id, yol, secenek), rotaSil(id), hareketBitince(cb), hareketBasinca(cb), google
import { metre, konum, sehirSvg } from './sehir-izgara.js';
import { DENEME_YERLER } from './yer-listesi.js';
import { GMAPS_KEY } from './env.js';
import { koyuMu } from './ui.js';
import { UST } from './arac-gorselleri.js';

export function polylineCoz(s) {
  if (!s) return [];
  const yol = [];
  let i = 0, lat = 0, lng = 0;
  while (i < s.length) {
    for (const k of [0, 1]) {
      let b, sh = 0, r = 0;
      do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20);
      const d = r & 1 ? ~(r >> 1) : r >> 1;
      if (k === 0) lat += d; else lng += d;
    }
    yol.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return yol;
}
export const yolAl = t => (t?.path?.length ? t.path : polylineCoz(t?.poly));

const ARAC_RENK = { eko: '#FFFFFF', prem: '#9AA6B2', moto: '#4FD1C5', taksi: '#FFC800', ben: 'var(--acc)' };
export function aracSvg(tur, renk) {
  const c = renk || ARAC_RENK[tur] || '#FFFFFF', K = '#101410';
  if (tur === 'moto') return `<svg viewBox="0 0 26 40" aria-hidden="true"><rect x="9" y="6" width="8" height="28" rx="4" fill="${c}" stroke="${K}" stroke-width="1.6"/><circle cx="13" cy="20" r="4.2" fill="${K}"/><rect x="11.5" y="3" width="3" height="5" rx="1.5" fill="${K}"/></svg>`;
  return `<svg viewBox="0 0 26 40" aria-hidden="true"><rect x="4" y="3" width="18" height="34" rx="6" fill="${c}" stroke="${K}" stroke-width="1.6"/><rect x="6.5" y="10" width="13" height="7" rx="2" fill="${K}" opacity=".85"/><rect x="6.5" y="27" width="13" height="4.5" rx="1.6" fill="${K}" opacity=".65"/>${tur === 'taksi' ? `<rect x="9" y="19.5" width="8" height="4" rx="1" fill="${K}" opacity=".8"/>` : ''}</svg>`;
}
export const VARIS_SVG = '<svg viewBox="0 0 30 38" aria-hidden="true"><path d="M15 37 C 9 28 2 22 2 14 A 13 13 0 1 1 28 14 C 28 22 21 28 15 37Z" fill="var(--pin)" stroke="var(--rcase)" stroke-width="2.5"/><circle cx="15" cy="14" r="5" fill="var(--rcase)"/></svg>';
export const PIN_SVG = '<svg viewBox="0 0 38 48" aria-hidden="true"><path d="M19 47 C 12 36 3 29 3 18 A 16 16 0 1 1 35 18 C 35 29 26 36 19 47Z" fill="var(--cta)" stroke="var(--rcase)" stroke-width="2.5"/><circle cx="19" cy="18" r="6" fill="var(--rcase)"/></svg>';

function isaretEl(sec) {
  const el = document.createElement('div');
  el.className = 'mk';
  if (sec.tur === 'arac') {
    el.classList.add('mk-arac');
    if (UST[sec.sinif]) {
      // gerçek araç görseli; renk verilmişse (kendi aracın, meşgul/boş durumu) etrafında o renkte hale olur
      el.classList.add('gorsel');
      el.innerHTML = `<img src="${UST[sec.sinif]}" alt="" draggable="false">`;
      if (sec.renk) { el.classList.add('hale'); el.style.setProperty('--hale', sec.renk); }
    } else el.innerHTML = aracSvg(sec.sinif, sec.renk);
  }
  else if (sec.tur === 'ben') el.classList.add('mk-ben');
  else if (sec.tur === 'alis') el.classList.add('mk-alis');
  else if (sec.tur === 'varis') { el.classList.add('mk-varis'); el.innerHTML = VARIS_SVG; }
  else if (sec.tur === 'etiket') { el.classList.add('mk-etiket'); el.textContent = sec.metin || ''; }
  else if (sec.tur === 'alisetiket') el.classList.add('mk-ae');
  else if (sec.tur === 'radar') { el.classList.add('mk-radar'); el.innerHTML = '<span></span><span></span><span></span>'; }
  return el;
}
const temizle = m => String(m ?? '').replace(/[<>&"]/g, '');
// konum dışındaki değişiklikler: araç yönü, alış etiketindeki süre ve yazı
const aciAyarla = (el, sec) => {
  if (sec.tur === 'arac') {
    // en kısa yönden dönsün (350° → 10° arası tam tur atmasın)
    const once = Number(el.dataset.aci || 0), hedef = Number(sec.yon) || 0;
    const aci = once + ((((hedef - once) % 360) + 540) % 360) - 180;
    el.dataset.aci = aci;
    el.firstElementChild.style.transform = `rotate(${Math.round(aci)}deg)`;
  }
  else if (sec.tur === 'alisetiket') {
    const v = `${sec.eta ?? ''}|${sec.metin ?? ''}`;
    if (el.dataset.v === v) return;
    el.dataset.v = v;
    el.innerHTML = `<span class="ae">${sec.eta != null ? `<span class="ae-k"><b>${temizle(sec.eta)}</b>dk</span>` : ''}<span class="ae-m">${temizle(sec.metin || 'Alış noktası')}</span></span><i class="ae-c"></i><i class="ae-n"></i>`;
  }
};

/* ---------------- Google ---------------- */
let googleSoz;
export function googleYukle() {
  if (!GMAPS_KEY) return Promise.reject(new Error('Google Maps anahtarı yok'));
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google);
  googleSoz ||= new Promise((res, rej) => {
    window.__gmapsHazir = () => res(window.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GMAPS_KEY)}&v=weekly&language=tr&region=TR&loading=async&callback=__gmapsHazir`;
    s.async = true;
    s.onerror = () => rej(new Error('Google Maps yüklenemedi'));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('Google Maps zaman aşımı')), 15000);
  });
  return googleSoz;
}

const STIL = {
  light: [
    { elementType: 'geometry', stylers: [{ color: '#EFF2EF' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#4F5751' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
    { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#CDEFD5' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
    { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
    { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#D5DCD5' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CDE3F0' }] }
  ],
  dark: [
    { elementType: 'geometry', stylers: [{ color: '#111411' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#9AA39C' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#111411' }] },
    { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#10291A' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#252A26' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1A1E1A' }] },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2F352F' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0E2230' }] }
  ]
};

async function googleHarita(el, { merkez, zoom }) {
  const g = await googleYukle();
  const { Map: GHarita } = await g.maps.importLibrary('maps');
  const map = new GHarita(el, {
    center: merkez, zoom, disableDefaultUI: true, gestureHandling: 'greedy', clickableIcons: false,
    keyboardShortcuts: false, styles: STIL[koyuMu() ? 'dark' : 'light'], backgroundColor: koyuMu() ? '#111411' : '#EFF2EF'
  });
  window.addEventListener('tema', e => map.setOptions({ styles: STIL[e.detail], backgroundColor: e.detail === 'dark' ? '#111411' : '#EFF2EF' }));

  class Html extends g.maps.OverlayView {
    constructor(p, e) { super(); this.p = p; this.e = e; }
    onAdd() { this.getPanes().overlayMouseTarget.appendChild(this.e); }
    draw() {
      const pr = this.getProjection();
      if (!pr) return;
      const x = pr.fromLatLngToDivPixel(new g.maps.LatLng(this.p.lat, this.p.lng));
      this.e.style.left = x.x + 'px';
      this.e.style.top = x.y + 'px';
    }
    onRemove() { this.e.remove(); }
  }
  const isaretler = new globalThis.Map();
  const rotalar = new globalThis.Map();
  const tasi = (m, hedef) => {
    const bas = { ...m.p }, t0 = performance.now(), sure = 900;
    cancelAnimationFrame(m.raf);
    const adim = t => {
      const k = Math.min(1, (t - t0) / sure);
      m.p = { lat: bas.lat + (hedef.lat - bas.lat) * k, lng: bas.lng + (hedef.lng - bas.lng) * k };
      m.draw();
      if (k < 1) m.raf = requestAnimationFrame(adim);
    };
    m.raf = requestAnimationFrame(adim);
  };
  return {
    google: true,
    merkez: () => { const c = map.getCenter(); return { lat: c.lat(), lng: c.lng() }; },
    merkezle: (p, z) => { map.panTo(p); if (z) map.setZoom(z); },
    sigdir(noktalar, b = {}) {
      let n = noktalar.filter(Boolean);
      if (!n.length) return;
      if (n.length === 1) n = [{ lat: n[0].lat - 0.004, lng: n[0].lng - 0.004 }, { lat: n[0].lat + 0.004, lng: n[0].lng + 0.004 }];
      const bb = new g.maps.LatLngBounds();
      n.forEach(p => bb.extend(p));
      map.fitBounds(bb, { top: b.ust ?? 90, bottom: b.alt ?? 60, left: b.sol ?? 40, right: b.sag ?? 40 });
    },
    isaret(id, p, sec) {
      let m = isaretler.get(id);
      if (!m) { m = new Html(p, isaretEl(sec)); m.setMap(map); isaretler.set(id, m); }
      else if (sec.tur === 'arac') tasi(m, p);
      else { m.p = p; m.draw(); }
      aciAyarla(m.e, sec);
    },
    isaretSil(id) { const m = isaretler.get(id); if (m) { m.setMap(null); isaretler.delete(id); } },
    isaretler: () => [...isaretler.keys()],
    rota(id, yol, sec = {}) {
      this.rotaSil(id);
      const css = getComputedStyle(document.body);
      const alt = new g.maps.Polyline({ path: yol, map, strokeColor: css.getPropertyValue('--rcase').trim() || '#fff', strokeWeight: sec.kesik ? 0 : 9, strokeOpacity: 1, zIndex: 1 });
      const ust = new g.maps.Polyline({
        path: yol, map, strokeColor: sec.kesik ? css.getPropertyValue('--ink').trim() : css.getPropertyValue('--route').trim() || '#00B84A',
        strokeWeight: sec.kesik ? 0 : 5, zIndex: 2,
        icons: sec.kesik ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.7, scale: 3 }, offset: '0', repeat: '12px' }] : undefined, strokeOpacity: sec.kesik ? 0 : 1
      });
      rotalar.set(id, [alt, ust]);
    },
    rotaSil(id) { (rotalar.get(id) || []).forEach(p => p.setMap(null)); rotalar.delete(id); },
    hareketBitince(cb) { map.addListener('idle', () => cb(this.merkez())); },
    hareketBasinca(cb) { map.addListener('dragstart', cb); },
    zoom: () => map.getZoom()
  };
}

/* ---------------- Yedek harita (anahtar yokken) ---------------- */
function yedekHarita(el, { merkez, zoom, yerler = DENEME_YERLER }) {
  el.innerHTML = '';
  el.style.overflow = 'hidden';
  el.style.touchAction = 'none';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  const kat = document.createElement('div');
  kat.style.cssText = 'position:absolute;inset:0';
  el.append(svg, kat);
  const not = document.createElement('div');
  not.className = 'harita-not';
  not.textContent = 'Temsili harita · Google Maps bağlanınca gerçek harita görünür';
  el.appendChild(not);
  let c = { ...merkez }, z = zoom;
  const isaretler = new globalThis.Map(), rotalar = new globalThis.Map();
  const bitis = [], baslama = [];
  const mpp = () => 156543.03392 * Math.cos(c.lat * Math.PI / 180) / 2 ** z;
  const boyut = () => ({ w: el.clientWidth || 390, h: el.clientHeight || 700 });
  const mLat = 111320, mLng = () => 111320 * Math.cos(c.lat * Math.PI / 180);
  const xy = p => { const { w, h } = boyut(); return { x: w / 2 + ((p.lng - c.lng) * mLng()) / mpp(), y: h / 2 - ((p.lat - c.lat) * mLat) / mpp() }; };
  const ll = (x, y) => { const { w, h } = boyut(); return { lat: c.lat - ((y - h / 2) * mpp()) / mLat, lng: c.lng + ((x - w / 2) * mpp()) / mLng() }; };
  const NS = 'http://www.w3.org/2000/svg';
  function ciz() {
    const { w, h } = boyut();
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const px = (X, Y) => xy(konum(X, Y));
    let icerik = sehirSvg(metre(ll(0, h)), metre(ll(w, 0)), px, mpp());
    if (z >= 13) for (const y of yerler) {
      const p = xy(y);
      if (p.x < -80 || p.y < -30 || p.x > w + 80 || p.y > h + 30) continue;
      icerik += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="var(--mut)"/><text x="${(p.x + 7).toFixed(1)}" y="${(p.y + 4).toFixed(1)}" font-size="12" font-weight="700" fill="var(--sub)" stroke="var(--map)" stroke-width="3" paint-order="stroke">${y.ad.replace(/[<&]/g, '')}</text>`;
    }
    for (const [, r] of rotalar) {
      const d = r.yol.map((p, i) => { const q = xy(p); return (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' ');
      if (r.sec.kesik) icerik += `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 9" opacity=".7"/>`;
      else icerik += `<path d="${d}" fill="none" stroke="var(--rcase)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="var(--route)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    svg.innerHTML = icerik;
    for (const [, m] of isaretler) { const p = xy(m.p); m.el.style.left = p.x + 'px'; m.el.style.top = p.y + 'px'; }
  }
  let surukle = null, iki = null;
  const noktalar = new globalThis.Map();
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture?.(e.pointerId);
    noktalar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (noktalar.size === 1) { surukle = { x: e.clientX, y: e.clientY, c: { ...c } }; baslama.forEach(f => f()); }
    if (noktalar.size === 2) { const [a, b] = [...noktalar.values()]; iki = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; }
  });
  el.addEventListener('pointermove', e => {
    if (!noktalar.has(e.pointerId)) return;
    noktalar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (noktalar.size === 2 && iki) {
      const [a, b] = [...noktalar.values()];
      z = Math.min(19, Math.max(10, iki.z + Math.log2(Math.hypot(a.x - b.x, a.y - b.y) / iki.d)));
      ciz();
    } else if (surukle) {
      const m = mpp();
      c = { lat: surukle.c.lat + ((e.clientY - surukle.y) * m) / mLat, lng: surukle.c.lng - ((e.clientX - surukle.x) * m) / mLng() };
      ciz();
    }
  });
  const birak = e => {
    noktalar.delete(e.pointerId);
    if (noktalar.size < 2) iki = null;
    if (!noktalar.size && surukle) { surukle = null; bitis.forEach(f => f({ ...c })); }
  };
  el.addEventListener('pointerup', birak);
  el.addEventListener('pointercancel', birak);
  el.addEventListener('wheel', e => { e.preventDefault(); z = Math.min(19, Math.max(10, z - Math.sign(e.deltaY) * 0.5)); ciz(); bitis.forEach(f => f({ ...c })); }, { passive: false });
  new ResizeObserver(ciz).observe(el);
  const animasyon = (m, hedef) => {
    const bas = { ...m.p }, t0 = performance.now();
    cancelAnimationFrame(m.raf);
    const adim = t => {
      const k = Math.min(1, (t - t0) / 900);
      m.p = { lat: bas.lat + (hedef.lat - bas.lat) * k, lng: bas.lng + (hedef.lng - bas.lng) * k };
      const q = xy(m.p); m.el.style.left = q.x + 'px'; m.el.style.top = q.y + 'px';
      if (k < 1) m.raf = requestAnimationFrame(adim);
    };
    m.raf = requestAnimationFrame(adim);
  };
  ciz();
  return {
    google: false,
    merkez: () => ({ ...c }),
    merkezle(p, zz) { c = { ...p }; if (zz) z = zz; ciz(); bitis.forEach(f => f({ ...c })); },
    sigdir(n0, b = {}) {
      let n = n0.filter(Boolean);
      if (!n.length) return;
      if (n.length === 1) n = [{ lat: n[0].lat - 0.004, lng: n[0].lng - 0.004 }, { lat: n[0].lat + 0.004, lng: n[0].lng + 0.004 }];
      const { w, h } = boyut();
      const ust = b.ust ?? 90, alt = b.alt ?? 60, sol = b.sol ?? 40, sag = b.sag ?? 40;
      const la = n.map(p => p.lat), lo = n.map(p => p.lng);
      const mn = { lat: Math.min(...la), lng: Math.min(...lo) }, mx = { lat: Math.max(...la), lng: Math.max(...lo) };
      const ort = (mn.lat + mx.lat) / 2;
      const gW = (mx.lng - mn.lng) * 111320 * Math.cos(ort * Math.PI / 180), gH = (mx.lat - mn.lat) * 111320;
      const m = Math.max(gW / Math.max(40, w - sol - sag), gH / Math.max(40, h - ust - alt), 1.2);
      z = Math.min(17, Math.log2(156543.03392 * Math.cos(ort * Math.PI / 180) / m));
      c = { lat: ort, lng: (mn.lng + mx.lng) / 2 };
      c = ll(w / 2 + (sag - sol) / 2, h / 2 + (alt - ust) / 2);
      ciz();
      bitis.forEach(f => f({ ...c }));
    },
    isaret(id, p, sec) {
      let m = isaretler.get(id);
      if (!m) { m = { p: { ...p }, el: isaretEl(sec) }; kat.appendChild(m.el); isaretler.set(id, m); const q = xy(p); m.el.style.left = q.x + 'px'; m.el.style.top = q.y + 'px'; }
      else if (sec.tur === 'arac') animasyon(m, p);
      else { m.p = { ...p }; const q = xy(p); m.el.style.left = q.x + 'px'; m.el.style.top = q.y + 'px'; }
      aciAyarla(m.el, sec);
    },
    isaretSil(id) { const m = isaretler.get(id); if (m) { cancelAnimationFrame(m.raf); m.el.remove(); isaretler.delete(id); } },
    isaretler: () => [...isaretler.keys()],
    rota(id, yol, sec = {}) { rotalar.set(id, { yol, sec }); ciz(); },
    rotaSil(id) { rotalar.delete(id); ciz(); },
    hareketBitince(cb) { bitis.push(cb); },
    hareketBasinca(cb) { baslama.push(cb); },
    zoom: () => z
  };
}

export async function haritaOlustur(el, secenek) {
  const s = { zoom: 14, ...secenek };
  if (GMAPS_KEY) {
    try { return await googleHarita(el, s); }
    catch (e) { console.warn('Google Maps açılamadı, yedek harita kullanılıyor', e); }
  }
  return yedekHarita(el, s);
}
