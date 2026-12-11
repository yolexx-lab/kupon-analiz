<p align="center">
  <img src="gorsel/ikon-192.png" width="96" alt="Kupon Analiz logosu">
</p>

<h1 align="center">Kupon Analiz</h1>

<p align="center">
  Futbol maçları için ihtimal ve kupon analizi<br>
  <a href="https://yolexx-lab.github.io/kupon-analiz/"><b>Siteyi aç →</b></a>
</p>

![Kupon Analiz ekran görüntüsü](gorsel/ekran.jpg)

## Neler var?

| Bölüm | Ne yapar |
|---|---|
| **Maçlar** | Önümüzdeki 7 günün maçları. Her maçta 1-X-2, Alt/Üst, KG Var/Yok ihtimalleri, beklenen gol, en olası skorlar, takımların sırası ve son 5 maçı |
| **Maç Analiz Et** | Listede olmayan bir maçı iddaa oranlarını yazarak analiz eder, şirket payını gösterir |
| **Kupon Sihirbazı** | Seçtiğin orana, ihtimali yüksek ve gol modelinin de desteklediği seçimlerle ulaşan kuponlar kurar |
| **Karne** | Popüler yöntemlerin bu sezon gerçekte ne kadar kazandırıp kaybettirdiğini gösterir |
| **Kuponum** | Kuponun toplam oranı, tutma ihtimali, uzun vadede beklenen sonucu. Kuponu link olarak arkadaşına gönderebilirsin |

**Kapsam:** Süper Lig, İngiltere (5 lig), İspanya, Almanya, İtalya, Fransa (ilk iki lig), Hollanda, Belçika, Portekiz, Yunanistan, İskoçya (4 lig), Şampiyonlar Ligi, Avrupa Ligi, Konferans Ligi ve büyük ülke kupaları.

## Nasıl çalışıyor?

- **İhtimaller önce oranlardan** hesaplanır: bahis borsası ve şirket oranlarındaki şirket payı çıkarılır.
- **Gol modeli** (Dixon-Coles): takımların bu ve geçen sezonki gol ve xG verilerinden hücum/savunma gücü çıkarılır, her skorun ihtimali hesaplanır.
- **Veriler:** [football-data.co.uk](https://www.football-data.co.uk) ve ESPN (oranlar: DraftKings).
- **Güncelleme:** GitHub Actions siteyi her 2 saatte bir yeni verilerle yeniden yayınlar ([`.github/workflows/guncelle.yml`](.github/workflows/guncelle.yml)).

## Bilgisayarda kullanmak

Windows'ta depoyu indirip `Kupon Analiz.bat` dosyasına çift tıklaman yeterli. Veriler indirilir ve site tarayıcıda açılır.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `index.html` | Sayfa düzeni ve tasarım |
| `uygulama.js` | Arayüz: maç kartları, kupon, sihirbaz, karne |
| `model.js` | Hesaplamalar: oranlardan ihtimal, gol modeli, geriye dönük test |
| `guncelle.mjs` | Verileri indirip `veri.js` dosyasını oluşturur (Node.js) |
| `guncelle.ps1`, `Kupon Analiz.bat` | Windows'ta bilgisayardan kullanmak için |

---

> Bu site kesin sonuç değil, ihtimal gösterir; kesin kazandıran bir yöntem yoktur.
> Bahis 18 yaşından küçüklere yasaktır. Yalnızca kaybetmeyi göze alabileceğin kadar oyna.
