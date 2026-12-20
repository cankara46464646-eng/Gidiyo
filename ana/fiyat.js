// Paket fiyatlarını yönetim panelindeki ayardan okur (Firebase yoksa varsayılanlar)
import { FIREBASE } from '../shared/env.js';
import { DEFAULT_CONFIG, birlestir } from '../functions/src/core.js';
export async function watchFiyatlar(cb) {
  cb(DEFAULT_CONFIG.paket);
  if (!FIREBASE) return;
  try {
    const { initializeApp } = await import('firebase/app');
    const { getFirestore, doc, getDoc } = await import('firebase/firestore');
    const s = await getDoc(doc(getFirestore(initializeApp(FIREBASE)), 'config/app'));
    if (s.exists()) cb(birlestir(DEFAULT_CONFIG, s.data()).paket);
  } catch { /* varsayılanlar kalır */ }
}
