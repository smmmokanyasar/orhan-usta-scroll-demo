/*
 * Dürüm bölümünün kaydırma kontrolü.
 * Three.js ve sahne yalnızca bölüme yaklaşınca yüklenir (ilk açılış hafif kalsın).
 */
const bolum = document.getElementById('durum');
const tuval = document.getElementById('durum-tuval');
const yazilar = [...bolum.querySelectorAll('.bolum')];
const ilerlemeCubugu = document.getElementById('durum-ilerleme');
const BASLAR = [0, 0.4, 0.8];   // 04 Lavaş & döner, 05 Sarma, 06 Servis
const azHareket = matchMedia('(prefers-reduced-motion: reduce)').matches;

let sahne = null, hedef = 0, simdiki = 0, calisiyor = false, aktif = -1;

function oran() {
  const r = bolum.getBoundingClientRect();
  return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
}

function yaziGuncelle(p) {
  let b = 0;
  BASLAR.forEach((s, i) => { if (p >= s) b = i; });
  if (b !== aktif) { yazilar.forEach((el, i) => el.classList.toggle('aktif', i === b)); aktif = b; }
  ilerlemeCubugu.style.transform = `scaleX(${p})`;
}

function dongu() {
  const fark = hedef - simdiki;
  simdiki = (azHareket || Math.abs(fark) < 0.0005) ? hedef : simdiki + fark * 0.16;
  if (sahne) sahne.ciz(simdiki);
  if (simdiki !== hedef) requestAnimationFrame(dongu); else calisiyor = false;
}

function kaydirildi() {
  hedef = oran();
  yaziGuncelle(hedef);
  if (!calisiyor) { calisiyor = true; requestAnimationFrame(dongu); }
}

addEventListener('scroll', kaydirildi, { passive: true });
addEventListener('resize', () => { if (sahne) sahne.yenidenBoyutla(); kaydirildi(); });
kaydirildi();

const gozcu = new IntersectionObserver(async (g) => {
  if (!g.some((x) => x.isIntersecting)) return;
  gozcu.disconnect();
  try {
    await document.fonts.ready;   // kâğıt sargıdaki yazı doğru fontla çizilsin
    const { durumSahnesi } = await import('./durum3d.js');
    sahne = await durumSahnesi(tuval);
    bolum.classList.add('hazir');
    sahne.ciz(simdiki);
    kaydirildi();
  } catch (err) {
    bolum.classList.add('desteksiz');   // WebGL yoksa yazılar yine okunur
    console.warn('3D sahne açılamadı:', err);
  }
}, { rootMargin: '120% 0px' });
gozcu.observe(bolum);
