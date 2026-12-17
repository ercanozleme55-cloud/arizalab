// ayarlar.js — Uygulamanın ayarları (her öğrenci KENDİ değerlerini yazar)
const AYAR = {
  // Firebase konsolunda Realtime Database > Data sayfasının üstündeki adres.
  // Sonunda / OLMAYACAK.
  DB_URL: "https://agprog-251903036-929fa-default-rtdb.europe-west1.firebasedatabase.app",

  // Bölüm C1'de doldurulacak: Proje ayarları > Genel > Web API Anahtarı
  API_KEY: "AIzaSyC30y33uXsKTT2vr9KWrv0Ea0Y5TVjqJwY",

  ZAMAN_ASIMI_MS: 4000,   // cevabı en fazla 4 saniye bekle
  DENEME_SAYISI: 3,       // başarısız isteği toplam 3 kez dene
  BEKLEME_MS: 1000,       // ilk tekrar öncesi bekleme; her seferinde 2 katı
  DUGUM: "arizalar"       // veritabanındaki düğüm adı
};
