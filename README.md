# HTML → PDF Dönüştürücü

Tarayıcıda çalışan bir HTML → PDF dönüştürücü. Dosyalar sunucuya yüklenmez; dönüştürme `html2canvas` ve `jsPDF` ile tamamen istemcide yapılır.

**Canlı site:** [pdfconverter.mehmetdemiroz.com](https://pdfconverter.mehmetdemiroz.com)

![Uygulama logosu](public/logo.png)

## Özellikler

- Bir veya birden fazla `.html` / `.htm` dosyası yükleme
- HTML kodunu yapıştırıp listeye ekleme
- Canlı önizleme (belge genişliğine göre ölçeklenir)
- Kağıt boyutu, yön, kenar boşluğu ve kalite ayarları
- Çok sayfalı PDF
- e-Arşiv / e-Fatura belgelerinde otomatik dosya adı: `Müşteri Adı - FaturaNo.pdf`
- Toplu indirme: tek dosyada PDF, birden fazlada ZIP
- Hatalı dosyayı atlayıp kalanları indirme

## Teknolojiler

- React 19, TypeScript, Vite
- Ant Design
- html2canvas, jsPDF, JSZip
- Firebase Hosting

## Kurulum

Node.js 20+ önerilir.

```bash
npm install
npm run dev
```

Tarayıcıda [http://localhost:5173](http://localhost:5173) açılır.

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm run preview` | Derlenmiş sürümü yerelde önizleme |
| `npm run lint` | Oxlint |

## Kullanım

1. HTML dosyalarını sürükleyin veya seçin (çoklu seçim desteklenir).
2. İsterseniz **Örnek HTML** ile e-Arşiv fatura örneğini deneyin.
3. Listeden bir belgeye tıklayıp önizleyin; PDF dosya adını düzenleyebilirsiniz.
4. Kağıt ve kalite ayarlarını seçin.
5. **PDF olarak indir** (veya birden fazla belgede **Tümünü PDF olarak indir**) deyin.

Fatura değilse dosya adı, yüklenen HTML dosyasının adından üretilir.

## Yayınlama

Firebase Hosting projesı: `pdfconverter-md`. Özel alan: `pdfconverter.mehmetdemiroz.com`.

```bash
npm run build
firebase deploy --only hosting
```

İlk kez yayınlıyorsanız [Firebase CLI](https://firebase.google.com/docs/cli) ile giriş yapın ve `.firebaserc` içindeki proje kimliğini kendi Firebase projenizle değiştirin.

## Sınırlamalar

- En iyi sonuç için stillerin HTML içinde (`<style>` veya inline) olması gerekir.
- Göreli CSS / görseller, tek dosya yüklendiğinde tarayıcıda çözümlenemez.
- PDF, vektör metin değil; sayfa görüntüsü olarak üretilir.
- Çok büyük veya karmaşık belgeler tarayıcı belleğini zorlayabilir.

## Lisans

Copyright (C) 2026 Mehmet Demiroz

Bu program [GNU General Public License v3.0](LICENSE) (veya daha sonraki bir sürümü) ile lisanslanmıştır.

Kısaca: kodu kullanabilir, değiştirebilir ve dağıtabilirsiniz; dağıttığınız türev de aynı GPL ile açık kaynak kalmak zorundadır. Telif bildirimi ve lisans metni silinemez.
