// Adres arama ve konumdan adres bulma. Google Places (New) varsa onu, yoksa deneme listesini kullanır.
import { googleYukle } from './harita.js';
import { GMAPS_KEY } from './env.js';
import { kmArasi } from '../functions/src/core.js';

import { DENEME_YERLER } from './yer-listesi.js';
export { DENEME_YERLER };

let oturum = null;
const yerelAra = (s, yakin) => {
  const k = s.toLocaleLowerCase('tr');
  return DENEME_YERLER.filter(y => !k || (y.ad + ' ' + y.alt).toLocaleLowerCase('tr').includes(k))
    .map(y => ({ ...y, km: yakin ? kmArasi(yakin, y) : null }));
};
export async function yerAra(q, yakin) {
  const s = q.trim();
  if (!GMAPS_KEY) return yerelAra(s, yakin);
  if (s.length < 2) return [];
  try { return await googleAra(s, yakin); }
  catch (e) { console.warn('Google adres araması olmadı, yerel liste kullanılıyor', e); return yerelAra(s, yakin); }
}
async function googleAra(s, yakin) {
  const g = await googleYukle();
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await g.maps.importLibrary('places');
  oturum ||= new AutocompleteSessionToken();
  const r = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: s, sessionToken: oturum, language: 'tr', region: 'tr', includedRegionCodes: ['tr'],
    ...(yakin ? { locationBias: { center: yakin, radius: 30000 }, origin: yakin } : {})
  });
  return r.suggestions.map(x => x.placePrediction).filter(Boolean).map(p => ({
    id: p.placeId, ad: p.mainText?.text || p.text?.text || '', alt: p.secondaryText?.text || '',
    km: p.distanceMeters ? p.distanceMeters / 1000 : null, tahmin: p, ikon: 'map-pin'
  }));
}

export async function yerDetay(y) {
  if (y.lat != null) return { lat: y.lat, lng: y.lng, ad: y.ad, adres: y.alt ? `${y.ad}, ${y.alt}` : y.ad };
  const yer = y.tahmin.toPlace();
  await yer.fetchFields({ fields: ['location', 'displayName', 'formattedAddress'] });
  oturum = null;
  return { lat: yer.location.lat(), lng: yer.location.lng(), ad: yer.displayName || y.ad, adres: kisalt(yer.formattedAddress) || y.ad };
}

const kisalt = a => String(a || '').replace(/,?\s*Türkiye$/i, '').split(',').slice(0, 2).join(',').trim();

const yerelAdres = p => {
  const en = DENEME_YERLER.map(y => ({ y, d: kmArasi(p, y) })).sort((a, b) => a.d - b.d)[0];
  return en && en.d < 0.4 ? en.y.ad : en ? `${en.y.ad} yakını` : 'Seçilen konum';
};
export async function adresBul(p) {
  if (!GMAPS_KEY) return yerelAdres(p);
  try {
    const g = await googleYukle();
    const { Geocoder } = await g.maps.importLibrary('geocoding');
    const r = await new Geocoder().geocode({ location: p, language: 'tr' });
    const sonuc = r.results.find(x => !x.types.includes('plus_code')) || r.results[0];
    return kisalt(sonuc?.formatted_address) || yerelAdres(p);
  } catch { return yerelAdres(p); }
}
