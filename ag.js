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

// ---------------------------------------------------------------- C1: jeton
const KIMLIK_URL = "https://identitytoolkit.googleapis.com/v1/accounts:signUp";

async function jetonAl() {
  let kayitli = null;
  try { kayitli = JSON.parse(localStorage.getItem("jeton")); } catch (e) { kayitli = null; }
  if (kayitli && kayitli.bitis > Date.now() + 60000) return kayitli.idToken;

  let cevap;
  try {
    cevap = await fetch(`${KIMLIK_URL}?key=${AYAR.API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnSecureToken: true })
    });
  } catch (e) {
    throw new BulutaUlasilamadi("jeton alınamadı: ağ hatası (" + e.message + ")");
  }
  const j = await cevap.json();
  if (!cevap.ok) throw new BulutHatasi("Jeton alınamadı: " + (j.error ? j.error.message : cevap.status), cevap.status);
  localStorage.setItem("jeton", JSON.stringify({
    idToken: j.idToken,
    bitis: Date.now() + Number(j.expiresIn) * 1000
  }));
  return j.idToken;
}

// ------------------------------------------------------- C1: adres üretimi (jetonlu)
async function adresYap(yol) {
  let adres = `${AYAR.DB_URL}/${yol}.json`;
  if (AYAR.API_KEY) {
    adres += "?auth=" + encodeURIComponent(await jetonAl());
  }
  return adres;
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

// ------------------------------------------------- C2: çevrimdışı kuyruk
const KUYRUK_ANAHTARI = "arizalab_kuyruk_v1";

function kuyrukOku() {
  try {
    const ham = localStorage.getItem(KUYRUK_ANAHTARI);
    return ham ? JSON.parse(ham) : [];
  } catch (e) {
    return [];
  }
}

function kuyrukYaz(liste) {
  localStorage.setItem(KUYRUK_ANAHTARI, JSON.stringify(liste));
}

function kuyrugaEkle(yontem, yol, veri) {
  const liste = kuyrukOku();
  const is = {
    id: "is_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
    yontem,
    yol,
    veri,
    zaman: new Date().toISOString()
  };
  liste.push(is);
  kuyrukYaz(liste);
  return is;
}

async function kuyruguBosalt() {
  const liste = kuyrukOku();
  if (liste.length === 0) return 0;
  let gonderilen = 0;
  const kalan = [];
  for (const is of liste) {
    try {
      await istekGonder(is.yontem, is.yol, is.veri);
      gonderilen++;
    } catch (e) {
      if (e instanceof BulutaUlasilamadi) {
        kalan.push(is);
      } else {
        throw e;
      }
    }
  }
  kuyrukYaz(kalan);
  return gonderilen;
}

// ------------------------------------------------- B10 + C2: idempotent ve çevrimdışı destekli ekleme
async function arizaBildir(lab, cihaz, aciklama) {
  const kimlik = "arz_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  const kayit = { lab, cihaz, aciklama, durum: "acik", zaman: new Date().toISOString() };
  const yol = `${AYAR.DUGUM}/${kimlik}`;
  try {
    await istekGonder("PUT", yol, kayit);
  } catch (e) {
    if (e instanceof BulutaUlasilamadi) {
      kuyrugaEkle("PUT", yol, kayit);
    } else {
      throw e;
    }
  }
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
