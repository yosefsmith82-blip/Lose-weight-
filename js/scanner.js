// Barcode scanning + nutrition lookup.
// Uses the browser's built-in BarcodeDetector when available (Chrome/Android),
// otherwise loads the ZXing library on demand (iPhone Safari, Firefox).
// Product data comes from Open Food Facts (free, open database). Only the barcode number is sent.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm';

let zxingMod = null;
async function loadZxing() {
  if (!zxingMod) zxingMod = await import(/* @vite-ignore */ ZXING_URL);
  return zxingMod;
}

async function nativeDetector() {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const formats = FORMATS.filter(f => supported.includes(f));
    if (!formats.length) return null;
    return new window.BarcodeDetector({ formats });
  } catch { return null; }
}

/**
 * Start a live camera scan into a <video>. Calls onCode(code) once, then stops.
 * Returns a controller with stop() and torch(on).
 */
export async function startScan(video, onCode, onError) {
  let stopped = false;
  let stream = null;
  let zxControls = null;
  let raf = 0;

  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    try { zxControls?.stop(); } catch { /* noop */ }
    stream?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
  };

  const found = (code) => {
    if (stopped) return;
    stop();
    onCode(code);
  };

  if (!navigator.mediaDevices?.getUserMedia) {
    onError?.(new Error('Camera not available. The app must be opened over HTTPS (or installed) to use the camera.'));
    return { stop, torch: async () => false };
  }

  const constraints = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
  const detector = await nativeDetector();

  try {
    if (detector) {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.srcObject = stream;
      video.setAttribute('playsinline', '');
      await video.play();
      let busy = false;
      const tick = async () => {
        if (stopped) return;
        if (!busy && video.readyState >= 2) {
          busy = true;
          try {
            const codes = await detector.detect(video);
            if (codes.length) return found(codes[0].rawValue);
          } catch { /* frame not ready */ }
          busy = false;
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    } else {
      const { BrowserMultiFormatReader } = await loadZxing();
      const reader = new BrowserMultiFormatReader();
      zxControls = await reader.decodeFromConstraints(constraints, video, (result) => {
        if (result) found(result.getText());
      });
      stream = video.srcObject;
    }
  } catch (e) {
    stop();
    let msg = e?.message || String(e);
    if (e?.name === 'NotAllowedError') msg = 'Camera permission was denied. Allow camera access in your browser settings and try again.';
    if (e?.name === 'NotFoundError') msg = 'No camera found on this device.';
    onError?.(new Error(msg));
  }

  return {
    stop,
    async torch(on) {
      try {
        const track = (stream || video.srcObject)?.getVideoTracks?.()[0];
        if (!track?.getCapabilities?.().torch) return false;
        await track.applyConstraints({ advanced: [{ torch: on }] });
        return true;
      } catch { return false; }
    },
  };
}

/** Decode a barcode from a photo (fallback when live scanning isn't possible). */
export async function scanImageFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const detector = await nativeDetector();
    if (detector) {
      const bmp = await createImageBitmap(file);
      const codes = await detector.detect(bmp);
      if (codes.length) return codes[0].rawValue;
    }
    const { BrowserMultiFormatReader } = await loadZxing();
    const reader = new BrowserMultiFormatReader();
    const res = await reader.decodeFromImageUrl(url);
    return res.getText();
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ───────────── Open Food Facts ─────────────
const OFF_FIELDS = 'code,product_name,product_name_en,generic_name,brands,quantity,serving_size,serving_quantity,nutriments,image_front_small_url,nutriscore_grade,nova_group';
const cache = new Map();

function round(v, d = 1) { const f = 10 ** d; return Math.round((Number(v) || 0) * f) / f; }

export function normalizeProduct(p, code) {
  const n = p.nutriments || {};
  const servingG = Number(p.serving_quantity) || null;
  const kcal100 = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  const hasServing = n['energy-kcal_serving'] != null || (servingG && kcal100 != null);
  const per = (key) => {
    if (hasServing) {
      if (n[`${key}_serving`] != null) return n[`${key}_serving`];
      if (servingG && n[`${key}_100g`] != null) return n[`${key}_100g`] * servingG / 100;
    }
    return n[`${key}_100g`];
  };
  const cal = hasServing ? (n['energy-kcal_serving'] ?? kcal100 * servingG / 100) : kcal100;
  return {
    barcode: code || p.code,
    name: p.product_name || p.product_name_en || p.generic_name || 'Unknown product',
    brand: (p.brands || '').split(',')[0].trim(),
    serving: hasServing ? (p.serving_size || `${servingG} g`) : '100 g',
    servingG: hasServing ? servingG : 100,
    per100: {
      cal: round(kcal100, 0), protein: round(n.proteins_100g), carbs: round(n.carbohydrates_100g), fat: round(n.fat_100g),
    },
    cal: round(cal, 0),
    protein: round(per('proteins')),
    carbs: round(per('carbohydrates')),
    fat: round(per('fat')),
    fiber: round(per('fiber')),
    sugar: round(per('sugars')),
    sodium: round((per('sodium') || 0) * 1000, 0), // mg
    image: p.image_front_small_url || '',
    nutriscore: p.nutriscore_grade || '',
    quantity: p.quantity || '',
    source: 'openfoodfacts',
  };
}

export async function lookupBarcode(code) {
  code = String(code).replace(/\D/g, '');
  if (!code) return null;
  if (cache.has(code)) return cache.get(code);
  const variants = [code];
  if (code.length === 12) variants.push('0' + code); // UPC-A → EAN-13
  if (code.length === 13 && code.startsWith('0')) variants.push(code.slice(1));
  for (const c of variants) {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=${OFF_FIELDS}`, { headers: { Accept: 'application/json' } });
    if (!res.ok && res.status !== 404) throw new Error(`Lookup failed (${res.status})`);
    const data = await res.json().catch(() => null);
    if (data && data.status === 1 && data.product) {
      const prod = normalizeProduct(data.product, code);
      cache.set(code, prod);
      return prod;
    }
  }
  cache.set(code, null);
  return null;
}

export async function searchFoods(q, page = 1) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&page=${page}&fields=${OFF_FIELDS}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  return (data.products || [])
    .filter(p => p.product_name && p.nutriments && (p.nutriments['energy-kcal_100g'] != null || p.nutriments['energy_100g'] != null))
    .map(p => normalizeProduct(p, p.code));
}
