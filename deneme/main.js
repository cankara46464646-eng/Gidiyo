// Deneme başlatıcısı: üç uygulama aynı deneme sunucusunu paylaşır.
import '../shared/theme.css';
import './app.css';
import { denemeSunucusu } from '../shared/deneme-sunucu.js';
import { temaBaslat, $, $$ } from '../shared/ui.js';

window.__gidiyoDeneme = denemeSunucusu();
temaBaslat();
const UYG = [['yolcu', 'Yolcu'], ['surucu', 'Sürücü'], ['yonetim', 'Yönetim']];
const alan = $('#alan');
alan.innerHTML = UYG.map(([u, ad]) => `<section class="dn-cerceve${u === 'yolcu' ? ' on' : ''}" data-c="${u}"><div class="dn-etiket">${ad}</div><iframe title="Gidiyo ${ad}" src="../${u}/index.html?deneme" allow="geolocation; clipboard-write"></iframe></section>`).join('');
const temaYay = () => $$('iframe', alan).forEach(f => { try { f.contentDocument?.documentElement.setAttribute('data-theme', document.body.dataset.m); } catch { /* yüklenmedi */ } });
window.addEventListener('tema', temaYay);
$$('iframe', alan).forEach(f => f.addEventListener('load', temaYay));
$$('[data-uyg]').forEach(b => b.onclick = () => sec(b.dataset.uyg));

// Telefonda üst çubuk yok: uygulamalardaki "Deneme modu" rozetine dokununca bu seçici açılır
const ACIKLAMA = { yolcu: ['user', 'Yolculuk, taksi ya da kurye çağır'], surucu: ['steering-wheel', 'Talepleri kabul et, yolculuğu tamamla'], yonetim: ['layout-dashboard', 'Fiyatlar, başvurular ve paketler'] };
const secici = document.createElement('div');
secici.className = 'dn-secici';
secici.hidden = true;
secici.innerHTML = `<div class="dn-perde" data-kapat></div><div class="dn-kart" role="dialog" aria-modal="true" aria-label="Uygulama seç">
  <div class="dn-tutamak"></div><div class="dn-b">Hangi uygulamayı açalım?</div>
  ${UYG.map(([u, ad]) => `<button class="dn-s" data-sec="${u}"><i class="ti ti-${ACIKLAMA[u][0]}" aria-hidden="true"></i><span class="grow"><b>${ad}</b><small>${ACIKLAMA[u][1]}</small></span><span class="dn-tik"></span></button>`).join('')}
  <p class="dn-not">Üçü aynı denemeyi paylaşır: yolcuda çağırdığın aracı sürücüde kabul edebilirsin.</p></div>`;
document.body.appendChild(secici);
const sec = u => {
  $$('[data-uyg]').forEach(x => { x.classList.toggle('on', x.dataset.uyg === u); x.setAttribute('aria-selected', String(x.dataset.uyg === u)); });
  $$('.dn-cerceve', alan).forEach(c => c.classList.toggle('on', c.dataset.c === u));
  $$('[data-sec]', secici).forEach(b => b.classList.toggle('on', b.dataset.sec === u));
};
sec('yolcu');
const kapat = () => { secici.classList.remove('acik'); setTimeout(() => { secici.hidden = true; }, 200); };
window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.gidiyo !== 'uygulama-sec') return;
  secici.hidden = false;
  requestAnimationFrame(() => secici.classList.add('acik'));
});
secici.addEventListener('click', e => {
  const b = e.target.closest('[data-sec]');
  if (b) { sec(b.dataset.sec); kapat(); } else if (e.target.closest('[data-kapat]')) kapat();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !secici.hidden) kapat(); });
