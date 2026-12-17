// ag.js — AĞ KATMANI: uygulamanın buluta konuşan tek parçası
// Ekran (ekran.js) HTTP bilmez; sadece bu dosyadaki fonksiyonları çağırır.

class BulutHatasi extends Error {
  constructor(mesaj, kod) {
    super(mesaj);
    this.name = "BulutHatasi";
    this.kod = kod;
  }
}

class BulutaUlasilamadi extends BulutHatasi {
  constructor(mesaj) {
    super(mesaj, null);
    this.name = "BulutaUlasilamadi";
  }
}

function bekle(ms) {
  return new Promise(coz => setTimeout(coz, ms));
}

// ------------------------------------------------------- B1: adres üretimi
async function adresYap(yol) {
  return `${AYAR.DB_URL}/${yol}.json`;
}

// ------------------------------------------------- B9: tek kapı (tekrar denemeli)
async function istekGonder(yontem, yol, veri) {
  const adres = await adresYap(yol);
  const secenek = { method: yontem, headers: { "Content-Type": "application/json" } };
  if (veri !== undefined) secenek.body = JSON.stringify(veri);

  let sonHata = "";
  for (let deneme = 1; deneme <= AYAR.DENEME_SAYISI; deneme++) {
    const iptal = new AbortController();
    const saat = setTimeout(() => iptal.abort(), AYAR.ZAMAN_ASIMI_MS);
    try {
      const cevap = await fetch(adres, { ...secenek, signal: iptal.signal });
      const metin = await cevap.text();
      if (cevap.ok) return metin ? JSON.parse(metin) : null;
      if (cevap.status >= 400 && cevap.status < 500) {
        if (cevap.status === 401) localStorage.removeItem("jeton");
        throw new BulutHatasi(`HTTP ${cevap.status}: ${metin}`, cevap.status);
      }
      sonHata = `HTTP ${cevap.status}`;
    } catch (e) {
      if (e instanceof BulutHatasi) throw e;
      sonHata = e.name === "AbortError" ? "zaman aşımı" : "ağ hatası (" + e.message + ")";
    } finally {
      clearTimeout(saat);
    }
    console.warn(`${yontem} ${yol}: deneme ${deneme}/${AYAR.DENEME_SAYISI} başarısız — ${sonHata}`);
    if (deneme < AYAR.DENEME_SAYISI) await bekle(AYAR.BEKLEME_MS * 2 ** (deneme - 1));
  }
  throw new BulutaUlasilamadi(`${AYAR.DENEME_SAYISI} denemede de cevap alınamadı: ${sonHata}`);
}

// ------------------------------------------------- B10: idempotent ekleme
async function arizaBildir(lab, cihaz, aciklama) {
  const kimlik = "arz_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  const kayit = { lab, cihaz, aciklama, durum: "acik", zaman: new Date().toISOString() };
  await istekGonder("PUT", `${AYAR.DUGUM}/${kimlik}`, kayit);
  return kimlik;
}

async function arizalariListele() {
  return (await istekGonder("GET", AYAR.DUGUM)) || {};
}

async function durumGuncelle(kimlik, durum) {
  return istekGonder("PATCH", `${AYAR.DUGUM}/${kimlik}`, { durum });
}

async function arizaSil(kimlik) {
  await istekGonder("DELETE", `${AYAR.DUGUM}/${kimlik}`);
}
