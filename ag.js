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

// -------------------------------------------------------- B1: tek kapı
async function istekGonder(yontem, yol, veri) {
  const adres = await adresYap(yol);
  const secenek = { method: yontem, headers: { "Content-Type": "application/json" } };
  if (veri !== undefined) secenek.body = JSON.stringify(veri);

  const iptal = new AbortController();
  const saat = setTimeout(() => iptal.abort(), AYAR.ZAMAN_ASIMI_MS);
  let cevap, metin;
  try {
    cevap = await fetch(adres, { ...secenek, signal: iptal.signal });
    metin = await cevap.text();
  } catch (e) {
    throw new BulutaUlasilamadi(e.name === "AbortError" ? "zaman aşımı" : "ağ hatası (" + e.message + ")");
  } finally {
    clearTimeout(saat);
  }
  if (!cevap.ok) throw new BulutHatasi(`HTTP ${cevap.status}: ${metin}`, cevap.status);
  return metin ? JSON.parse(metin) : null;
}

// ------------------------------------------------------- B2-B5: CRUD
async function arizaBildir(lab, cihaz, aciklama) {
  const kayit = { lab, cihaz, aciklama, durum: "acik", zaman: new Date().toISOString() };
  const cevap = await istekGonder("POST", AYAR.DUGUM, kayit);
  return cevap.name;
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
