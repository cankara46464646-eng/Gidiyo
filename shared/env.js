// Ortam ayarları (.env dosyasından, VITE_ ile başlayanlar)
const e = import.meta.env;
export const FIREBASE = e.VITE_FB_API_KEY ? {
  apiKey: e.VITE_FB_API_KEY,
  authDomain: e.VITE_FB_AUTH_DOMAIN,
  projectId: e.VITE_FB_PROJECT_ID,
  storageBucket: e.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: e.VITE_FB_SENDER_ID,
  appId: e.VITE_FB_APP_ID
} : null;
export const FN_BOLGE = e.VITE_FN_REGION || 'europe-west1';
export const GMAPS_KEY = e.VITE_GMAPS_KEY || '';
export const VAPID = e.VITE_FB_VAPID || '';
let deneme = !FIREBASE;
try { if (new URLSearchParams(location.search).has('deneme')) deneme = true; } catch { /* yok */ }
export const DENEME = deneme;
const projeWeb = FIREBASE?.projectId ? `https://${FIREBASE.projectId}.web.app` : '';
// Paylaşılan bağlantılar (takip, yasal metinler) her zaman web sitesini gösterir; telefon uygulamasının içini değil.
export const WEB_URL = (e.VITE_WEB_URL || projeWeb || (typeof location !== 'undefined' ? location.origin : '')).replace(/\/$/, '');
export const YASAL_URL = e.VITE_WEB_URL || projeWeb ? `${WEB_URL}/yasal/` : '../yasal/index.html';
export const SURUM = '1.0.0';
