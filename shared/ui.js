// Ortak arayüz yardımcıları
export const $ = (s, k = document) => k.querySelector(s);
export const $$ = (s, k = document) => [...k.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const TL = n => Math.round(Number(n) || 0).toLocaleString('tr-TR') + ' ₺';
export const f1 = n => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const ic = (ad, ek = '') => `<i class="ti ti-${ad}${ek ? ' ' + ek : ''}" aria-hidden="true"></i>`;
export const ini = s => { const w = String(s || '?').trim().split(/\s+/); return (w[0]?.[0] || '?') + (w[1] && /^[A-ZÇĞİÖŞÜ]/.test(w[1]) ? w[1][0] : ''); };
export const odemeAdi = p => (p === 'iban' ? 'IBAN' : p === 'kart' ? 'Kart (POS)' : 'Nakit');
export const telGoster = t => { const s = String(t || ''); return s.length === 10 ? `0${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6, 8)} ${s.slice(8)}` : s; };
export function saat(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
export function tarihSaat(ms) {
  if (!ms) return '';
  const d = new Date(ms), b = new Date(), dun = new Date(), yarin = new Date(); dun.setDate(b.getDate() - 1); yarin.setDate(b.getDate() + 1);
  const ayni = (x, y) => x.toDateString() === y.toDateString();
  const gun = ayni(d, b) ? 'Bugün' : ayni(d, dun) ? 'Dün' : ayni(d, yarin) ? 'Yarın' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return `${gun} ${saat(ms)}`;
}
export function kalanSure(ms) {
  if (ms <= 0) return 'Bitti';
  const dk = Math.floor(ms / 60000), s = Math.floor(dk / 60), g = Math.floor(s / 24);
  if (g) return `${g} gün ${s % 24} saat`;
  if (s) return `${s} saat ${dk % 60} dk`;
  return `${Math.max(1, dk)} dk`;
}
export const gunBasi = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

let toastZaman;
export function toast(m, hata = false) {
  let e = $('#toast');
  if (!e) { e = document.createElement('div'); e.id = 'toast'; e.setAttribute('role', 'status'); e.setAttribute('aria-live', 'polite'); document.body.appendChild(e); }
  e.textContent = m;
  e.classList.toggle('hata', !!hata);
  e.classList.add('on');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => e.classList.remove('on'), hata ? 4200 : 2800);
}
export const hataMesaji = e => e?.message?.replace(/^.*?:\s(?=[A-ZÇĞİÖŞÜ])/, '') || 'Bir sorun oluştu. Tekrar dene.';

// Düğmeye basılınca işlemi çalıştırır, beklerken düğmeyi kilitler, hatayı gösterir.
export async function isle(dugme, fn, { hataYeri } = {}) {
  if (dugme?.getAttribute('aria-busy') === 'true') return;
  dugme?.setAttribute('aria-busy', 'true');
  if (hataYeri) hataYeri.textContent = '';
  try { return await fn(); }
  catch (e) {
    const m = hataMesaji(e);
    if (hataYeri) hataYeri.textContent = m; else toast(m, true);
    console.warn(e);
  } finally { dugme?.removeAttribute('aria-busy'); }
}

// Alttan açılan pencere. icerik: HTML; kur(kok, kapat) olayları bağlar.
export function pencere(icerik, kur, { zorunlu = false } = {}) {
  const d = document.createElement('div');
  d.className = 'dlg';
  d.innerHTML = `<div role="dialog" aria-modal="true">${icerik}</div>`;
  const kapat = () => { d.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape' && !zorunlu) kapat(); };
  d.addEventListener('click', e => { if (e.target === d && !zorunlu) kapat(); });
  document.addEventListener('keydown', esc_);
  document.body.appendChild(d);
  kur?.(d.firstElementChild, kapat);
  d.querySelector('input,button')?.focus?.({ preventScroll: true });
  return kapat;
}
export function onayla(baslik, metin, { evet = 'Evet', hayir = 'Vazgeç', tehlike = false } = {}) {
  return new Promise(res => {
    pencere(`<div class="h2">${esc(baslik)}</div><p class="t2">${esc(metin)}</p><div class="two mt"><button class="btn2" data-h>${esc(hayir)}</button><button class="btn${tehlike ? ' tehlike' : ''}" data-e>${esc(evet)}</button></div>`, (k, kapat) => {
      k.querySelector('[data-h]').onclick = () => { kapat(); res(false); };
      k.querySelector('[data-e]').onclick = () => { kapat(); res(true); };
    });
  });
}

// Açık/koyu mod: telefonun ayarına uyar; artifact görüntüleyicisinin data-theme değerine de bakar.
export function temaBaslat() {
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  const uygula = () => {
    const t = document.documentElement.getAttribute('data-theme'), sec = temaTercihi();
    const m = sec === 'koyu' ? 'dark' : sec === 'acik' ? 'light' : t === 'dark' || t === 'light' ? t : mq?.matches ? 'dark' : 'light';
    document.body.dataset.m = m;
    document.documentElement.style.colorScheme = m;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', m === 'dark' ? '#000000' : '#FFFFFF');
    window.dispatchEvent(new CustomEvent('tema', { detail: m }));
  };
  mq?.addEventListener?.('change', uygula);
  window.addEventListener('tema-sec', uygula);
  new MutationObserver(uygula).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  uygula();
}
export const koyuMu = () => document.body.dataset.m === 'dark';
// Görünüm tercihi bu cihaza kaydedilir: 'sistem' | 'acik' | 'koyu'
export function temaTercihi() { try { return localStorage.getItem('gidiyo-tema') || 'sistem'; } catch { return 'sistem'; } }
export function temaSec(v) { try { localStorage.setItem('gidiyo-tema', v); } catch { /* depolama yoksa yalnız bu oturum */ } window.dispatchEvent(new Event('tema-sec')); }
export const TEMA_ADI = { sistem: 'Telefona uyar', acik: 'Açık', koyu: 'Koyu' };

export const ARAC_IKON = { eko: 'car', prem: 'diamond', moto: 'motorbike', taksi: 'car', kurye: 'package' };
export const BOY_IKON = { zarf: 'mail', kucuk: 'package', orta: 'box', buyuk: 'truck' };
