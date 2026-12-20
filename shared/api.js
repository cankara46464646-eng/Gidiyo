// Uygulamalar sunucuya bu arayüzle erişir. Firebase ayarı yoksa deneme modu (bellek içi sunucu) çalışır.
//   onAuth(cb), sendOtp(tel), verifyOtp(tel, kod, app), signOut()
//   watchConfig(cb), saveConfig(cfg)
//   call(ad, veri): sunucu işlemleri (quote, createTrip, acceptTrip ...)
//   watchDoc(yol, cb), watchQuery(koleksiyon, kosullar, secenek, cb), getQuery(...)
//   updateDoc(yol, yama), upload(yol, dosya), fileUrl(yol)
import { DENEME } from './env.js';

let api;
export async function apiYukle(app) {
  if (api) return api;
  api = DENEME ? (await import('./api-deneme.js')).olustur(app) : (await import('./api-firebase.js')).olustur(app);
  await api.baslat?.();
  return api;
}
