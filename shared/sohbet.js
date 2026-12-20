// Yolculuk içi mesajlaşma (yolcu ve sürücü ortak). Numara paylaşmadan yazışma sağlar.
import { $, esc, ic, ini, toast, pencere, saat, hataMesaji } from './ui.js';
import { HAZIR_MESAJ } from '../functions/src/core.js';

const oku = k => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const yaz = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* depolama kapalı */ } };

export function sohbetKur(api, { ben, karsiAdi, karsiAlt }) {
  let tripId = null, iptal = null, mesajlar = [], okunan = 0, acik = null, degisti = null, ilk = true;
  const karsidan = m => m.kimden !== ben;

  function okunduYap() {
    const son = mesajlar.filter(karsidan).at(-1);
    if (son && son.zaman > okunan) { okunan = son.zaman; yaz('gidiyo-okunan-' + tripId, okunan); }
  }
  function bitir() { iptal?.(); iptal = null; tripId = null; mesajlar = []; acik?.kapat(); acik = null; }
  function baslat(id, cb) {
    degisti = cb;
    if (tripId === id) return;
    bitir();
    tripId = id; ilk = true; okunan = oku('gidiyo-okunan-' + id);
    iptal = api.watchQuery(`trips/${id}/mesajlar`, [], { orderBy: 'zaman' }, l => {
      const yeni = l.filter(m => karsidan(m) && m.zaman > okunan && !mesajlar.some(x => x.id === m.id));
      mesajlar = l;
      if (acik) { okunduYap(); acik.ciz(); }
      else if (!ilk && yeni.length) { toast(`${karsiAdi()}: ${yeni.at(-1).metin}`); try { navigator.vibrate?.(120); } catch { /* yok */ } }
      ilk = false;
      degisti?.();
    });
  }
  const okunmamis = () => mesajlar.filter(m => karsidan(m) && m.zaman > okunan).length;

  function ac() {
    if (!tripId) return;
    const id = tripId;
    const kapat = pencere(`<div class="sohbet">
      <div class="sh-ust"><div class="av">${esc(ini(karsiAdi()))}</div><div class="grow"><div class="t1">${esc(karsiAdi())}</div><div class="t3">${esc(karsiAlt() || '')}</div></div><button class="x" data-kapat aria-label="Kapat">${ic('x')}</button></div>
      <div class="sh-liste" id="shl" aria-live="polite"></div>
      <div class="sh-hazir">${(HAZIR_MESAJ[ben] || []).map(m => `<button class="chip" data-hazir="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <form class="sh-yaz" id="shf"><input class="inp" id="shi" maxlength="300" placeholder="Mesaj yaz" autocomplete="off" aria-label="Mesaj"><button class="sh-gonder" aria-label="Gönder">${ic('send')}</button></form>
    </div>`, (k, kapat_) => {
      const liste = $('#shl', k), inp = $('#shi', k);
      const ciz = () => {
        liste.innerHTML = mesajlar.length
          ? mesajlar.map(m => `<div class="bal ${karsidan(m) ? 'o' : 'ben'}"><span>${esc(m.metin)}</span><small>${saat(m.zaman)}</small></div>`).join('')
          : `<div class="sh-bos">${ic('message-circle')}<span>${ben === 'yolcu' ? 'Sürücüne' : 'Yolcuna'} kısa bir mesaj gönder ya da hazır mesajlardan birini seç.</span></div>`;
        liste.scrollTop = liste.scrollHeight;
      };
      const gonder = async metin => {
        metin = metin.trim();
        if (!metin) return;
        const b = k.querySelector('.sh-gonder');
        b.disabled = true;
        try { await api.call('sendMessage', { tripId: id, metin }); inp.value = ''; }
        catch (e) { toast(hataMesaji(e), true); }
        finally { b.disabled = false; inp.focus({ preventScroll: true }); }
      };
      k.querySelector('[data-kapat]').onclick = kapat_;
      k.querySelectorAll('[data-hazir]').forEach(b => b.onclick = () => gonder(b.dataset.hazir));
      $('#shf', k).onsubmit = e => { e.preventDefault(); gonder(inp.value); };
      acik = { ciz, kapat: kapat_ };
      okunduYap();
      ciz();
      degisti?.();
    });
    const eski = acik.kapat;
    acik.kapat = () => { eski(); acik = null; degisti?.(); };
    // pencere dışına dokunup kapatınca da durum temizlensin
    const izle = new MutationObserver(() => { if (acik && !document.getElementById('shl')) { acik = null; izle.disconnect(); degisti?.(); } });
    izle.observe(document.body, { childList: true });
    return kapat;
  }
  return { baslat, bitir, ac, okunmamis, acikMi: () => !!acik };
}
