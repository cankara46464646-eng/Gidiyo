// Telefon özellikleri: konum, bildirim, dış bağlantılar, ekranı açık tutma.
// iPhone/Android uygulamasında Capacitor eklentileri, tarayıcıda web API'leri kullanılır.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const yerel = Capacitor.isNativePlatform();
const konumCevir = p => ({ lat: p.coords.latitude, lng: p.coords.longitude, yon: p.coords.heading || 0, hassasiyet: p.coords.accuracy || 0 });

export async function konumAl({ zamanAsimi = 12000 } = {}) {
  if (yerel) {
    const { Geolocation } = await import('@capacitor/geolocation');
    const izin = await Geolocation.checkPermissions();
    if (izin.location !== 'granted') await Geolocation.requestPermissions();
    return konumCevir(await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: zamanAsimi }));
  }
  return new Promise((res, rej) => {
    if (!navigator.geolocation) { rej(new Error('Bu cihazda konum alınamıyor.')); return; }
    navigator.geolocation.getCurrentPosition(p => res(konumCevir(p)), e => rej(e), { enableHighAccuracy: true, timeout: zamanAsimi, maximumAge: 15000 });
  });
}

// arkaPlan: sürücü çevrimiçiyken başka uygulamaya (ör. yol tarifi) geçse de konum gönderilmeye devam eder.
// iPhone'da üstte mavi konum göstergesi, Android'de "Konum paylaşımı" bildirimi görünür.
let arkaPlanEklentisi;
export async function konumIzle(cb, { arkaPlan = false, izinYok } = {}) {
  if (yerel && arkaPlan) {
    try {
      arkaPlanEklentisi ||= registerPlugin('BackgroundGeolocation');
      const id = await arkaPlanEklentisi.addWatcher({
        backgroundTitle: 'Gidiyo Sürücü çevrimiçi',
        backgroundMessage: 'Yakındaki talepler ve yolculuk takibi için konumun paylaşılıyor.',
        requestPermissions: true, stale: false, distanceFilter: 15
      }, (l, hata) => {
        if (hata) { if (hata.code === 'NOT_AUTHORIZED') izinYok?.(); return; }
        if (l) cb({ lat: l.latitude, lng: l.longitude, yon: l.bearing || 0, hassasiyet: l.accuracy || 0 });
      });
      return () => arkaPlanEklentisi.removeWatcher({ id });
    } catch (e) { console.warn('Arka plan konumu açılamadı, normal konum kullanılıyor', e); }
  }
  if (yerel) {
    const { Geolocation } = await import('@capacitor/geolocation');
    const id = await Geolocation.watchPosition({ enableHighAccuracy: true }, p => { if (p) cb(konumCevir(p)); });
    return () => Geolocation.clearWatch({ id });
  }
  if (!navigator.geolocation) return () => {};
  const id = navigator.geolocation.watchPosition(p => cb(konumCevir(p)), () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
  return () => navigator.geolocation.clearWatch(id);
}

// Bildirim izni alır ve FCM anahtarını kaydet(token) ile saklar. Gelen bildirimde dokununca ac(veri) çalışır.
export async function bildirimBaslat(kaydet, ac) {
  if (!yerel) return;
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    let izin = await FirebaseMessaging.checkPermissions();
    if (izin.receive === 'prompt' || izin.receive === 'prompt-with-rationale') izin = await FirebaseMessaging.requestPermissions();
    if (izin.receive !== 'granted') return;
    const { token } = await FirebaseMessaging.getToken();
    if (token) await kaydet(token);
    await FirebaseMessaging.addListener('tokenReceived', e => kaydet(e.token));
    await FirebaseMessaging.addListener('notificationActionPerformed', e => ac?.(e.notification?.data || {}));
  } catch (e) { console.warn('Bildirim açılamadı', e); }
}

export async function disAc(url) {
  if (yerel) { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url, presentationStyle: 'popover' }); return; }
  const w = window.open(url, '_blank', 'noopener');
  if (!w) location.href = url;
}
export async function tarayiciKapat() {
  if (yerel) { try { const { Browser } = await import('@capacitor/browser'); await Browser.close(); } catch { /* açık değil */ } }
}
export async function uygulamaAc(url) {
  if (yerel) {
    try { const { AppLauncher } = await import('@capacitor/app-launcher'); await AppLauncher.openUrl({ url }); return; } catch { /* yedek */ }
  }
  window.open(url, '_blank', 'noopener') || (location.href = url);
}
export const ara = tel => { location.href = 'tel:' + String(tel || '').replace(/[^\d+]/g, ''); };
export const navigasyon = p => uygulamaAc(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`);

export async function ekranAcik(acik) {
  if (!yerel) return;
  try {
    const { KeepAwake } = await import('@capacitor-community/keep-awake');
    if (acik) await KeepAwake.keepAwake(); else await KeepAwake.allowSleep();
  } catch { /* desteklenmiyor */ }
}

// Uygulamaya derin bağlantıyla dönüldüğünde (ör. iyzico ödemesinden sonra) çağrılır.
export async function derinBaglanti(cb) {
  if (!yerel) return;
  const { App } = await import('@capacitor/app');
  App.addListener('appUrlOpen', e => cb(e.url));
}
export async function onePlanaGelince(cb) {
  if (yerel) { const { App } = await import('@capacitor/app'); App.addListener('appStateChange', s => { if (s.isActive) cb(); }); }
  else document.addEventListener('visibilitychange', () => { if (!document.hidden) cb(); });
}
export async function konumAyarlariniAc() {
  if (!yerel) return;
  try { (arkaPlanEklentisi ||= registerPlugin('BackgroundGeolocation')).openSettings(); } catch { /* yok */ }
}
