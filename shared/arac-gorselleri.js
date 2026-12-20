// Araç görselleri. YAN: listelerde yandan görünüm, UST: haritada üstten görünüm (burun yukarı bakar).
// Kaynak tablo: marka/arac-gorselleri-kaynak.png. Görseli olmayan sınıf için simge kullanılır.
import ekoYan from './araclar/eko-yan.webp';
import premYan from './araclar/prem-yan.webp';
import motoYan from './araclar/moto-yan.webp';
import taksiYan from './araclar/taksi-yan.webp';
import kuryeYan from './araclar/kurye-yan.webp';
import ekoUst from './araclar/eko-ust.webp';
import premUst from './araclar/prem-ust.webp';
import motoUst from './araclar/moto-ust.webp';
import taksiUst from './araclar/taksi-ust.webp';
import kuryeUst from './araclar/kurye-ust.webp';

export const YAN = { eko: ekoYan, prem: premYan, moto: motoYan, taksi: taksiYan, kurye: kuryeYan };
export const UST = { eko: ekoUst, prem: premUst, moto: motoUst, taksi: taksiUst, kurye: kuryeUst };
// sürücü başvurusundaki araç tipine göre görsel
export const TIP_YAN = { otomobil: ekoYan, motosiklet: motoYan, taksi: taksiYan };
