// Deneme modunda rota: Google anahtarı varsa gerçek sokakları izleyen Google Routes rotası,
// yoksa (ya da istek olmazsa) temsili haritadaki sokak rotası.
// Gerçek modda rotayı sunucu (Cloud Functions) hesaplar; bu dosya yalnızca deneme modunda kullanılır.
import { GMAPS_KEY } from './env.js';
import { sokakRotasi } from './sehir-izgara.js';
import { polylineCoz } from './harita.js';

export const gercekHarita = !!GMAPS_KEY;
const onbellek = new Map();
let istekSayisi = 0;
const ISTEK_SINIRI = 400; // bir oturumda en fazla bu kadar ücretli rota isteği (deneme sürerken fatura büyümesin)

const metreArasi = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
};
// Araç eşit hızla ilerlesin diye noktaları ~40 m aralıklara böler
export function sikla(yol, adim = 40) {
  if (yol.length < 2) return yol;
  const s = [yol[0]];
  for (let k = 1; k < yol.length; k++) {
    const a = yol[k - 1], b = yol[k], n = Math.max(1, Math.ceil(metreArasi(a, b) / adim));
    for (let t = 1; t <= n; t++) s.push({ lat: a.lat + ((b.lat - a.lat) * t) / n, lng: a.lng + ((b.lng - a.lng) * t) / n });
  }
  return s;
}
const anahtar = (a, b) => [a.lat, a.lng, b.lat, b.lng].map(v => v.toFixed(4)).join(',');

async function googleRota(a, b) {
  const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GMAPS_KEY, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline' },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
      destination: { location: { latLng: { latitude: b.lat, longitude: b.lng } } },
      travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE', languageCode: 'tr-TR', units: 'METRIC'
    })
  });
  if (!r.ok) throw new Error('Routes ' + r.status);
  const ro = (await r.json()).routes?.[0];
  if (!ro?.polyline?.encodedPolyline) throw new Error('Rota yok');
  return { km: ro.distanceMeters / 1000, dk: parseInt(ro.duration, 10) / 60, path: sikla(polylineCoz(ro.polyline.encodedPolyline)) };
}

// { km, dk, path }
export async function denemeRotasi(a, b) {
  if (gercekHarita && istekSayisi < ISTEK_SINIRI) {
    const k = anahtar(a, b);
    if (onbellek.has(k)) return onbellek.get(k);
    try {
      istekSayisi++;
      const r = await googleRota(a, b);
      r.km = Math.max(0.3, r.km); r.dk += 1;
      onbellek.set(k, r);
      return r;
    } catch (e) { console.warn('Google rota alınamadı, yaklaşık rota kullanılıyor', e); }
  }
  if (gercekHarita) {
    // gerçek haritada temsili ızgara sokakları anlamsız: düz çizgi + yol payı
    const km = Math.max(0.3, (metreArasi(a, b) / 1000) * 1.3);
    return { km, dk: (km / 26) * 60 + 2, path: sikla([a, b]) };
  }
  const { yol, km } = sokakRotasi(a, b);
  return { km: Math.max(0.3, km), dk: (km / 26) * 60 + 2, path: yol };
}
