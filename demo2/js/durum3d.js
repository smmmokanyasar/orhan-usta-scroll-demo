/*
 * Dürüm hazırlama sahnesi (Three.js, koddan üretilen 3D)
 *
 * Kaydırma ilerlemesi (0–1) şu evrelere bölünür:
 *   0.00–0.08  lavaş tezgâhta, hafifçe döner
 *   0.06–0.36  döner ve garnitür lavaşın üstüne düşer
 *   0.36–0.48  lavaşın iki yanı içe katlanır
 *   0.46–0.80  lavaş alttan başlayarak rulo gibi sarılır (sarmal, yay uzunluğu korunur)
 *   0.80–1.00  dürüm servis pozuna döner, kâğıt sargı takılır
 *
 * Lavaş kendi düzleminde tanımlıdır: x sağa, y ileri (kameradan uzağa), z yukarı.
 * Her karede köşe noktaları bu düzlemden hesaplanır (katlama -> sarma).
 * Çizim yalnızca ilerleme değişince yapılır; boşta işlemci harcamaz.
 */
import * as THREE from 'three';

const R = 1.6;              // lavaş yarıçapı
const YAN_MENTESE = 0.98;   // sağ yan katlama çizgisi (x) — bu uç kâğıda girer
const SOL_MENTESE = 9;      // sol uç katlanmaz: açık kalır, dolgu görünür
const YAN_BUKUM = 0.1;      // yan katlamanın büküm yarıçapı
const R_IC = 0.18;          // rulonun iç yarıçapı (döner bu çekirdekte kalır)
const KALINLIK = 0.065;     // her yay biriminde yarıçap artışı (sarmalın sıklığı)

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const aralik = (p, a, b) => ease((p - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- Dokular (koddan) ---------- */
function lavasDokusu() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  // zemin: ızgarada ısıtılmış altın sarısı, kenara doğru daha kızarmış
  const zemin = g.createRadialGradient(512, 512, 60, 512, 512, 520);
  zemin.addColorStop(0, '#ebcd94');
  zemin.addColorStop(0.75, '#e0b778');
  zemin.addColorStop(1, '#c58f4f');
  g.fillStyle = zemin;
  g.fillRect(0, 0, 1024, 1024);
  // ince un tozu / doku
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  // pişme kabarcıkları: yumuşak kenarlı kahverengi lekeler
  for (let i = 0; i < 230; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024;
    const r = 3 + Math.random() ** 2 * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.35 + Math.random() * 0.45;
    gr.addColorStop(0, `rgba(${110 + Math.random() * 30},${62 + Math.random() * 20},${24},${a})`);
    gr.addColorStop(0.55, `rgba(150,92,40,${a * 0.5})`);
    gr.addColorStop(1, 'rgba(160,100,45,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // ızgara izleri: çapraz, kesik kesik koyu şeritler (lavaş ızgarada ısıtılır)
  g.save();
  g.translate(512, 512); g.rotate(0.6);
  g.filter = 'blur(2.5px)';
  g.lineCap = 'round';
  for (let s = -720; s <= 720; s += 40) {
    let y = -720;
    while (y < 720) {
      const l = 30 + Math.random() * 120;
      if (Math.random() < 0.6) {
        g.strokeStyle = `rgba(${70 + Math.random() * 30},${36 + Math.random() * 14},12,${0.15 + Math.random() * 0.35})`;
        g.lineWidth = 4 + Math.random() * 6;
        g.beginPath(); g.moveTo(s + rnd(-3, 3), y); g.lineTo(s + rnd(-3, 3), y + l); g.stroke();
      }
      y += l + 6 + Math.random() * 40;
    }
  }
  g.restore();
  // yanık noktaları
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024, r = 2 + Math.random() * 7;
    g.fillStyle = `rgba(45,22,8,${0.3 + Math.random() * 0.4})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Beyaz kese kâğıdı, üstünde siyah "Orhan Usta" damgası (gerçek logodan, siyaha boyanmış).
// Dokuda: genişlik = kâğıdın çevresi, yükseklik = dürüm ekseni boyunca.
function sargiDokusu(logo) {
  const W = 1024, H = 460;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f4ef'; g.fillRect(0, 0, W, H);
  // kâğıt lifi
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(90,80,70,${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 1); }
  // kırışık izleri: açık-koyu ince çizgi çiftleri
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * W, y = Math.random() * H, a = Math.random() * Math.PI, l = 30 + Math.random() * 140;
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    g.lineWidth = 1 + Math.random() * 2;
    g.strokeStyle = `rgba(120,110,100,${0.05 + Math.random() * 0.12})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.moveTo(x + 2, y + 1); g.lineTo(x + dx + 2, y + dy + 1); g.stroke();
  }
  // logoyu siyah mürekkebe çevir
  const lc = document.createElement('canvas');
  lc.width = logo.width; lc.height = logo.height;
  const lg = lc.getContext('2d');
  lg.drawImage(logo, 0, 0);
  lg.globalCompositeOperation = 'source-in';
  lg.fillStyle = '#1d1916'; lg.fillRect(0, 0, lc.width, lc.height);
  // damgalar: çapraz, şaşırtmalı ızgara; yatayda kenardan taşanlar karşı kenarda devam eder
  const boy = 176, en = boy * logo.width / logo.height;
  const yerler = [];
  for (let sira = 0; sira < 3; sira++) for (let sut = 0; sut < 4; sut++) yerler.push([sut * 256 + (sira % 2) * 128 + 64, 70 + sira * 165]);
  for (const [x, y] of yerler) {
    for (const kay of [-W, 0, W]) {
      g.save();
      g.translate(x + kay, y);
      g.rotate(-0.55);
      g.globalAlpha = 0.88;
      g.drawImage(lc, -en / 2, -boy / 2, en, boy);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Kese kâğıdı: bir ucu açık (hafif açılmış, dalgalı kenar), öbür ucu büzülüp kapanmış, buruşuk tüp.
// Birim ölçü: x 0 (açık ağız) → 1 (kapalı uç), yarıçap 1. Sahnede ölçeklenir.
function sargiGeometrisi() {
  const NA = 80, NL = 34, faz = Math.random() * 6;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NL; j++) {
    const t = j / NL;
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI * 2;
      // buruşukluk (tam sayı katsayılar: dikiş yerinde kopukluk olmaz)
      let r = 1 + 0.035 * Math.sin(a * 5 + t * 7 + faz) + 0.025 * Math.sin(a * 11 - t * 13) + 0.016 * Math.sin(a * 19 + t * 29 + faz);
      let x = t;
      if (t < 0.14) { const k = 1 - t / 0.14; r += 0.07 * k * k; }                         // ağız biraz açık
      if (j === 0) x += 0.035 * Math.sin(a * 6 + faz) + 0.02 * Math.sin(a * 13);           // yırtık gibi dalgalı kenar
      if (t > 0.8) { const k = (t - 0.8) / 0.2; r *= 1 - 0.72 * k * k; x += 0.02 * k * Math.sin(a * 9); }   // uç büzülür
      pos.push(x, Math.cos(a) * r, Math.sin(a) * r);
      uv.push(i / NA, t);
    }
  }
  const satir = NA + 1;
  for (let j = 0; j < NL; j++) for (let i = 0; i < NA; i++) {
    const a = j * satir + i, b = a + 1, c = a + satir, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  // kapalı ucun buruşuk kapağı
  const merkez = pos.length / 3;
  pos.push(1.04, 0, 0); uv.push(0.5, 1);
  const son = NL * satir;
  for (let i = 0; i < NA; i++) idx.push(son + i, son + i + 1, merkez);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Domates dilimi kesiti: kırmızı kabuk, açık etli kısım, tohum odacıkları
function domatesDokusu() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b81d12'; g.fillRect(0, 0, 256, 256);
  const et = g.createRadialGradient(128, 128, 10, 128, 128, 118);
  et.addColorStop(0, '#f06a4c'); et.addColorStop(0.8, '#de3b26'); et.addColorStop(1, '#c4261a');
  g.fillStyle = et; g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2); g.fill();
  for (let k = 0; k < 6; k++) {   // odacıklar
    const a = (k / 6) * Math.PI * 2 + 0.3, x = 128 + Math.cos(a) * 62, y = 128 + Math.sin(a) * 62;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(250,140,105,0.9)'; g.beginPath(); g.ellipse(0, 0, 30, 20, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f3d79a';
    for (let s = 0; s < 7; s++) { g.beginPath(); g.ellipse(rnd(-18, 18), rnd(-10, 10), 4, 2.4, Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  g.fillStyle = 'rgba(245,120,90,0.9)'; g.beginPath(); g.arc(128, 128, 22, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Lavaş geometrisi: kutupsal ızgara (kenar pürüzsüz, bükülmeye uygun) ---------- */
function lavasGeometrisi(halka = 64, dilim = 180) {
  const sayi = 1 + halka * dilim;
  const duz = new Float32Array(sayi * 3);   // düz haldeki (x, y) — kaynak
  const pos = new Float32Array(sayi * 3);
  const uv = new Float32Array(sayi * 2);
  const idx = [];
  // merkez
  duz[0] = 0; duz[1] = 0; uv[0] = 0.5; uv[1] = 0.5;
  for (let h = 1; h <= halka; h++) {
    const r = (h / halka) * R;
    for (let d = 0; d < dilim; d++) {
      const a = (d / dilim) * Math.PI * 2;
      // kenara hafif düzensizlik: el açması lavaş
      const kenar = h === halka ? 1 + Math.sin(a * 7) * 0.006 + Math.sin(a * 13 + 1) * 0.004 : 1;
      const i = 1 + (h - 1) * dilim + d;
      duz[i * 3] = Math.cos(a) * r * kenar;
      duz[i * 3 + 1] = Math.sin(a) * r * kenar;
      uv[i * 2] = 0.5 + duz[i * 3] / (2 * R);
      uv[i * 2 + 1] = 0.5 + duz[i * 3 + 1] / (2 * R);
    }
  }
  for (let d = 0; d < dilim; d++) idx.push(0, 1 + d, 1 + ((d + 1) % dilim));
  for (let h = 1; h < halka; h++) {
    for (let d = 0; d < dilim; d++) {
      const a = 1 + (h - 1) * dilim + d, b = 1 + (h - 1) * dilim + ((d + 1) % dilim);
      const c = a + dilim, e = b + dilim;
      idx.push(a, c, b, b, c, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.userData.duz = duz;
  return geo;
}

/* ---------- Deformasyon: yan katlama + sarmal sarma ---------- */
const _o = { x: 0, y: 0, z: 0 };

// Bir çizgiden ötesini (d > 0) yarıçapı rb olan bir bükümle A açısına kadar katlar.
// Çıktı: [çizgiye göre yatay uzaklık, yükseklik]
function buk(d, rb, A) {
  if (A <= 1e-4) return [d, 0];
  const yay = A * rb;
  if (d <= yay) { const t = d / rb; return [rb * Math.sin(t), rb * (1 - Math.cos(t))]; }
  const bx = rb * Math.sin(A), bz = rb * (1 - Math.cos(A));
  const k = d - yay;
  return [bx + k * Math.cos(A), bz + k * Math.sin(A)];
}

// s: durum (yanAci, onY = sarmanın ön çizgisi)
function donustur(x, y, z0, s) {
  // 1) yan katlama
  let X = x, Z = z0;
  const ax = Math.abs(x), mentese = x > 0 ? YAN_MENTESE : SOL_MENTESE;
  if (ax > mentese && s.yanAci > 0) {
    const [dx, dz] = buk(ax - mentese, YAN_BUKUM, s.yanAci);
    X = Math.sign(x) * (mentese + dx);
    Z = z0 + dz;
  }
  // 2) sarma: ön çizginin gerisindeki (y < onY) kısım sarmala sarılır
  const L = s.onY + R;                 // şu ana kadar sarılan uzunluk
  if (y < s.onY && L > 1e-4) {
    const rDis = R_IC + KALINLIK * L;  // dış yarıçap
    const u = s.onY - y;               // ön çizgiden geriye yay uzunluğu
    const r = R_IC + KALINLIK * (L - u);
    // r(u) doğrusal azalırken açı: φ = (1/k)·ln(rDis / r)
    const phi = Math.log(rDis / r) / KALINLIK;
    const rr = r - Z;                  // yukarı yön, rulonun içine doğru
    // açık uçta (solda) lavaşın geniş orta katları biraz toplanır; dolgu dışarıdan görünsün
    if (X < -1.18) X = -1.18 + (X + 1.18) * lerp(1, 0.3, Math.min(1, u / 0.25));
    _o.x = X;
    _o.y = s.onY - rr * Math.sin(phi);
    _o.z = rDis - rr * Math.cos(phi);
    return _o;
  }
  _o.x = X; _o.y = y; _o.z = Z;
  return _o;
}

/* ---------- Döner dilimi, kürek ---------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;   // yaklaşık [-1, 1], ortası yoğun

const DOLGU_Y = -1.02;                  // dolgu bandının ortası (lavaşın alt kısmı)
const DOKME_BAS = 0.13, DOKME_SURE = 0.17, DUSUS = 0.035;
const KUREK_X0 = 0.62, KUREK_X1 = -1.05;

// Kürek pozu (lavaş düzleminde): gelir, eğilip soldan sağa döker, çekilir
function kurekPoz(p, nesne) {
  const gir = aralik(p, 0.02, DOKME_BAS);
  const dok = aralik(p, DOKME_BAS, DOKME_BAS + DOKME_SURE);
  const cik = aralik(p, DOKME_BAS + DOKME_SURE + 0.005, 0.39);
  let x = lerp(lerp(2.9, KUREK_X0, gir), KUREK_X1, dok);
  x = lerp(x, 2.6, cik);
  nesne.position.set(x, lerp(-0.4, DOLGU_Y + 0.05, gir), lerp(1.6, 0.36, gir) + cik * 1.3);
  const egim = Math.min(1, dok * 3.5) * 1.05;                 // kepçeyi yana yatırır
  nesne.rotation.set(lerp(egim, 0.3, cik), lerp(-0.3, -0.42, gir), -0.32);   // x: yatırma, y: sap yukarı, z: sap sağa-geri
  nesne.visible = p > 0.02 && cik < 0.999;
  nesne.updateMatrix();
}

// Fotoğraftan rastgele bir parça kesip yırtık kenarlı, kenarı kızarmış yaprak yapar
function donerDokusu(img) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const sw = 140 + Math.random() * 140, sh = sw * 0.5;
  g.drawImage(img, Math.random() * (img.width - sw), Math.random() * (img.height - sh), sw, sh, 0, 0, 256, 128);
  // pişmiş et rengine çek (fotoğraf çiğe yakın pembe tonlar içeriyor)
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgb(${178 + Math.random() * 32},${132 + Math.random() * 24},${94 + Math.random() * 20})`;   // tavuk döner tonu
  g.fillRect(0, 0, 256, 128);
  g.globalCompositeOperation = 'source-over';
  // yırtık kenarlı yaprak şekli
  const yol = new Path2D();
  const N = 46, faz = Math.random() * 6;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 1 - Math.random() * 0.16 - Math.abs(Math.sin(a * 2.5 + faz)) * 0.08;
    const x = 128 + Math.cos(a) * 120 * r, y = 64 + Math.sin(a) * 58 * r;
    if (i) yol.lineTo(x, y); else yol.moveTo(x, y);
  }
  yol.closePath();
  // kenardaki kızarmış kabuk
  g.save();
  g.clip(yol);
  g.lineJoin = 'round';
  g.lineWidth = 22; g.strokeStyle = 'rgba(92,44,14,0.55)'; g.stroke(yol);
  g.lineWidth = 8; g.strokeStyle = 'rgba(48,20,6,0.6)'; g.stroke(yol);
  g.restore();
  // şeklin dışını sil
  g.globalCompositeOperation = 'destination-in';
  g.fill(yol);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// İnce, kendi üstüne kıvrılmış, hafif buruşuk dilim
function donerGeometrisi() {
  const w = rnd(0.13, 0.2), h = rnd(0.065, 0.095);
  const g = new THREE.PlaneGeometry(w, h, 12, 5);
  const p = g.attributes.position;
  const rc = rnd(0.06, 0.18), tw = rnd(-3, 3), faz = Math.random() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const a = x / rc;
    let X = rc * Math.sin(a), Z = rc * (1 - Math.cos(a));
    Z += x * y * tw + Math.sin(x * 55 + faz) * 0.004 + Math.sin(y * 80 + faz) * 0.003;
    p.setXYZ(i, X, y, Z);
  }
  g.computeVertexNormals();
  return g;
}

function kurekOlustur() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 0);
  gr.addColorStop(0, '#5a3214'); gr.addColorStop(0.25, '#7a4a22'); gr.addColorStop(1, '#a8743d');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 60; i++) {   // ahşap lifleri
    g.strokeStyle = `rgba(60,30,10,${Math.random() * 0.25})`;
    g.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * 64;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + rnd(-6, 6), 340, y + rnd(-6, 6), 512, y + rnd(-4, 4)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, side: THREE.DoubleSide });
  const grp = new THREE.Group();
  // kepçe: kürenin alt kapağından yayvan bir çanak
  const kase = new THREE.Mesh(
    new THREE.SphereGeometry(1, 36, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38)
      .rotateX(Math.PI / 2).translate(0, 0, 0.368).scale(0.25, 0.16, 0.07),
    mat
  );
  const sap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 1.7, 14).rotateZ(Math.PI / 2).translate(0.25 + 0.83, 0, 0.03), mat);
  kase.castShadow = sap.castShadow = true;
  grp.add(kase, sap);
  grp.matrixAutoUpdate = false;
  return grp;
}

/* ---------- Sahne ---------- */
export async function durumSahnesi(tuval) {
  const resimYukle = (yol) => new Promise((coz, red) => {
    const im = new Image();
    im.onload = () => coz(im);
    im.onerror = red;
    im.src = new URL(yol, import.meta.url).href;
  });
  // gerçek döner dokusu (videodan kesildi) ve kese kâğıdındaki damga için logo
  const [donerFoto, logo] = await Promise.all([resimYukle('../assets/doner-doku.jpg'), resimYukle('../assets/logo-beyaz.png')]);

  const cizici = new THREE.WebGLRenderer({ canvas: tuval, antialias: true, alpha: true, powerPreference: 'high-performance' });
  cizici.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  cizici.outputColorSpace = THREE.SRGBColorSpace;
  cizici.toneMapping = THREE.ACESFilmicToneMapping;
  cizici.toneMappingExposure = 1.05;
  cizici.shadowMap.enabled = true;
  cizici.shadowMap.type = THREE.PCFShadowMap;

  const sahne = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

  // Işık: sıcak ana ışık (ateş tarafı), yumuşak dolgu
  sahne.add(new THREE.HemisphereLight(0xfff1d6, 0x3a2216, 0.9));
  const ana = new THREE.DirectionalLight(0xffd7a0, 2.6);
  ana.position.set(-2.5, 5, 2.5);
  ana.castShadow = true;
  ana.shadow.mapSize.set(1024, 1024);
  ana.shadow.camera.left = -3; ana.shadow.camera.right = 3;
  ana.shadow.camera.top = 3; ana.shadow.camera.bottom = -3;
  ana.shadow.radius = 6; ana.shadow.bias = -0.0008;
  sahne.add(ana);
  const arka = new THREE.DirectionalLight(0xff8a3d, 1.1);
  arka.position.set(3, 2, -3);
  sahne.add(arka);

  // Tezgâh gölgesi
  const zemin = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.38 }));
  zemin.rotation.x = -Math.PI / 2;
  zemin.receiveShadow = true;
  sahne.add(zemin);

  // Lavaş düzlemi grubu: yerel (x, y, z) -> dünya (x, z yukarı)
  const kok = new THREE.Group();          // servis pozunda döndürülecek
  sahne.add(kok);
  const duzlem = new THREE.Group();
  duzlem.rotation.x = -Math.PI / 2;       // yerel z = dünya yukarı, yerel y = dünya -z
  kok.add(duzlem);

  // telefonda daha seyrek ızgara (işlemci yükü ~%60 azalır, görüntü farkı fark edilmez)
  const kucukEkran = matchMedia('(max-width: 820px)').matches;
  const geo = kucukEkran ? lavasGeometrisi(40, 120) : lavasGeometrisi();
  const lavas = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: lavasDokusu(), roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
  }));
  lavas.castShadow = true; lavas.receiveShadow = true;
  duzlem.add(lavas);

  /* --- Tahta kürek (videodaki gibi) --- */
  const kurek = kurekOlustur();
  kurek.rotation.order = 'ZYX';
  duzlem.add(kurek);
  const kurekHesap = new THREE.Object3D();   // görünmez kopya: geçmiş/gelecek pozu hesaplamak için
  kurekHesap.rotation.order = 'ZYX';

  /* --- Döner: gerçek fotoğraftan kesilmiş, kenarı yırtık, kıvrık yaprak dilimler --- */
  const malzemeler = [];
  const CESIT = 6, CESIT_ADET = kucukEkran ? 40 : 58;
  const qGecici = new THREE.Quaternion(), eGecici = new THREE.Euler();
  for (let k = 0; k < CESIT; k++) {
    const mesh = new THREE.InstancedMesh(donerGeometrisi(), new THREE.MeshStandardMaterial({
      map: donerDokusu(donerFoto), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.48, metalness: 0,
    }), CESIT_ADET);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.frustumCulled = false;   // parçalar sürekli yer değiştiriyor; sınır kutusu eskiyor
    const veri = [];
    for (let i = 0; i < CESIT_ADET; i++) {
      const sira = Math.random();
      const birak = DOKME_BAS + sira * DOKME_SURE;           // kürekten kayıp düştüğü an
      kurekPoz(birak, kurekHesap);
      const yy = DOLGU_Y + gauss() * 0.15;
      const tepe = 1 - Math.min(1, Math.abs(yy - DOLGU_Y) / 0.22);   // ortası tepe gibi kabarık
      const d = {
        // lavaştaki yeri: kürek o an neredeyse oraya döker
        x: THREE.MathUtils.clamp(kurekHesap.position.x + gauss() * 0.2, -1.2, 0.84),
        y: yy, z: 0.012 + tepe * rnd(0.01, 0.1),
        // kürekteki yeri (kürek yerel koordinatı)
        k: new THREE.Vector3(gauss() * 0.13, gauss() * 0.07, 0.01 + Math.random() * 0.07),
        kq: new THREE.Quaternion().setFromEuler(eGecici.set(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(0, Math.PI * 2))),
        hq: new THREE.Quaternion().setFromEuler(eGecici.set(rnd(-0.45, 0.45), rnd(-0.45, 0.45), rnd(0, Math.PI * 2))),
        birak, s: rnd(0.8, 1.15),
      };
      // düşüşün başladığı nokta ve yön (kürek pozundan)
      kurekHesap.updateMatrix();
      d.bas = d.k.clone().applyMatrix4(kurekHesap.matrix);
      d.basq = kurekHesap.quaternion.clone().multiply(d.kq);
      veri.push(d);
    }
    duzlem.add(mesh);
    malzemeler.push({ mesh, veri, tur: 'doner' });
  }

  // açık uca (sola) düşen parçalar: sarılınca ağızdan dışarı taşacak demetin parçası
  function ucBilgisi(d) {
    d.uc = d.x < -0.85;
    if (!d.uc) return;
    d.ua = Math.random() * Math.PI * 2;
    d.ur = rnd(0.03, 0.12) + Math.max(0, -(d.x + 1.15)) * 0.3;   // dışarıda kalan daha geniş açılır
    d.uq = new THREE.Quaternion().setFromEuler(eGecici.set(rnd(-0.9, 0.9), rnd(-0.9, 0.9), rnd(0, Math.PI * 2)));
  }
  for (const { veri } of malzemeler) veri.forEach(ucBilgisi);

  /* --- Garnitür: döner bittikten sonra üstten serpilir --- */
  function garnitur(sayi, geom, malzeme, renkler, yukseklik, xAralik) {
    const mesh = new THREE.InstancedMesh(geom, malzeme, sayi);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const veri = [];
    for (let i = 0; i < sayi; i++) {
      mesh.setColorAt(i, new THREE.Color(renkler[Math.floor(Math.random() * renkler.length)]).offsetHSL(0, 0, rnd(-0.05, 0.05)));
      const yy = DOLGU_Y + gauss() * 0.13;   // x: yarısına yakını açık uca (sola) yoğun
      veri.push({
        x: Math.random() < 0.45 ? rnd(xAralik[0], xAralik[0] + 0.4) : rnd(xAralik[0], xAralik[1]), y: yy, z: rnd(yukseklik[0], yukseklik[1]) * (1 - Math.min(1, Math.abs(yy - DOLGU_Y) / 0.25) * 0.6),
        hq: new THREE.Quaternion().setFromEuler(eGecici.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(0, Math.PI))),
        sira: Math.random(), s: rnd(0.8, 1.2),
      });
    }
    mesh.instanceColor.needsUpdate = true;
    veri.forEach(ucBilgisi);
    duzlem.add(mesh);
    malzemeler.push({ mesh, veri, tur: 'garnitur' });
  }
  // domates: iri yarım ay dilimler (kesit dokulu), bir kısmı açık uçtan dışarı taşar
  const domatesYuz = new THREE.MeshStandardMaterial({ map: domatesDokusu(), roughness: 0.32 });
  const domatesKabuk = new THREE.MeshStandardMaterial({ color: '#b51c12', roughness: 0.3, side: THREE.DoubleSide });
  garnitur(18, new THREE.CylinderGeometry(0.085, 0.085, 0.016, 22, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
    [domatesKabuk, domatesYuz, domatesYuz], ['#ffffff', '#f3e6e2', '#ffeeee'], [0.1, 0.15], [-1.36, 0.72]);
  // soğan: ince beyaz halka yayları
  garnitur(34, new THREE.TorusGeometry(0.06, 0.011, 6, 20, Math.PI * 1.1).scale(1, 1, 0.55),
    new THREE.MeshStandardMaterial({ roughness: 0.38 }), ['#f6f1e8', '#efe7dc', '#f1e6ef'], [0.1, 0.17], [-1.38, 0.76]);

  /* --- Kâğıt sargı (son evre) --- */
  const sargi = new THREE.Mesh(
    sargiGeometrisi(),
    new THREE.MeshStandardMaterial({ map: sargiDokusu(logo), roughness: 0.9, side: THREE.DoubleSide })
  );
  sargi.castShadow = true;
  sargi.visible = false;
  duzlem.add(sargi);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const durum = { yanAci: 0, onY: -R };
  let ilerleme = -1, boyutDegisti = true, mobil = false;

  function boyutla() {
    const w = tuval.clientWidth, h = tuval.clientHeight;
    if (!w || !h) return;
    cizici.setSize(w, h, false);
    kamera.aspect = w / h;
    mobil = w < 820;
    kamera.updateProjectionMatrix();
    boyutDegisti = true;
  }

  const qBirim = new THREE.Quaternion();
  const hedef = new THREE.Vector3();

  function guncelle(p) {
    // --- evreler ---
    const serpme = aralik(p, 0.3, 0.4);
    durum.yanAci = aralik(p, 0.4, 0.5) * Math.PI * 0.96;
    durum.onY = lerp(-R, R, aralik(p, 0.48, 0.8));

    // --- kürek ---
    kurekPoz(p, kurek);
    const servis = aralik(p, 0.8, 0.97);

    // --- lavaş köşeleri ---
    const duz = geo.userData.duz, pos = geo.attributes.position.array;
    for (let i = 0, n = pos.length / 3; i < n; i++) {
      const o = donustur(duz[i * 3], duz[i * 3 + 1], 0, durum);
      pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    // --- malzemeler ---
    for (const { mesh, veri, tur } of malzemeler) {
      for (let i = 0; i < veri.length; i++) {
        const d = veri[i];
        if (tur === 'doner') {
          if (!kurek.visible && p < DOKME_BAS) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue; }
          if (p < d.birak) {
            // kürekte duruyor: kürekle birlikte hareket eder
            v.copy(d.k).applyMatrix4(kurek.matrix);
            q.copy(kurek.quaternion).multiply(d.kq);
            sc.setScalar(d.s);
            m4.compose(v, q, sc);
            mesh.setMatrixAt(i, m4);
            continue;
          }
          const f = Math.min(1, (p - d.birak) / DUSUS);
          if (f < 1) {
            // kayıp düşüyor: yerçekimi gibi hızlanır, hafif savrulur
            hedef.set(d.x, d.y, d.z);
            v.lerpVectors(d.bas, hedef, f * f);
            v.z += Math.sin(f * Math.PI) * 0.05;
            q.copy(d.basq).slerp(d.hq, ease(f));
            sc.setScalar(d.s);
            m4.compose(v, q, sc);
            mesh.setMatrixAt(i, m4);
            continue;
          }
        } else {
          const t = ease((serpme - d.sira * 0.6) / 0.4);
          if (t <= 0) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue; }
          if (t < 1) {
            v.set(d.x, d.y, d.z + (1 - t) * 1.4);
            q.copy(d.hq);
            sc.setScalar(d.s);
            m4.compose(v, q, sc);
            mesh.setMatrixAt(i, m4);
            continue;
          }
        }
        // lavaşa oturdu: artık lavaşla birlikte katlanır/sarılır
        const o = donustur(d.x, d.y, d.z, durum);
        v.set(o.x, o.y, o.z);
        // Sarılan parça rulonun çekirdeğine çekilir ve rulo eksenine (x) paralel yatar;
        // böylece lavaşın dışına taşmaz.
        let ic = 0;
        if (d.y < durum.onY) {
          ic = Math.min(1, (durum.onY - d.y) / 0.35);
          const rDis = R_IC + KALINLIK * (durum.onY + R);
          const fc = lerp(1, 0.5, ic);
          v.y = durum.onY + (v.y - durum.onY) * fc;
          v.z = rDis + (v.z - rDis) * fc;
          if (d.uc) {
            // açık uçtaki dolgu: dışarı taşar, ağızda dağınık bir demet olur (örnek görseldeki gibi)
            v.x += (d.x + 0.85) * 0.5 * ic;
            v.y = lerp(v.y, durum.onY + Math.cos(d.ua) * d.ur, ic);
            v.z = lerp(v.z, rDis + Math.sin(d.ua) * d.ur, ic);
          }
        }
        q.copy(d.hq).slerp(d.uc ? d.uq : qBirim, ic);
        sc.setScalar(d.s);
        m4.compose(v, q, sc);
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // --- kese kâğıdı: sağdan gelip dürümün sağ yarısını kapatır; sol uç açık kalır (dolgu görünür) ---
    const rDis = R_IC + KALINLIK * (durum.onY + R);
    const takma = aralik(p, 0.82, 0.96);
    sargi.visible = takma > 0.001;
    if (sargi.visible) {
      const rp = rDis + 0.05;
      sargi.scale.set(1.24, rp, rp);
      sargi.position.set(lerp(3.4, -0.06, takma), durum.onY, rDis);
    }

    // --- servis pozu: dönme noktası rulonun merkezi olur, dürüm çaprazlanıp kalkar ---
    // Rulo merkezi dünya koordinatında: (0, rDis, -onY)  [düzlem grubu x'te -90° döndü]
    const pivot = v.set(0, rDis, -durum.onY).multiplyScalar(servis).clone();
    duzlem.position.copy(pivot).negate();
    kok.position.set(pivot.x, pivot.y + servis * 0.45, pivot.z);
    // son poz (örnek görseldeki gibi): yatay, açık uç solda ve hafif bize dönük, kâğıtlı uç sağda
    kok.rotation.y = lerp(p * 0.25, 0.3 + aralik(p, 0.9, 1) * 0.3, servis);
    kok.rotation.z = lerp(0, -0.07, servis);
    kok.rotation.x = lerp(0, -0.12, servis);

    // --- kamera ---
    // 1) yukarıdan lavaşa bakar  2) sarmada alçalıp rulonun önünü izler  3) serviste dürüme yaklaşır
    const alcal = aralik(p, 0.42, 0.8);
    // dar/dikey ekranda yatay görüş azalır: kamerayı orana göre uzaklaştır
    const uzak = mobil ? Math.max(1.45, 1.0 / kamera.aspect) : 1;
    // dökme sırasında kamera döner bandına yaklaşır, sonra katlama için geri çekilir
    const yakin = aralik(p, 0.07, 0.17) * (1 - aralik(p, 0.33, 0.43));
    const odak1 = new THREE.Vector3(0, 0.12 * (1 - alcal), lerp(lerp(0.3, -DOLGU_Y * 0.85, yakin), -durum.onY * 0.55, alcal));
    const kam1 = new THREE.Vector3(
      lerp(0, 0.35, yakin),
      lerp(lerp(4.4, 2.2, yakin), 3.4, alcal) * uzak,
      odak1.z + lerp(lerp(4.3, 2.7, yakin), 4.2, alcal) * uzak
    );
    const odak2 = new THREE.Vector3(0, kok.position.y, kok.position.z);
    const kam2 = new THREE.Vector3(0.2, odak2.y + 0.95 * uzak, odak2.z + 5.2 * uzak);
    kamera.position.lerpVectors(kam1, kam2, servis);
    kamera.lookAt(odak1.lerp(odak2, servis));
    // masaüstünde nesne sağ yarıda dursun diye görüntüyü kaydır
    if (!mobil) kamera.setViewOffset(tuval.clientWidth, tuval.clientHeight, -tuval.clientWidth * lerp(0.2, 0.23, servis), 0, tuval.clientWidth, tuval.clientHeight);
    // mobilde yazı altta: nesneyi biraz yukarı al
    else kamera.setViewOffset(tuval.clientWidth, tuval.clientHeight, -tuval.clientWidth * 0.08 * servis, tuval.clientHeight * 0.14, tuval.clientWidth, tuval.clientHeight);
  }

  function ciz(p) {
    if (p === ilerleme && !boyutDegisti) return;
    if (boyutDegisti) boyutla();
    ilerleme = p;
    boyutDegisti = false;
    guncelle(p);
    cizici.render(sahne, kamera);
  }

  boyutla();
  return {
    ciz,
    yenidenBoyutla() { boyutDegisti = true; ciz(ilerleme < 0 ? 0 : ilerleme); },
  };
}
