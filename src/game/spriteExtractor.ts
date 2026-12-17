import { CHARACTERS } from './characters';

export interface ExtractedCharacterAssets {
  id: string;
  spriteCanvas: HTMLCanvasElement;
  spriteDataUrl: string;
  portraitDataUrl: string;
  aspectRatio: number;
}

const assetCache = new Map<string, ExtractedCharacterAssets>();
let loadingPromise: Promise<Map<string, ExtractedCharacterAssets>> | null = null;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load image ${url}: ${String(err)}`));
    img.src = url;
  });
}

function isNearWhite(r: number, g: number, b: number, a: number, lumThreshold: number, satThreshold: number): boolean {
  if (a < 20) return true;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max - min;
  const lum = (r + g + b) / 3;
  return lum >= lumThreshold && sat <= satThreshold;
}

/**
 * Removes white studio background via 4-edge flood fill (preserving interior white armor/eyes/fur),
 * then removes large enclosed pure-white pockets (e.g. inside sun halos / staff gaps),
 * de-fringes remaining halo edges, and trims to the tightest opaque bounding box.
 */
function extractCleanCutout(
  img: HTMLImageElement,
  box: { x0: number; y0: number; x1: number; y1: number },
  isPixelSprite: boolean
): HTMLCanvasElement {
  const sx = Math.max(0, Math.floor(img.naturalWidth * box.x0));
  const sy = Math.max(0, Math.floor(img.naturalHeight * box.y0));
  const sw = Math.max(1, Math.floor(img.naturalWidth * (box.x1 - box.x0)));
  const sh = Math.max(1, Math.floor(img.naturalHeight * (box.y1 - box.y0)));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const imgData = ctx.getImageData(0, 0, sw, sh);
  const data = imgData.data;
  const total = sw * sh;
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);

  const lumThresh = isPixelSprite ? 232 : 238;
  const satThresh = isPixelSprite ? 26 : 22;

  let head = 0;
  let tail = 0;

  const trySeed = (idx: number) => {
    if (bgMask[idx]) return;
    const o = idx * 4;
    if (isNearWhite(data[o], data[o + 1], data[o + 2], data[o + 3], lumThresh, satThresh)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < sw; x++) {
    trySeed(x);
    trySeed((sh - 1) * sw + x);
  }
  for (let y = 0; y < sh; y++) {
    trySeed(y * sw);
    trySeed(y * sw + (sw - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % sw;
    const y = (idx - x) / sw;

    if (x > 0) trySeed(idx - 1);
    if (x < sw - 1) trySeed(idx + 1);
    if (y > 0) trySeed(idx - sw);
    if (y < sh - 1) trySeed(idx + sw);
  }

  // Pass 2: Catch enclosed pure-white background pockets (sun halo spokes, staff gaps)
  // Only remove contiguous pure-white regions >= 35 pixels so eyes/highlights stay safe.
  const visitedPocket = new Uint8Array(total);
  const pocketQueue = new Int32Array(total);
  const minPocketPixels = isPixelSprite ? 22 : 45;

  for (let i = 0; i < total; i++) {
    if (bgMask[i] || visitedPocket[i]) continue;
    const o = i * 4;
    if (!isNearWhite(data[o], data[o + 1], data[o + 2], data[o + 3], 247, 10)) continue;

    let pHead = 0;
    let pTail = 0;
    visitedPocket[i] = 1;
    pocketQueue[pTail++] = i;

    while (pHead < pTail) {
      const idx = pocketQueue[pHead++];
      const x = idx % sw;
      const y = (idx - x) / sw;
      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < sw - 1 ? idx + 1 : -1,
        y > 0 ? idx - sw : -1,
        y < sh - 1 ? idx + sw : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || bgMask[n] || visitedPocket[n]) continue;
        const no = n * 4;
        if (isNearWhite(data[no], data[no + 1], data[no + 2], data[no + 3], 245, 12)) {
          visitedPocket[n] = 1;
          pocketQueue[pTail++] = n;
        }
      }
    }

    if (pTail >= minPocketPixels) {
      for (let k = 0; k < pTail; k++) {
        bgMask[pocketQueue[k]] = 1;
      }
    }
  }

  // Apply transparency and soft edge de-fringe
  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = y * sw + x;
      const o = idx * 4;
      if (bgMask[idx]) {
        data[o + 3] = 0;
      } else {
        // Check if adjacent to background for subtle de-fringing
        const touchesBg =
          (x > 0 && bgMask[idx - 1]) ||
          (x < sw - 1 && bgMask[idx + 1]) ||
          (y > 0 && bgMask[idx - sw]) ||
          (y < sh - 1 && bgMask[idx + sw]);

        if (touchesBg && !isPixelSprite) {
          const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
          const sat = Math.max(data[o], data[o + 1], data[o + 2]) - Math.min(data[o], data[o + 1], data[o + 2]);
          if (lum > 210 && sat < 35) {
            data[o + 3] = Math.round(data[o + 3] * 0.35);
          }
        }

        if (data[o + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    return canvas;
  }

  const pad = 4;
  const tx = Math.max(0, minX - pad);
  const ty = Math.max(0, minY - pad);
  const tw = Math.min(sw - tx, maxX - minX + 1 + pad * 2);
  const th = Math.min(sh - ty, maxY - minY + 1 + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = tw;
  trimmed.height = th;
  const tCtx = trimmed.getContext('2d');
  if (tCtx) {
    tCtx.drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);
  }
  return trimmed;
}

export async function preloadAllCharacterAssets(): Promise<Map<string, ExtractedCharacterAssets>> {
  if (assetCache.size === CHARACTERS.length) {
    return assetCache;
  }
  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = (async () => {
    const uniqueUrls = Array.from(new Set(CHARACTERS.map((c) => c.crop.sourceUrl)));
    const loadedImages = new Map<string, HTMLImageElement>();
    await Promise.all(
      uniqueUrls.map(async (url) => {
        const img = await loadImage(url);
        loadedImages.set(url, img);
      })
    );

    for (const char of CHARACTERS) {
      const img = loadedImages.get(char.crop.sourceUrl);
      if (!img) continue;

      const spriteCanvas = extractCleanCutout(img, char.crop.spriteBox, true);
      const portraitCanvas = extractCleanCutout(img, char.crop.portraitBox, false);

      assetCache.set(char.id, {
        id: char.id,
        spriteCanvas,
        spriteDataUrl: spriteCanvas.toDataURL('image/png'),
        portraitDataUrl: portraitCanvas.toDataURL('image/png'),
        aspectRatio: spriteCanvas.width / Math.max(1, spriteCanvas.height),
      });
    }

    return assetCache;
  })();

  return loadingPromise;
}

export function getCachedCharacterAssets(id: string): ExtractedCharacterAssets | undefined {
  return assetCache.get(id);
}
