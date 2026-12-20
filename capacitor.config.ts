// İki ayrı telefon uygulaması tek kod tabanından çıkar. Hangisi derlenecekse APP ile seçilir:
//   APP=yolcu npx cap sync    → Gidiyo (yolcu)
//   APP=surucu npx cap sync   → Gidiyo Sürücü
// Telefon projeleri native/<uygulama>/ios ve native/<uygulama>/android klasörlerindedir.
import type { CapacitorConfig } from '@capacitor/cli';

const app = process.env.APP === 'surucu' ? 'surucu' : 'yolcu';
const ortak = ['@capacitor/app', '@capacitor/browser', '@capacitor/app-launcher', '@capacitor/geolocation', '@capacitor-firebase/messaging', '@capacitor-community/keep-awake'];
const ayar = {
  yolcu: { appId: 'com.gidiyo.app', appName: 'Gidiyo', renk: '#00E05A', eklentiler: ortak },
  surucu: { appId: 'com.gidiyo.surucu', appName: 'Gidiyo Sürücü', renk: '#000000', eklentiler: [...ortak, '@capacitor-community/background-geolocation'] }
}[app];

const config: CapacitorConfig = {
  appId: ayar.appId,
  appName: ayar.appName,
  webDir: `dist/${app}`,
  backgroundColor: ayar.renk,
  includePlugins: ayar.eklentiler,
  ios: { path: `native/${app}/ios`, contentInset: 'never', backgroundColor: ayar.renk, scheme: 'Gidiyo' },
  // Sürücü uygulaması arka planda konum gönderir; Android'de 5 dakika sonra kesilmemesi için eski köprü kullanılır.
  android: { path: `native/${app}/android`, backgroundColor: ayar.renk, useLegacyBridge: app === 'surucu' },
  plugins: {
    FirebaseMessaging: { presentationOptions: ['alert', 'sound', 'badge'] }
  }
};

export default config;
