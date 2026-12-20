// Telefon projelerinin ayarlarını uygular. "npx cap add/sync" sonrasında çalıştırılır, kaç kez çalışırsa çalışsın sonuç aynıdır.
//   node scripts/native-ayarla.mjs            → iki uygulama
//   node scripts/native-ayarla.mjs surucu     → yalnızca sürücü uygulaması
// Yaptıkları: konum ve bildirim izin metinleri, arka plan konumu (sürücü), ödeme dönüşü bağlantısı (gidiyosurucu://),
// bildirim yetkisi, yalnızca dikey ekran ve iPhone, Firebase dosyası bağlantısı, Android bildirim ikonu ve imzalama.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as plistMod from 'plist';
const plist = plistMod.default || plistMod;
import xcodeMod from 'xcode';
const xcode = xcodeMod.default || xcodeMod;

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UYG = {
  yolcu: {
    ad: 'Gidiyo', renk: '#00E05A', sema: null, arkaPlanKonum: false,
    konum: 'Alış noktanı haritada göstermek ve yakındaki araçları bulmak için konumunu kullanırız.'
  },
  surucu: {
    ad: 'Gidiyo Sürücü', renk: '#000000', sema: 'gidiyosurucu', arkaPlanKonum: true,
    konum: 'Yakındaki talepleri göstermek ve yolcuya nerede olduğunu iletmek için konumunu kullanırız.',
    konumHer: 'Çevrimiçiyken yol tarifi için başka bir uygulamaya geçsen de yolcunun seni haritada görebilmesi için konumunu kullanırız. Çevrimdışı olunca konum paylaşılmaz.'
  }
};

const oku = p => fs.readFileSync(p, 'utf8');
const yaz = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const varMi = p => fs.existsSync(p);

function ios(app, u) {
  const kok = path.join(KOK, 'native', app, 'ios', 'App');
  if (!varMi(kok)) { console.log(`- ${app}: iOS projesi yok, atlandı`); return; }
  // Info.plist
  const ip = path.join(kok, 'App', 'Info.plist');
  const p = plist.parse(oku(ip));
  p.CFBundleDevelopmentRegion = 'tr';
  p.CFBundleDisplayName = u.ad;
  p.NSLocationWhenInUseUsageDescription = u.konum;
  if (u.konumHer) p.NSLocationAlwaysAndWhenInUseUsageDescription = u.konumHer; else delete p.NSLocationAlwaysAndWhenInUseUsageDescription;
  p.UIBackgroundModes = u.arkaPlanKonum ? ['location', 'remote-notification'] : ['remote-notification'];
  if (u.sema) p.CFBundleURLTypes = [{ CFBundleURLName: `com.gidiyo.${app}`, CFBundleURLSchemes: [u.sema] }];
  p.ITSAppUsesNonExemptEncryption = false;
  p.UIRequiredDeviceCapabilities = ['arm64'];
  p.UISupportedInterfaceOrientations = ['UIInterfaceOrientationPortrait'];
  delete p['UISupportedInterfaceOrientations~ipad'];
  yaz(ip, plist.build(p));
  // bildirim yetkisi (Xcode App Store paketinde "production" yapar)
  yaz(path.join(kok, 'App', 'App.entitlements'), plist.build({ 'aps-environment': 'development' }));
  // Xcode projesi
  const pp = path.join(kok, 'App.xcodeproj', 'project.pbxproj');
  const proje = xcode.project(pp); proje.parseSync();
  const ayarlar = proje.pbxXCBuildConfigurationSection();
  for (const k of Object.keys(ayarlar)) {
    const b = ayarlar[k]?.buildSettings;
    if (!b?.PRODUCT_BUNDLE_IDENTIFIER) continue; // yalnızca uygulama hedefi
    b.TARGETED_DEVICE_FAMILY = '1';
    b.CODE_SIGN_ENTITLEMENTS = 'App/App.entitlements';
    b.IPHONEOS_DEPLOYMENT_TARGET = '16.0';
  }
  // GoogleService-Info.plist dosyası projeye kaynak olarak eklenir (dosyanın kendisi derlemede gizli ayardan yazılır)
  const dosyaVar = Object.values(proje.pbxFileReferenceSection()).some(f => typeof f === 'object' && String(f.path || '').includes('GoogleService-Info.plist'));
  if (!dosyaVar) {
    const grup = proje.findPBXGroupKey({ name: 'App' }) || proje.findPBXGroupKey({ path: 'App' });
    proje.addResourceFile('GoogleService-Info.plist', { target: proje.getFirstTarget().uuid }, grup);
  }
  fs.writeFileSync(pp, proje.writeSync().replace(/ explicitFileType = undefined;/g, '').replace(/ includeInIndex = 0;/g, ''));
  // AppDelegate: Firebase bildirimleri
  const ap = path.join(kok, 'App', 'AppDelegate.swift');
  let a = oku(ap);
  if (!a.includes('FirebaseMessagingPlugin')) {
    a = a.replace('import Capacitor\n', 'import Capacitor\nimport FirebaseMessagingPlugin\n');
    const ek = `
    // Firebase bildirimleri (FCM)
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        FirebaseMessagingPlugin.handleRemoteNotificationReceived(userInfo, completionHandler: completionHandler)
    }
}
`;
    const son = a.lastIndexOf('}');
    a = a.slice(0, son).replace(/\s*$/, '\n') + ek;
    yaz(ap, a);
  }
  console.log(`✓ ${app}: iOS ayarlandı`);
}

function android(app, u) {
  const kok = path.join(KOK, 'native', app, 'android');
  if (!varMi(kok)) { console.log(`- ${app}: Android projesi yok, atlandı`); return; }
  const res = path.join(kok, 'app', 'src', 'main', 'res');
  // bildirim ikonu (beyaz sembol, saydam zemin)
  const ikon = path.join(KOK, 'resources', 'bildirim-ikonu');
  for (const d of fs.readdirSync(ikon)) fs.cpSync(path.join(ikon, d), path.join(res, d), { recursive: true });
  // renk ve arka plan konumu bildirim metinleri
  yaz(path.join(res, 'values', 'gidiyo.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="gidiyo_yesil">#00E05A</color>
    <string name="capacitor_background_geolocation_notification_channel_name">Konum paylaşımı</string>
    <string name="capacitor_background_geolocation_notification_icon">drawable/ic_bildirim</string>
    <string name="capacitor_background_geolocation_notification_color">#00E05A</string>
</resources>
`);
  // AndroidManifest
  const mp = path.join(kok, 'app', 'src', 'main', 'AndroidManifest.xml');
  let m = oku(mp);
  const izinler = ['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.POST_NOTIFICATIONS',
    ...(u.arkaPlanKonum ? ['android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_LOCATION'] : [])];
  for (const iz of izinler) if (!m.includes(`"${iz}"`)) m = m.replace('<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="${iz}" />`);
  if (!m.includes('android.hardware.location.gps')) m = m.replace('<!-- Permissions -->', '<!-- Permissions -->\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />');
  if (!m.includes('default_notification_icon')) {
    m = m.replace('<provider', `<meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_bildirim" />
        <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/gidiyo_yesil" />

        <provider`);
  }
  if (!m.includes('android:screenOrientation')) m = m.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="portrait"');
  if (u.sema && !m.includes(`android:scheme="${u.sema}"`)) {
    m = m.replace(/(<category android:name="android.intent.category.LAUNCHER" \/>\s*<\/intent-filter>)/, `$1
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="${u.sema}" />
            </intent-filter>`);
  }
  yaz(mp, m);
  // sürüm numarası ve imzalama derlemede verilir:
  //   ./gradlew bundleRelease -PsurumKodu=12 -Psurum=1.0.3   (imza: GIDIYO_KEYSTORE, GIDIYO_KEYSTORE_SIFRE, GIDIYO_ANAHTAR, GIDIYO_ANAHTAR_SIFRE)
  const gp = path.join(kok, 'app', 'build.gradle');
  let g = oku(gp);
  g = g.replace(/versionCode \d+\n/, "versionCode((project.findProperty('surumKodu') ?: '1') as Integer)\n")
       .replace(/versionName "[^"]*"\n/, "versionName((project.findProperty('surum') ?: '1.0.0') as String)\n");
  if (!g.includes('signingConfigs')) {
    g = g.replace(/(\n\s*buildTypes \{)/, `
    signingConfigs {
        release {
            if (System.getenv('GIDIYO_KEYSTORE')) {
                storeFile file(System.getenv('GIDIYO_KEYSTORE'))
                storePassword System.getenv('GIDIYO_KEYSTORE_SIFRE')
                keyAlias System.getenv('GIDIYO_ANAHTAR')
                keyPassword System.getenv('GIDIYO_ANAHTAR_SIFRE')
            }
        }
    }$1`);
    g = g.replace(/(release \{\s*\n\s*minifyEnabled)/, "release {\n            if (System.getenv('GIDIYO_KEYSTORE')) signingConfig signingConfigs.release\n            minifyEnabled");
  }
  yaz(gp, g);
  console.log(`✓ ${app}: Android ayarlandı`);
}

const secili = process.argv[2];
for (const [app, u] of Object.entries(UYG)) {
  if (secili && secili !== app) continue;
  ios(app, u); android(app, u);
}
