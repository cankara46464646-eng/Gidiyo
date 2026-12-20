// Gidiyo tanıtım sayfası
import '../shared/theme.css';
import './app.css';
import { temaBaslat } from '../shared/ui.js';
import { SEMBOL, YAZI } from '../shared/logo.js';
import { watchFiyatlar } from './fiyat.js';
temaBaslat();
document.querySelectorAll('[data-sembol]').forEach(e => { e.innerHTML = SEMBOL; });
document.querySelectorAll('[data-yazi]').forEach(e => { e.innerHTML = YAZI; });
watchFiyatlar(p => {
  const el = document.getElementById('paketler');
  if (!el) return;
  el.innerHTML = Object.values(p).filter(x => x.acik).map(x => `<div class="an-paket"><span class="t2">${x.ad}</span><b>${Math.round(x.fiyat).toLocaleString('tr-TR')} ₺</b><span class="t3">${x.gun} gün sınırsız talep${Number(x.taksiFiyat) > 0 ? ` · taksiciye ${Math.round(x.taksiFiyat).toLocaleString('tr-TR')} ₺` : ''}</span></div>`).join('');
});
