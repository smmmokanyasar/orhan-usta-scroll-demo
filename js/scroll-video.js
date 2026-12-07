/*
 * Kaydırmayla oynayan video (görüntü dizisi + canvas)
 * - Video önceden karelere bölündü (kareler/d = masaüstü 640px, kareler/m = mobil 432px, AVIF).
 * - Kaydırma oranı -> kare numarası; kare canvas'a çizilir.
 * - Kareler öncelik sırasıyla yüklenir (önce seyrek, sonra sıklaşır), böylece sayfa hemen kullanılabilir.
 * - Yumuşatma: hedef kareye her animasyon karesinde biraz yaklaşılır (kasma yerine akış).
 * Dış kütüphane yok.
 */
(() => {
  'use strict';

  const KARE_SAYISI = 188;
  // Bölüm sınırları (kare numarası): 0–55 ateş, 56–117 kesim, 118–187 tezgâh
  const BOLUM_BASLARI = [0, 56, 118];

  const sahne = document.getElementById('sahne');
  const tuval = document.getElementById('video-tuval');
  const ctx = tuval.getContext('2d', { alpha: false });
  const poster = document.querySelector('.sahne__poster');
  const yukleniyor = document.getElementById('yukleniyor');
  const yukleniyorCubuk = yukleniyor.querySelector('span');
  const ilerleme = document.getElementById('ilerleme');
  const bolumler = [...document.querySelectorAll('.bolum')];

  const azHareket = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const baglanti = navigator.connection || {};
  const mobil = matchMedia('(max-width: 820px)').matches || Math.min(screen.width, screen.height) < 700;
  const klasor = (mobil || baglanti.saveData) ? 'kareler/m/' : 'kareler/d/';

  const kareler = new Array(KARE_SAYISI);   // yüklenen <img> nesneleri
  let yuklenen = 0;

  let hedef = 0;        // kaydırmaya göre olması gereken kare (ondalıklı)
  let simdiki = 0;      // yumuşatılmış kare
  let cizilen = -1;     // en son çizilen kare
  let calisiyor = false;
  let aktifBolum = -1;

  /* ---------- Canvas boyutu ---------- */
  function boyutla() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = tuval.getBoundingClientRect();
    const g = Math.round(r.width * dpr), y = Math.round(r.height * dpr);
    if (tuval.width !== g || tuval.height !== y) {
      tuval.width = g; tuval.height = y;
      cizilen = -1;
      ciz(Math.round(simdiki));
    }
  }

  /* ---------- En yakın yüklenmiş kareyi bul ---------- */
  function enYakin(i) {
    if (kareler[i]) return kareler[i];
    for (let d = 1; d < KARE_SAYISI; d++) {
      if (kareler[i - d]) return kareler[i - d];
      if (kareler[i + d]) return kareler[i + d];
    }
    return null;
  }

  /* ---------- Kareyi "cover" mantığıyla çiz ---------- */
  function ciz(i) {
    const img = enYakin(i);
    if (!img) return;
    const tw = tuval.width, th = tuval.height;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const olcek = Math.max(tw / iw, th / ih);
    const w = iw * olcek, h = ih * olcek;
    ctx.drawImage(img, (tw - w) / 2, (th - h) / 2, w, h);
    cizilen = i;
  }

  /* ---------- Kaydırma oranı ---------- */
  function oranHesapla() {
    const r = sahne.getBoundingClientRect();
    const yol = r.height - innerHeight;
    return Math.min(1, Math.max(0, -r.top / yol));
  }

  function bolumGuncelle(kare, oran) {
    let b = 0;
    for (let k = 0; k < BOLUM_BASLARI.length; k++) if (kare >= BOLUM_BASLARI[k]) b = k;
    if (b !== aktifBolum) {
      bolumler.forEach((el, k) => el.classList.toggle('aktif', k === b));
      aktifBolum = b;
    }
    ilerleme.style.transform = `scaleX(${oran})`;
  }

  /* ---------- Animasyon döngüsü (yalnızca gerektiğinde çalışır) ---------- */
  function dongu() {
    const fark = hedef - simdiki;
    simdiki = (azHareket || Math.abs(fark) < 0.05) ? hedef : simdiki + fark * 0.2;
    const kare = Math.round(simdiki);
    if (kare !== cizilen) ciz(kare);
    if (simdiki !== hedef) requestAnimationFrame(dongu);
    else calisiyor = false;
  }

  function kaydirildi() {
    const oran = oranHesapla();
    hedef = oran * (KARE_SAYISI - 1);
    bolumGuncelle(Math.round(hedef), oran);
    if (!calisiyor) { calisiyor = true; requestAnimationFrame(dongu); }
  }

  /* ---------- Yükleme sırası: 0, sonra her 16., 8., 4., 2., 1. kare ---------- */
  function yuklemeSirasi() {
    const sira = [], gorulen = new Set();
    for (const adim of [16, 8, 4, 2, 1]) {
      for (let i = 0; i < KARE_SAYISI; i += adim) {
        if (!gorulen.has(i)) { gorulen.add(i); sira.push(i); }
      }
    }
    return sira;
  }

  function kareYukle(i) {
    return new Promise((coz) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = `${klasor}${String(i).padStart(3, '0')}.avif`;
      const bitti = () => {
        kareler[i] = img;
        yuklenen++;
        yukleniyorCubuk.style.width = `${(yuklenen / KARE_SAYISI) * 100}%`;
        // İlk kare geldiğinde posteri gizle ve çiz
        if (i === 0) { boyutla(); ciz(Math.round(simdiki)); poster.classList.add('gizli'); }
        // Şu an gösterilmesi gereken kareye daha yakın bir kare geldiyse yeniden çiz
        else if (Math.abs(i - Math.round(simdiki)) < Math.abs(cizilen - Math.round(simdiki))) { cizilen = -1; ciz(Math.round(simdiki)); }
        coz();
      };
      img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(bitti);
      img.onerror = () => { yuklenen++; coz(); };
    });
  }

  async function hepsiniYukle() {
    const sira = yuklemeSirasi();
    const ESZAMANLI = 6;
    let siradaki = 0;
    const isci = async () => { while (siradaki < sira.length) await kareYukle(sira[siradaki++]); };
    await Promise.all(Array.from({ length: ESZAMANLI }, isci));
    yukleniyor.classList.add('bitti');
  }

  /* ---------- Başlat ---------- */
  boyutla();
  kaydirildi();
  addEventListener('scroll', kaydirildi, { passive: true });
  addEventListener('resize', () => { boyutla(); kaydirildi(); });

  // Sahneye yaklaşınca yüklemeye başla (ilk açılışı yavaşlatmasın diye)
  const gozcu = new IntersectionObserver((girdiler) => {
    if (girdiler.some((g) => g.isIntersecting)) { gozcu.disconnect(); hepsiniYukle(); }
  }, { rootMargin: '150% 0px' });
  gozcu.observe(sahne);
})();
