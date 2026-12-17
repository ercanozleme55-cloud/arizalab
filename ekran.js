// ekran.js — EKRAN KATMANI: kullanıcıyla konuşur, ağ işini ag.js'ye bırakır
const $ = id => document.getElementById(id);
const DURUM_ADI = { acik: "Açık", inceleniyor: "İnceleniyor", cozuldu: "Çözüldü" };
let canliKaynak = null;
let yenilemeSaati = null;

function mesaj(metin, tur) {
  const m = $("mesaj");
  m.textContent = metin;
  m.className = tur || "bilgi";
}

function hataMetni(e) {
  if (e.name === "BulutaUlasilamadi") return "Buluta ulaşılamadı: " + e.message;
  if (e.name === "BulutHatasi") return "Bulut isteği reddetti: " + e.message;
  return "Beklenmeyen hata (" + e.name + "): " + e.message;
}

function kuyrukGoster() {
  if (typeof kuyrukOku !== "function") return;      // C2'den önce kuyruk yok
  let sayi;
  try { sayi = kuyrukOku().length; } catch (e) { sayi = "?"; }
  $("kuyrukSayi").textContent = sayi;
  $("kuyrukKutu").className = (sayi === 0) ? "kart" : "kart var";
}

function kartYap(kimlik, k) {
  const kart = document.createElement("div");
  kart.className = "kart";

  const ust = document.createElement("div");
  ust.className = "satir";
  const baslik = document.createElement("span");
  baslik.className = "baslik";
  baslik.textContent = `${k.lab || "?"} · ${k.cihaz || "?"}`;   // textContent: HTML olarak yorumlanmaz
  const etiket = document.createElement("span");
  etiket.className = "etiket " + (k.durum || "");
  etiket.textContent = DURUM_ADI[k.durum] || k.durum || "?";
  ust.append(baslik, etiket);

  const aciklama = document.createElement("div");
  aciklama.textContent = k.aciklama || "";
  const alt = document.createElement("div");
  alt.className = "kucuk";
  alt.textContent = (k.zaman ? new Date(k.zaman).toLocaleString("tr-TR") : "") + " · " + kimlik;

  const dugmeler = document.createElement("div");
  dugmeler.className = "dugmeler";
  const ekle = (yazi, sinif, is) => {
    const b = document.createElement("button");
    b.textContent = yazi;
    if (sinif) b.className = sinif;
    b.onclick = async () => {
      b.disabled = true;
      try { await is(); } catch (e) { mesaj(hataMetni(e), "hata"); }
      b.disabled = false;
    };
    dugmeler.append(b);
  };
  ekle("İnceleniyor", "", async () => { await durumGuncelle(kimlik, "inceleniyor"); mesaj("Durum güncellendi.", "basari"); });
  ekle("Çözüldü", "", async () => { await durumGuncelle(kimlik, "cozuldu"); mesaj("Durum güncellendi.", "basari"); });
  ekle("Sil", "sil", async () => {
    if (!confirm("Bu kayıt silinsin mi?")) return;
    await arizaSil(kimlik);
    mesaj("Kayıt silindi.", "basari");
  });

  kart.append(ust, aciklama, alt, dugmeler);
  return kart;
}

function listeCiz(arizalar) {
  const liste = $("liste");
  liste.innerHTML = "";
  const sirali = Object.entries(arizalar).sort((a, b) => String(b[1].zaman).localeCompare(String(a[1].zaman)));
  if (sirali.length === 0) {
    liste.innerHTML = '<p class="kucuk">Kayıtlı arıza yok.</p>';
    return;
  }
  for (const [kimlik, k] of sirali) liste.append(kartYap(kimlik, k || {}));
}

async function listeyiYenile() {
  try {
    listeCiz(await arizalariListele());
  } catch (e) {
    mesaj(hataMetni(e), "hata");
  }
}

function yenilemeyiZamanla() {             // art arda gelen olaylarda tek yenileme
  clearTimeout(yenilemeSaati);
  yenilemeSaati = setTimeout(listeyiYenile, 300);
}

async function canliBaslat() {
  if (canliKaynak) canliKaynak.close();
  let adres;
  try { adres = await adresYap(AYAR.DUGUM); } catch (e) { $("baglanti").textContent = "🔴 " + hataMetni(e); return; }
  canliKaynak = new EventSource(adres);
  canliKaynak.onopen = () => { $("baglanti").textContent = "🟢 Canlı bağlı"; };
  canliKaynak.onerror = () => {
    $("baglanti").textContent = canliKaynak.readyState === EventSource.CLOSED
      ? "🔴 Canlı bağlantı reddedildi" : "🟠 Bağlantı koptu, yeniden deneniyor…";
  };
  canliKaynak.addEventListener("put", yenilemeyiZamanla);
  canliKaynak.addEventListener("patch", yenilemeyiZamanla);
  canliKaynak.addEventListener("auth_revoked", () => {   // jetonun süresi doldu
    localStorage.removeItem("jeton");
    canliBaslat();
  });
}

async function kuyruguGonder() {
  if (typeof kuyruguBosalt !== "function") return;
  try {
    const n = await kuyruguBosalt();
    if (n > 0) mesaj(`Bekleyen ${n} bildirim gönderildi.`, "basari");
  } catch (e) {
    mesaj(hataMetni(e), "hata");
  }
  kuyrukGoster();
}

$("form").addEventListener("submit", async olay => {
  olay.preventDefault();
  const dugme = $("gonder");
  dugme.disabled = true;
  mesaj("Gönderiliyor…", "bilgi");
  try {
    const kimlik = await arizaBildir($("lab").value, $("cihaz").value.trim(), $("aciklama").value.trim());
    const bekleyen = typeof kuyrukOku === "function" && kuyrukOku().some(is => is.yol.endsWith(kimlik));
    if (bekleyen) mesaj("Bulut yok: bildirim telefonda saklandı, bağlantı gelince gönderilecek.", "uyari");
    else mesaj("Arıza bildirildi. Kimlik: " + kimlik, "basari");
    $("cihaz").value = "";
    $("aciklama").value = "";
  } catch (e) {
    mesaj(hataMetni(e), "hata");
  }
  dugme.disabled = false;
  kuyrukGoster();
});

$("kuyrukGonder").addEventListener("click", kuyruguGonder);
window.addEventListener("online", () => { mesaj("İnternet geldi.", "bilgi"); kuyruguGonder(); canliBaslat(); });
window.addEventListener("offline", () => { $("baglanti").textContent = "⚫ İnternet yok"; });
kuyrukGoster();
kuyruguGonder();
listeyiYenile();
canliBaslat();
