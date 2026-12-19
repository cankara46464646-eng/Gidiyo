const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./api-deneme-CtdDIKxJ.js","./deneme-sunucu-GcoILgXJ.js","./memstore-oz8yPUfw.js","./env-DWvMgIYH.js","./harita-Ci1SXv49.js","./ui-CFyaYSHq.js","./deneme-rota-CvEd6rLa.js","./api-firebase-BWEufFXb.js","./index.esm-C-poPgCO.js","./index.esm-bRkzjc1z.js","./index.esm-BR6-MjTD.js"])))=>i.map(i=>d[i]);
import{_ as h}from"./preload-helper-CmsKOCeN.js";import{c as E,Y as D,n as w}from"./env-DWvMgIYH.js";import{e as d,$ as t,i as g,a as x,t as _}from"./ui-CFyaYSHq.js";import{S as I,Y as L}from"./logo-Br-qOCyy.js";let m;async function O(u){return m||(m=E?(await h(async()=>{const{olustur:n}=await import("./api-deneme-CtdDIKxJ.js");return{olustur:n}},__vite__mapDeps([0,1,2,3,4,5,6]),import.meta.url)).olustur(u):(await h(async()=>{const{olustur:n}=await import("./api-firebase-BWEufFXb.js");return{olustur:n}},__vite__mapDeps([7,8,9,10,3]),import.meta.url)).olustur(u),await m.baslat?.(),m)}function S(u,n,{baslik:$,alt:Y,yasalUrl:v=D}){let l="",r=0,c;u.innerHTML="";const a=document.createElement("div");a.className="full giris",u.appendChild(a);function f(){clearInterval(c),a.innerHTML=`
      <div class="giris-ust"><span class="lg buyuk">${I}</span><div><div class="giris-marka">${L}</div><div class="t2">${d(Y)}</div></div></div>
      <h1 class="h giris-baslik">${d($)}</h1>
      <form id="gf" novalidate>
        <label class="fld"><span>Cep telefonun</span>
          <div class="telkutu"><span>+90</span><input id="tel" class="inp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="5xx xxx xx xx" value="${d(l?_(l).slice(1):"")}" maxlength="16" required></div>
        </label>
        <label class="check mt"><input type="checkbox" id="onay"><span><a href="${v}#kullanim" target="_blank" rel="noopener">Kullanım Koşulları</a>’nı okudum, kabul ediyorum. Kişisel verilerimin <a href="${v}#kvkk" target="_blank" rel="noopener">Aydınlatma Metni</a> kapsamında işlenmesini biliyorum.</span></label>
        <p class="err" id="ge"></p>
        <button class="btn mt" id="gb">Kod gönder</button>
      </form>
      ${n.deneme?`<p class="note center">Deneme modundasın: SMS gitmez, kod ekranda gösterilir.</p><button class="dn-gec" data-dn-sec type="button"><i class="ti ti-arrows-exchange" aria-hidden="true"></i>${{yolcu:"Sürücü ya da yönetim uygulamasına geç",surucu:"Yolcu ya da yönetim uygulamasına geç",yonetim:"Yolcu ya da sürücü uygulamasına geç"}[location.pathname.split("/").at(-2)]||"Başka uygulamaya geç"}</button>`:""}`;const p=t("#gf",a),e=t("#tel",a),i=t("#ge",a);e.focus(),p.onsubmit=s=>{s.preventDefault();const o=w(e.value);if(!o){i.textContent="Numarayı 5 ile başlayan 10 hane olarak yaz.",e.focus();return}if(!t("#onay",a).checked){i.textContent="Devam etmek için koşulları onayla.";return}g(t("#gb",a),async()=>{const k=await n.sendOtp(o);l=o,y(k?.denemeKod)},{hataYeri:i})}}function y(p){r=60,a.innerHTML=`
      <div class="hd"><button class="back" id="geri" aria-label="Numarayı değiştir">${x("chevron-left")}</button></div>
      <h1 class="h">Kodu gir</h1>
      <p class="t2">${d(_(l))} numarasına 6 haneli bir kod gönderdik.</p>
      ${p?`<div class="hint">${x("info-circle")}<span>Deneme kodu: <b>${d(p)}</b></span></div>`:""}
      <form id="kf" novalidate>
        <input id="kod" class="inp kodinp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Doğrulama kodu">
        <p class="err" id="ke"></p>
        <button class="btn mt" id="kb">Giriş yap</button>
      </form>
      <button class="btn3 mt" id="tekrar" disabled></button>`;const e=t("#kod",a),i=t("#ke",a),s=t("#tekrar",a);e.focus();const o=()=>g(t("#kb",a),async()=>{await n.verifyOtp(l,e.value.trim())},{hataYeri:i});e.oninput=()=>{e.value=e.value.replace(/\D/g,"").slice(0,6),i.textContent="",e.value.length===6&&o()},t("#kf",a).onsubmit=b=>{if(b.preventDefault(),e.value.length!==6){i.textContent="Kodu 6 haneli olarak gir.";return}o()},t("#geri",a).onclick=f;const k=()=>{s.disabled=r>0,s.textContent=r>0?`Yeni kod ${r} sn sonra`:"Yeni kod gönder"};k(),clearInterval(c),c=setInterval(()=>{r--,k(),r<=0&&clearInterval(c)},1e3),s.onclick=()=>g(s,async()=>{const b=await n.sendOtp(l);y(b?.denemeKod)},{hataYeri:i})}return f(),()=>{clearInterval(c),a.remove()}}export{O as a,S as g};
