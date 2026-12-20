// Telefon + SMS koduyla giriş ekranı (yolcu, sürücü ve yönetim ortak)
import { $, esc, ic, isle, telGoster } from './ui.js';
import { normTel } from '../functions/src/core.js';
import { SEMBOL, YAZI } from './logo.js';
import { YASAL_URL } from './env.js';

export function girisEkrani(kok, api, { baslik, alt, yasalUrl = YASAL_URL }) {
  let tel = '', sayac = 0, zaman;
  kok.innerHTML = '';
  const ekran = document.createElement('div');
  ekran.className = 'full giris';
  kok.appendChild(ekran);

  function numara() {
    clearInterval(zaman);
    ekran.innerHTML = `
      <div class="giris-ust"><span class="lg buyuk">${SEMBOL}</span><div><div class="giris-marka">${YAZI}</div><div class="t2">${esc(alt)}</div></div></div>
      <h1 class="h giris-baslik">${esc(baslik)}</h1>
      <form id="gf" novalidate>
        <label class="fld"><span>Cep telefonun</span>
          <div class="telkutu"><span>+90</span><input id="tel" class="inp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="5xx xxx xx xx" value="${esc(tel ? telGoster(tel).slice(1) : '')}" maxlength="16" required></div>
        </label>
        <label class="check mt"><input type="checkbox" id="onay"><span><a href="${yasalUrl}#kullanim" target="_blank" rel="noopener">Kullanım Koşulları</a>’nı okudum, kabul ediyorum. Kişisel verilerimin <a href="${yasalUrl}#kvkk" target="_blank" rel="noopener">Aydınlatma Metni</a> kapsamında işlenmesini biliyorum.</span></label>
        <p class="err" id="ge"></p>
        <button class="btn mt" id="gb">Kod gönder</button>
      </form>
      ${api.deneme ? `<p class="note center">Deneme modundasın: SMS gitmez, kod ekranda gösterilir.</p><button class="dn-gec" data-dn-sec type="button"><i class="ti ti-arrows-exchange" aria-hidden="true"></i>${{ yolcu: 'Sürücü ya da yönetim uygulamasına geç', surucu: 'Yolcu ya da yönetim uygulamasına geç', yonetim: 'Yolcu ya da sürücü uygulamasına geç' }[location.pathname.split('/').at(-2)] || 'Başka uygulamaya geç'}</button>` : ''}`;
    const f = $('#gf', ekran), inp = $('#tel', ekran), er = $('#ge', ekran);
    inp.focus();
    f.onsubmit = e => {
      e.preventDefault();
      const n = normTel(inp.value);
      if (!n) { er.textContent = 'Numarayı 5 ile başlayan 10 hane olarak yaz.'; inp.focus(); return; }
      if (!$('#onay', ekran).checked) { er.textContent = 'Devam etmek için koşulları onayla.'; return; }
      isle($('#gb', ekran), async () => { const r = await api.sendOtp(n); tel = n; kodEkrani(r?.denemeKod); }, { hataYeri: er });
    };
  }

  function kodEkrani(denemeKod) {
    sayac = 60;
    ekran.innerHTML = `
      <div class="hd"><button class="back" id="geri" aria-label="Numarayı değiştir">${ic('chevron-left')}</button></div>
      <h1 class="h">Kodu gir</h1>
      <p class="t2">${esc(telGoster(tel))} numarasına 6 haneli bir kod gönderdik.</p>
      ${denemeKod ? `<div class="hint">${ic('info-circle')}<span>Deneme kodu: <b>${esc(denemeKod)}</b></span></div>` : ''}
      <form id="kf" novalidate>
        <input id="kod" class="inp kodinp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Doğrulama kodu">
        <p class="err" id="ke"></p>
        <button class="btn mt" id="kb">Giriş yap</button>
      </form>
      <button class="btn3 mt" id="tekrar" disabled></button>`;
    const inp = $('#kod', ekran), er = $('#ke', ekran), tk = $('#tekrar', ekran);
    inp.focus();
    const gonder = () => isle($('#kb', ekran), async () => { await api.verifyOtp(tel, inp.value.trim()); }, { hataYeri: er });
    inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); er.textContent = ''; if (inp.value.length === 6) gonder(); };
    $('#kf', ekran).onsubmit = e => { e.preventDefault(); if (inp.value.length !== 6) { er.textContent = 'Kodu 6 haneli olarak gir.'; return; } gonder(); };
    $('#geri', ekran).onclick = numara;
    const yaz = () => { tk.disabled = sayac > 0; tk.textContent = sayac > 0 ? `Yeni kod ${sayac} sn sonra` : 'Yeni kod gönder'; };
    yaz();
    clearInterval(zaman);
    zaman = setInterval(() => { sayac--; yaz(); if (sayac <= 0) clearInterval(zaman); }, 1000);
    tk.onclick = () => isle(tk, async () => { const r = await api.sendOtp(tel); kodEkrani(r?.denemeKod); }, { hataYeri: er });
  }
  numara();
  return () => { clearInterval(zaman); ekran.remove(); };
}
