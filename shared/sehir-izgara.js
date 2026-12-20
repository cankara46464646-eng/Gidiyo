// Temsili şehir dokusu: Google Haritalar yokken (deneme, anahtar girilmemişken) haritada sokaklar, parklar ve dere çizilir.
// Deneme sunucusu da araç rotalarını aynı sokaklardan geçirir, böylece araçlar yolların üstünde ilerler.
const O = { lat: 37.5753, lng: 36.9228 };           // sabit başlangıç noktası (tüm sayfalarda aynı)
const M_LAT = 111320, M_LNG = 111320 * Math.cos(O.lat * Math.PI / 180);
export const ADIM = 170;                              // sokak aralığı (metre)
export const ANA = 4;                                 // her 4 sokaktan biri ana cadde

// sabit sözde rastgele sayı (aynı girdi → aynı sonuç)
export function hs(a, b = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const metre = p => ({ X: (p.lng - O.lng) * M_LNG, Y: (p.lat - O.lat) * M_LAT });
export const konum = (X, Y) => ({ lat: O.lat + Y / M_LAT, lng: O.lng + X / M_LNG });
export const sutunX = i => i * ADIM + (hs(i, 11) - 0.5) * 70;   // dikey sokaklar
export const satirY = j => j * ADIM + (hs(j, 23) - 0.5) * 70;   // yatay sokaklar
// dikey ara sokaklarda yer yer kesinti olur; yatay sokaklar ve ana caddeler kesintisizdir
export const dikeyBosluk = (i, j) => i % ANA !== 0 && hs(i * 13 + 1, j * 29 + 5) < 0.14;
export const park = (i, j) => hs(i * 31 + 7, j * 17 + 3) < 0.065;
export const dereY = X => 700 * Math.sin(X / 1900) - 1750 + 220 * Math.sin(X / 530);

const yakinSutun = X => Math.round(X / ADIM);
const yakinSatir = Y => Math.round(Y / ADIM);

// İki nokta arasında sokakları izleyen rota (lat/lng listesi)
export function sokakRotasi(a, b) {
  const A = metre(a), B = metre(b);
  const ia = yakinSutun(A.X), ja = yakinSatir(A.Y), ib = yakinSutun(B.X), jb = yakinSatir(B.Y);
  const im = Math.round(ib / ANA) * ANA;              // varışa yakın ana cadde
  const n = [
    [A.X, A.Y],
    [sutunX(ia), satirY(ja)],
    [sutunX(im), satirY(ja)],
    [sutunX(im), satirY(jb)],
    [sutunX(ib), satirY(jb)],
    [B.X, B.Y]
  ];
  const yol = [];
  for (const [X, Y] of n) {
    const s = yol.at(-1);
    if (s && Math.abs(s[0] - X) < 1 && Math.abs(s[1] - Y) < 1) continue;
    yol.push([X, Y]);
  }
  // araçlar eşit hızla ilerlesin diye yol ~40 metrelik parçalara bölünür
  let m = 0;
  const sik = [yol[0]];
  for (let k = 1; k < yol.length; k++) {
    const [x0, y0] = yol[k - 1], [x1, y1] = yol[k], u = Math.hypot(x1 - x0, y1 - y0);
    m += u;
    const n = Math.max(1, Math.ceil(u / 40));
    for (let t = 1; t <= n; t++) sik.push([x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n]);
  }
  return { yol: sik.map(([X, Y]) => konum(X, Y)), km: Math.round(m / 100) / 10 };
}

// Görünen alan için SVG içeriği (px = metreyi ekrana çeviren işlev, mpp = piksel başına metre)
export function sehirSvg(alt, ust, px, mpp) {
  const i0 = Math.floor(alt.X / ADIM) - 1, i1 = Math.ceil(ust.X / ADIM) + 1;
  const j0 = Math.floor(alt.Y / ADIM) - 1, j1 = Math.ceil(ust.Y / ADIM) + 1;
  const kaba = mpp > 14;                               // uzaktan bakınca yalnız ana caddeler
  const P = (X, Y) => { const p = px(X, Y); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; };
  let parklar = '', ara = '', ana = '';
  if (!kaba) {
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      if (!park(i, j)) continue;
      const x0 = sutunX(i) + 10, x1 = sutunX(i + 1) - 10, y0 = satirY(j) + 10, y1 = satirY(j + 1) - 10;
      parklar += `M${P(x0, y0)}L${P(x1, y0)}L${P(x1, y1)}L${P(x0, y1)}Z`;
    }
  }
  for (let i = i0; i <= i1; i++) {
    const anaMi = i % ANA === 0;
    if (kaba && !anaMi) continue;
    if (anaMi) { ana += `M${P(sutunX(i), satirY(j0))}L${P(sutunX(i), satirY(j1))}`; continue; }
    for (let j = j0; j < j1; j++) if (!dikeyBosluk(i, j)) ara += `M${P(sutunX(i), satirY(j))}L${P(sutunX(i), satirY(j + 1))}`;
  }
  for (let j = j0; j <= j1; j++) {
    const anaMi = j % ANA === 0;
    if (kaba && !anaMi) continue;
    const d = `M${P(sutunX(i0), satirY(j))}L${P(sutunX(i1), satirY(j))}`;
    if (anaMi) ana += d; else ara += d;
  }
  // çapraz bulvar
  ana += `M${P(-9000, -5200)}L${P(9000, 5200)}`;
  // dere
  let dere = '';
  const adim = Math.max(30, mpp * 6);
  for (let X = alt.X - 400; X <= ust.X + 400; X += adim) dere += `${dere ? 'L' : 'M'}${P(X, dereY(X))}`;
  const aW = Math.max(1.4, 11 / mpp), nW = Math.max(3, 20 / mpp), dW = Math.max(5, 55 / mpp);
  return `<path d="${parklar}" fill="var(--park)"/>`
    + `<path d="${dere}" fill="none" stroke="var(--water)" stroke-width="${dW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="${ana}" fill="none" stroke="var(--roadE)" stroke-width="${(nW + 2).toFixed(1)}" stroke-linecap="round"/>`
    + `<path d="${ara}" fill="none" stroke="var(--road)" stroke-width="${aW.toFixed(1)}" stroke-linecap="round"/>`
    + `<path d="${ana}" fill="none" stroke="var(--road)" stroke-width="${nW.toFixed(1)}" stroke-linecap="round"/>`;
}
