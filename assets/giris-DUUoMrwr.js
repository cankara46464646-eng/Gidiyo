const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./api-deneme-BU6OEq_5.js","./deneme-sunucu-ClEvar6V.js","./memstore-oz8yPUfw.js","./env-DbwpugJl.js","./harita-BDxKG1_N.js","./ui-CFyaYSHq.js","./deneme-rota-DNcYS4ko.js","./api-firebase-kku22R_I.js","./index.esm-C-poPgCO.js","./index.esm-bRkzjc1z.js","./index.esm-BR6-MjTD.js"])))=>i.map(i=>d[i]);
import{_ as y}from"./preload-helper-CmsKOCeN.js";import{c as D,Y,n as w}from"./env-DbwpugJl.js";import{e as d,$ as t,i as b,a as x,t as _}from"./ui-CFyaYSHq.js";import{S as I,Y as L}from"./logo-Br-qOCyy.js";let m;async function O(u){return m||(m=D?(await y(async()=>{const{olustur:n}=await import("./api-deneme-BU6OEq_5.js");return{olustur:n}},__vite__mapDeps([0,1,2,3,4,5,6]),import.meta.url)).olustur(u):(await y(async()=>{const{olustur:n}=await import("./api-firebase-kku22R_I.js");return{olustur:n}},__vite__mapDeps([7,8,9,10,3]),import.meta.url)).olustur(u),await m.baslat?.(),m)}function T(u,n,{baslik:$,alt:E,yasalUrl:f=Y}){let r="",l=0,c;u.innerHTML="";const e=document.createElement("div");e.className="full giris",u.appendChild(e);function g(){clearInterval(c),e.innerHTML=`
      <div class="giris-ust"><span class="lg buyuk">${I}</span><div><div class="giris-marka">${L}</div><div class="t2">${d(E)}</div></div></div>
      <h1 class="h giris-baslik">${d($)}</h1>
      <form id="gf" novalidate>
        <label class="fld"><span>Cep telefonun</span>
          <div class="telkutu"><span>+90</span><input id="tel" class="inp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="5xx xxx xx xx" value="${d(r?_(r).slice(1):"")}" maxlength="16" required></div>
        </label>
        <label class="check mt"><input type="checkbox" id="onay"><span><a href="${f}#kullanim" target="_blank" rel="noopener">Kullanım Koşulları</a>’nı okudum, kabul ediyorum. Kişisel verilerimin <a href="${f}#kvkk" target="_blank" rel="noopener">Aydınlatma Metni</a> kapsamında işlenmesini biliyorum.</span></label>
        <p class="err" id="ge"></p>
        <button class="btn mt" id="gb">Kod gönder</button>
      </form>
      ${n.deneme?'<p class="note center">Deneme modundasın: SMS gitmez, kod ekranda gösterilir.</p>':""}`;const p=t("#gf",e),a=t("#tel",e),i=t("#ge",e);a.focus(),p.onsubmit=s=>{s.preventDefault();const o=w(a.value);if(!o){i.textContent="Numarayı 5 ile başlayan 10 hane olarak yaz.",a.focus();return}if(!t("#onay",e).checked){i.textContent="Devam etmek için koşulları onayla.";return}b(t("#gb",e),async()=>{const k=await n.sendOtp(o);r=o,h(k?.denemeKod)},{hataYeri:i})}}function h(p){l=60,e.innerHTML=`
      <div class="hd"><button class="back" id="geri" aria-label="Numarayı değiştir">${x("chevron-left")}</button></div>
      <h1 class="h">Kodu gir</h1>
      <p class="t2">${d(_(r))} numarasına 6 haneli bir kod gönderdik.</p>
      ${p?`<div class="hint">${x("info-circle")}<span>Deneme kodu: <b>${d(p)}</b></span></div>`:""}
      <form id="kf" novalidate>
        <input id="kod" class="inp kodinp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Doğrulama kodu">
        <p class="err" id="ke"></p>
        <button class="btn mt" id="kb">Giriş yap</button>
      </form>
      <button class="btn3 mt" id="tekrar" disabled></button>`;const a=t("#kod",e),i=t("#ke",e),s=t("#tekrar",e);a.focus();const o=()=>b(t("#kb",e),async()=>{await n.verifyOtp(r,a.value.trim())},{hataYeri:i});a.oninput=()=>{a.value=a.value.replace(/\D/g,"").slice(0,6),i.textContent="",a.value.length===6&&o()},t("#kf",e).onsubmit=v=>{if(v.preventDefault(),a.value.length!==6){i.textContent="Kodu 6 haneli olarak gir.";return}o()},t("#geri",e).onclick=g;const k=()=>{s.disabled=l>0,s.textContent=l>0?`Yeni kod ${l} sn sonra`:"Yeni kod gönder"};k(),clearInterval(c),c=setInterval(()=>{l--,k(),l<=0&&clearInterval(c)},1e3),s.onclick=()=>b(s,async()=>{const v=await n.sendOtp(r);h(v?.denemeKod)},{hataYeri:i})}return g(),()=>{clearInterval(c),e.remove()}}export{O as a,T as g};
