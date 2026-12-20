// Kullanım: GOOGLE_APPLICATION_CREDENTIALS=servis-hesabi.json node scripts/yonetici-yap.mjs 05321112233
// Verilen numaraya yönetici yetkisi verir. Kişi yönetim panelinde bu numarayla giriş yapar.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { normTel } from '../src/core.js';

const tel = normTel(process.argv[2]);
if (!tel) { console.error('Geçerli bir cep telefonu numarası yaz. Örnek: 05321112233'); process.exit(1); }
initializeApp({ credential: applicationDefault() });
const auth = getAuth();
let u;
try { u = await auth.getUserByPhoneNumber('+90' + tel); }
catch { u = await auth.createUser({ phoneNumber: '+90' + tel }); }
await auth.setCustomUserClaims(u.uid, { ...(u.customClaims || {}), admin: true });
console.log(`Tamam: 0${tel} artık yönetici. Panelden çıkış yapıp tekrar giriş yapınca yetki görünür.`);
