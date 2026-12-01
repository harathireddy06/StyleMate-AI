import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export interface PlacementAnchor {
  personDetected?: boolean;
  centerX: number; // 0..1000
  topY: number; // 0..1000
  bottomY: number; // 0..1000
  width: number; // 0..1000
  waistCenterX?: number; // 0..1000
  waistWidth?: number; // 0..1000
  bottomCenterX?: number; // 0..1000
  bottomWidth?: number; // 0..1000
  chinY?: number; // 0..1000 (keep head/face/neck above this safe)
  tiltDeg: number;
  garmentBox?: { top: number; left: number; bottom: number; right: number };
}

export interface TryOnAdjustments {
  offsetX: number; // -150..150 (normalized 0..1000 units)
  offsetY: number; // -150..150
  scaleW: number; // 0.6..1.5
  scaleH: number; // 0.6..1.5
  rotationDeg: number; // -25..25
  opacity: number; // 0.7..1.0
}

export const DEFAULT_TRYON_ADJUSTMENTS: TryOnAdjustments = {
  offsetX: 0,
  offsetY: 0,
  scaleW: 1,
  scaleH: 1,
  rotationDeg: 0,
  opacity: 0.96,
};

let poseLandmarkerPromise: Promise<PoseLandmarker | null> | null = null;
let tfLiteFilterInstalled = false;

function installTfLiteInfoFilter(): void {
  if (tfLiteFilterInstalled || typeof console === 'undefined') return;
  tfLiteFilterInstalled = true;
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (/^INFO:\s*Created TensorFlow Lite\b/i.test(first) || /XNNPACK delegate for CPU/i.test(first)) {
      return;
    }
    origError(...args);
  };
}

async function getPoseLandmarker(): Promise<PoseLandmarker | null> {
  installTfLiteInfoFilter();
  if (!poseLandmarkerPromise) {
    poseLandmarkerPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
        );
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numPoses: 1,
          outputSegmentationMasks: true,
        });
      } catch (err) {
        console.warn('MediaPipe PoseLandmarker load fallback:', err);
        return null;
      }
    })();
  }
  return poseLandmarkerPromise;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for try-on preview.'));
    img.src = src;
  });
}

interface MediaPipeDetectionResult {
  anchor: PlacementAnchor;
  maskData?: Float32Array;
  maskWidth?: number;
  maskHeight?: number;
}

function computeBodyContourAnchor(
  lm: NormalizedLandmark[],
  imgW: number,
  imgH: number,
  category: 'tops' | 'bottoms' | 'one-pieces'
): PlacementAnchor | null {
  const ls = lm[11];
  const rs = lm[12];
  const lh = lm[23];
  const rh = lm[24];
  const la = lm[27];
  const ra = lm[28];
  const nose = lm[0];
  const mouthL = lm[9];
  const mouthR = lm[10];

  const shoulderVisible = (ls.visibility ?? 1) > 0.35 && (rs.visibility ?? 1) > 0.35;
  const hipVisible = (lh.visibility ?? 1) > 0.25 && (rh.visibility ?? 1) > 0.25;
  if (!shoulderVisible && !hipVisible) return null;

  const shoulderMidX = ((ls.x + rs.x) / 2) * 1000;
  const shoulderMidY = ((ls.y + rs.y) / 2) * 1000;
  const shoulderSpan = Math.max(120, Math.abs(ls.x - rs.x) * 1000);

  const hipMidX = hipVisible ? ((lh.x + rh.x) / 2) * 1000 : shoulderMidX;
  const hipMidY = hipVisible ? ((lh.y + rh.y) / 2) * 1000 : Math.min(920, shoulderMidY + shoulderSpan * 1.48);
  const hipSpan = hipVisible ? Math.max(100, Math.abs(lh.x - rh.x) * 1000) : shoulderSpan * 0.86;

  // Estimate chin/neck cutoff so the face & neck are never overlapped
  const mouthY = mouthL && mouthR ? ((mouthL.y + mouthR.y) / 2) * 1000 : nose ? nose.y * 1000 + 35 : shoulderMidY - 85;
  const chinY = Math.min(shoulderMidY - 12, mouthY + (shoulderMidY - mouthY) * 0.42);

  const tiltRad = Math.atan2((ls.y - rs.y) * imgH, (ls.x - rs.x) * imgW);
  let tiltDeg = (tiltRad * 180) / Math.PI;
  if (tiltDeg > 90) tiltDeg -= 180;
  if (tiltDeg < -90) tiltDeg += 180;
  tiltDeg = Math.max(-20, Math.min(20, tiltDeg));

  if (category === 'bottoms') {
    const ankleVisible = la && ra && (la.visibility ?? 0) > 0.25 && (ra.visibility ?? 0) > 0.25;
    const topY = Math.max(60, hipMidY - shoulderSpan * 0.22);
    const bottomY = ankleVisible
      ? Math.min(980, ((la.y + ra.y) / 2) * 1000)
      : Math.min(965, topY + hipSpan * 2.45);
    const topW = Math.max(hipSpan * 1.48, shoulderSpan * 0.96);
    return {
      personDetected: true,
      centerX: hipMidX,
      waistCenterX: hipMidX,
      bottomCenterX: ankleVisible ? ((la.x + ra.x) / 2) * 1000 : hipMidX,
      topY,
      bottomY,
      width: topW,
      waistWidth: topW * 1.06,
      bottomWidth: topW * 0.96,
      chinY,
      tiltDeg: tiltDeg * 0.35,
    };
  }

  if (category === 'one-pieces') {
    const ankleVisible = la && ra && (la.visibility ?? 0) > 0.25 && (ra.visibility ?? 0) > 0.25;
    const topY = Math.max(chinY + 4, shoulderMidY - shoulderSpan * 0.14);
    const bottomY = ankleVisible
      ? Math.min(965, ((la.y + ra.y) / 2) * 1000 * 0.9)
      : Math.min(950, hipMidY + shoulderSpan * 1.15);
    const topW = shoulderSpan * 1.46;
    const waistW = Math.max(hipSpan * 1.28, topW * 0.84);
    const bottomW = Math.max(hipSpan * 1.68, topW * 1.08);
    return {
      personDetected: true,
      centerX: shoulderMidX,
      waistCenterX: (shoulderMidX + hipMidX) / 2,
      bottomCenterX: hipMidX,
      topY,
      bottomY,
      width: topW,
      waistWidth: waistW,
      bottomWidth: bottomW,
      chinY,
      tiltDeg,
    };
  }

  // Tops / Blazers / Shirts / Kurtas: shoulder width -> slight waist taper -> hip hem
  const topY = Math.max(chinY + 4, shoulderMidY - shoulderSpan * 0.14);
  const bottomY = Math.min(920, hipMidY + shoulderSpan * 0.26);
  const topW = shoulderSpan * 1.52;
  const waistW = Math.max(hipSpan * 1.24, topW * 0.86);
  const bottomW = Math.max(hipSpan * 1.38, topW * 0.94);

  return {
    personDetected: true,
    centerX: shoulderMidX,
    waistCenterX: (shoulderMidX * 0.55 + hipMidX * 0.45),
    bottomCenterX: hipMidX,
    topY,
    bottomY,
    width: topW,
    waistWidth: waistW,
    bottomWidth: bottomW,
    chinY,
    tiltDeg,
  };
}

async function detectMediaPipePose(
  personImg: HTMLImageElement,
  category: 'tops' | 'bottoms' | 'one-pieces'
): Promise<MediaPipeDetectionResult | null> {
  try {
    const landmarker = await getPoseLandmarker();
    if (!landmarker) return null;

    const result = landmarker.detect(personImg);
    const lm = result.landmarks?.[0];
    if (!lm || lm.length < 25) return null;

    const anchor = computeBodyContourAnchor(
      lm,
      personImg.naturalWidth || personImg.width,
      personImg.naturalHeight || personImg.height,
      category
    );
    if (!anchor) return null;

    let maskData: Float32Array | undefined;
    let maskWidth: number | undefined;
    let maskHeight: number | undefined;
    const segMask = result.segmentationMasks?.[0];
    if (segMask) {
      try {
        maskWidth = segMask.width;
        maskHeight = segMask.height;
        maskData = new Float32Array(segMask.getAsFloat32Array());
      } catch {
        // Segmentation mask optional
      } finally {
        segMask.close?.();
      }
    }

    return { anchor, maskData, maskWidth, maskHeight };
  } catch {
    return null;
  }
}

function defaultProportionalAnchor(category: 'tops' | 'bottoms' | 'one-pieces'): PlacementAnchor {
  if (category === 'bottoms') {
    return {
      centerX: 500,
      waistCenterX: 500,
      bottomCenterX: 500,
      topY: 470,
      bottomY: 910,
      width: 350,
      waistWidth: 370,
      bottomWidth: 340,
      tiltDeg: 0,
    };
  }
  if (category === 'one-pieces') {
    return {
      centerX: 500,
      waistCenterX: 500,
      bottomCenterX: 500,
      topY: 205,
      bottomY: 840,
      width: 410,
      waistWidth: 355,
      bottomWidth: 440,
      chinY: 165,
      tiltDeg: 0,
    };
  }
  return {
    centerX: 500,
    waistCenterX: 500,
    bottomCenterX: 500,
    topY: 210,
    bottomY: 575,
    width: 420,
    waistWidth: 365,
    bottomWidth: 395,
    chinY: 165,
    tiltDeg: 0,
  };
}

function extractIsolatedGarmentCanvas(
  garmentImg: HTMLImageElement,
  garmentBox?: { top: number; left: number; bottom: number; right: number }
): HTMLCanvasElement {
  const natW = garmentImg.naturalWidth || garmentImg.width || 400;
  const natH = garmentImg.naturalHeight || garmentImg.height || 500;

  const sx = garmentBox ? Math.max(0, Math.floor((garmentBox.left / 1000) * natW)) : 0;
  const sy = garmentBox ? Math.max(0, Math.floor((garmentBox.top / 1000) * natH)) : 0;
  const sw = garmentBox
    ? Math.max(40, Math.min(natW - sx, Math.ceil(((garmentBox.right - garmentBox.left) / 1000) * natW)))
    : natW;
  const sh = garmentBox
    ? Math.max(40, Math.min(natH - sy, Math.ceil(((garmentBox.bottom - garmentBox.top) / 1000) * natH)))
    : natH;

  const maxDim = 540;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(40, Math.round(sw * scale));
  const h = Math.max(40, Math.round(sh * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return workCanvas;

  ctx.drawImage(garmentImg, sx, sy, sw, sh, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const sampleCoords = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
    [Math.floor(w / 2), 1],
    [1, Math.floor(h / 2)],
    [w - 2, Math.floor(h / 2)],
  ];
  let avgR = 0;
  let avgG = 0;
  let avgB = 0;
  let validSamples = 0;
  let transparentCorners = 0;
  for (const [cx, cy] of sampleCoords) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] < 40) {
      transparentCorners++;
    } else {
      avgR += data[idx];
      avgG += data[idx + 1];
      avgB += data[idx + 2];
      validSamples++;
    }
  }

  if (transparentCorners >= 4 || validSamples === 0) {
    return cropTightAlpha(workCanvas, data, w, h);
  }

  avgR /= validSamples;
  avgG /= validSamples;
  avgB /= validSamples;

  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const colorTolSq = 50 * 50;
  const matchesBg = (pixelIndex: number): boolean => {
    const i = pixelIndex * 4;
    if (data[i + 3] < 30) return true;
    const dr = data[i] - avgR;
    const dg = data[i + 1] - avgG;
    const db = data[i + 2] - avgB;
    return dr * dr + dg * dg + db * db <= colorTolSq;
  };

  const enqueue = (px: number, py: number) => {
    if (px < 0 || px >= w || py < 0 || py >= h) return;
    const pIdx = py * w + px;
    if (visited[pIdx]) return;
    visited[pIdx] = 1;
    if (matchesBg(pIdx)) {
      isBg[pIdx] = 1;
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = Math.floor(curr / w);
    enqueue(cx + 1, cy);
    enqueue(cx - 1, cy);
    enqueue(cx, cy + 1);
    enqueue(cx, cy - 1);
  }

  const fgCount = w * h - tail;
  const fgRatio = fgCount / (w * h);

  if (fgRatio >= 0.1 && fgRatio <= 0.94) {
    for (let p = 0; p < w * h; p++) {
      if (isBg[p]) {
        data[p * 4 + 3] = 0;
      }
    }
    // 2-ring smooth alpha feathering along garment border
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (!isBg[p]) {
          const touchesBg = isBg[p - 1] || isBg[p + 1] || isBg[p - w] || isBg[p + w];
          if (touchesBg) {
            data[p * 4 + 3] = Math.round(data[p * 4 + 3] * 0.52);
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return cropTightAlpha(workCanvas, data, w, h);
}

function cropTightAlpha(
  srcCanvas: HTMLCanvasElement,
  data: Uint8ClampedArray,
  w: number,
  h: number
): HTMLCanvasElement {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return srcCanvas;

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cctx = cropped.getContext('2d');
  cctx?.drawImage(srcCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return cropped;
}

function sampleDirectionalLighting(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): { avgLum: number; leftLum: number; rightLum: number } {
  try {
    const sx = Math.max(0, Math.floor(x));
    const sy = Math.max(0, Math.floor(y));
    const sw = Math.max(8, Math.min(ctx.canvas.width - sx, Math.floor(w)));
    const sh = Math.max(8, Math.min(ctx.canvas.height - sy, Math.floor(h)));
    const sample = ctx.getImageData(sx, sy, sw, sh).data;
    let leftSum = 0;
    let leftCount = 0;
    let rightSum = 0;
    let rightCount = 0;
    for (let row = 0; row < sh; row += 2) {
      for (let col = 0; col < sw; col += 2) {
        const i = (row * sw + col) * 4;
        const lum = 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
        if (col < sw / 2) {
          leftSum += lum;
          leftCount++;
        } else {
          rightSum += lum;
          rightCount++;
        }
      }
    }
    const leftLum = leftCount > 0 ? leftSum / leftCount : 128;
    const rightLum = rightCount > 0 ? rightSum / rightCount : 128;
    return {
      avgLum: (leftLum + rightLum) / 2,
      leftLum,
      rightLum,
    };
  } catch {
    return { avgLum: 128, leftLum: 128, rightLum: 128 };
  }
}

function buildPersonMaskCanvas(
  maskData: Float32Array,
  maskW: number,
  maskH: number,
  outW: number,
  outH: number,
  chinLimitYNorm?: number
): HTMLCanvasElement {
  // Expand mask slightly (dilate) so structured outerwear / garments drape smoothly over body contour
  const temp = document.createElement('canvas');
  temp.width = maskW;
  temp.height = maskH;
  const tctx = temp.getContext('2d');
  if (tctx) {
    const imgData = tctx.createImageData(maskW, maskH);
    const chinRow = typeof chinLimitYNorm === 'number' ? Math.floor((chinLimitYNorm / 1000) * maskH) : 0;
    for (let y = 0; y < maskH; y++) {
      const aboveChin = y < chinRow;
      for (let x = 0; x < maskW; x++) {
        const idx = y * maskW + x;
        let val = aboveChin ? 0 : maskData[idx] ?? 0;
        // Soft 1-pixel dilation for structured garment seam allowance
        if (!aboveChin && val < 0.5) {
          const n = Math.max(
            x > 0 ? maskData[idx - 1] ?? 0 : 0,
            x < maskW - 1 ? maskData[idx + 1] ?? 0 : 0,
            y > 0 ? maskData[idx - maskW] ?? 0 : 0,
            y < maskH - 1 ? maskData[idx + maskW] ?? 0 : 0
          );
          val = Math.max(val, n * 0.72);
        }
        const alpha = Math.max(0, Math.min(255, Math.round(val * 255)));
        const p = idx * 4;
        imgData.data[p] = 255;
        imgData.data[p + 1] = 255;
        imgData.data[p + 2] = 255;
        imgData.data[p + 3] = alpha;
      }
    }
    tctx.putImageData(imgData, 0, 0);
  }

  const outMask = document.createElement('canvas');
  outMask.width = outW;
  outMask.height = outH;
  const octx = outMask.getContext('2d');
  if (octx) {
    octx.filter = `blur(${Math.max(2, Math.round(outW * 0.008))}px)`;
    octx.drawImage(temp, 0, 0, outW, outH);
  }
  return outMask;
}

function interpolateTriple(a: number, b: number, c: number, t: number): number {
  if (t <= 0.5) {
    const u = t * 2;
    return a + (b - a) * u;
  }
  const u = (t - 0.5) * 2;
  return b + (c - b) * u;
}

export interface CompositeTryOnOutput {
  resultImageUrl: string;
  anchor: PlacementAnchor;
  maskCache?: { data: Float32Array; width: number; height: number };
  detectionSource:
    | 'MediaPipe Pose + Segmentation + Gemini Vision'
    | 'MediaPipe Pose + Segmentation'
    | 'Gemini Vision Alignment'
    | 'Proportional Torso Anchor';
}

export async function composeVirtualTryOn(params: {
  personDataUrl: string;
  garmentDataUrl: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  geminiPlacement?: PlacementAnchor | null;
  adjustments?: TryOnAdjustments;
  cachedAnchor?: PlacementAnchor;
  cachedMask?: { data: Float32Array; width: number; height: number };
}): Promise<CompositeTryOnOutput> {
  const [personImg, garmentImg] = await Promise.all([
    loadImageElement(params.personDataUrl),
    loadImageElement(params.garmentDataUrl),
  ]);

  let anchor = params.cachedAnchor;
  let maskCache = params.cachedMask;
  let detectionSource: CompositeTryOnOutput['detectionSource'] = 'Proportional Torso Anchor';

  if (!anchor) {
    const mp = await detectMediaPipePose(personImg, params.garmentCategory);
    if (mp && params.geminiPlacement?.personDetected) {
      anchor = {
        ...mp.anchor,
        centerX: mp.anchor.centerX * 0.75 + params.geminiPlacement.centerX * 0.25,
        topY: mp.anchor.topY * 0.75 + params.geminiPlacement.topY * 0.25,
        bottomY: mp.anchor.bottomY * 0.7 + params.geminiPlacement.bottomY * 0.3,
        width: mp.anchor.width * 0.75 + params.geminiPlacement.width * 0.25,
        garmentBox: params.geminiPlacement.garmentBox,
      };
      if (mp.maskData && mp.maskWidth && mp.maskHeight) {
        maskCache = { data: mp.maskData, width: mp.maskWidth, height: mp.maskHeight };
      }
      detectionSource = 'MediaPipe Pose + Segmentation + Gemini Vision';
    } else if (mp) {
      anchor = {
        ...mp.anchor,
        garmentBox: params.geminiPlacement?.garmentBox,
      };
      if (mp.maskData && mp.maskWidth && mp.maskHeight) {
        maskCache = { data: mp.maskData, width: mp.maskWidth, height: mp.maskHeight };
      }
      detectionSource = 'MediaPipe Pose + Segmentation';
    } else if (params.geminiPlacement?.personDetected) {
      anchor = params.geminiPlacement;
      detectionSource = 'Gemini Vision Alignment';
    } else {
      anchor = {
        ...defaultProportionalAnchor(params.garmentCategory),
        garmentBox: params.geminiPlacement?.garmentBox,
      };
      detectionSource = 'Proportional Torso Anchor';
    }
  }

  const adj = params.adjustments || DEFAULT_TRYON_ADJUSTMENTS;
  const outW = Math.min(900, personImg.naturalWidth || 720);
  const outH = Math.round(outW * ((personImg.naturalHeight || 960) / (personImg.naturalWidth || 720)));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas rendering is unavailable.');
  }

  // 1. Draw base user photograph cleanly
  ctx.drawImage(personImg, 0, 0, outW, outH);

  // 2. Isolate garment cutout without backdrop
  const garmentCanvas = extractIsolatedGarmentCanvas(garmentImg, anchor.garmentBox);

  // 3. Build an offscreen garment layer warped to user's shoulder -> waist -> hip silhouette
  const garmentLayer = document.createElement('canvas');
  garmentLayer.width = outW;
  garmentLayer.height = outH;
  const gctx = garmentLayer.getContext('2d');
  if (!gctx) {
    return {
      resultImageUrl: canvas.toDataURL('image/jpeg', 0.9),
      anchor,
      maskCache,
      detectionSource,
    };
  }

  const topY = ((anchor.topY + adj.offsetY) / 1000) * outH;
  const bottomY = ((anchor.bottomY + adj.offsetY) / 1000) * outH;
  const totalH = Math.max(40, (bottomY - topY) * adj.scaleH);

  const topCx = ((anchor.centerX + adj.offsetX) / 1000) * outW;
  const waistCx = (((anchor.waistCenterX ?? anchor.centerX) + adj.offsetX) / 1000) * outW;
  const bottomCx = (((anchor.bottomCenterX ?? anchor.centerX) + adj.offsetX) / 1000) * outW;

  const topW = Math.max(36, (anchor.width / 1000) * outW * adj.scaleW);
  const waistW = Math.max(32, ((anchor.waistWidth ?? anchor.width * 0.88) / 1000) * outW * adj.scaleW);
  const bottomW = Math.max(36, ((anchor.bottomWidth ?? anchor.width * 0.96) / 1000) * outW * adj.scaleW);

  const torsoLighting = sampleDirectionalLighting(
    ctx,
    topCx - topW * 0.35,
    topY + totalH * 0.15,
    topW * 0.7,
    totalH * 0.7
  );
  const brightnessFactor = Math.max(0.84, Math.min(1.12, 0.88 + (torsoLighting.avgLum / 255) * 0.24));

  gctx.save();
  const pivotX = waistCx;
  const pivotY = topY + totalH * 0.35;
  gctx.translate(pivotX, pivotY);
  gctx.rotate(((anchor.tiltDeg + adj.rotationDeg) * Math.PI) / 180);
  gctx.translate(-pivotX, -pivotY);
  gctx.filter = `brightness(${brightnessFactor.toFixed(2)}) contrast(1.04)`;

  // Contour-warped 36-strip body mesh drawing
  const strips = 36;
  const srcW = garmentCanvas.width;
  const srcH = garmentCanvas.height;
  for (let i = 0; i < strips; i++) {
    const t0 = i / strips;
    const t1 = (i + 1) / strips;
    const tMid = (t0 + t1) / 2;

    const sy = Math.floor(t0 * srcH);
    const sh = Math.max(1, Math.ceil((t1 - t0) * srcH) + 1);
    const dy = topY + t0 * totalH;
    const dh = (t1 - t0) * totalH + 1;

    const stripW = interpolateTriple(topW, waistW, bottomW, tMid);
    const stripCx = interpolateTriple(topCx, waistCx, bottomCx, tMid);
    gctx.drawImage(garmentCanvas, 0, sy, srcW, sh, stripCx - stripW / 2, dy, stripW, dh);
  }
  gctx.restore();

  // Apply directional room-lighting shade gradient across garment (source-atop preserves garment alpha!)
  const lightDiff = (torsoLighting.rightLum - torsoLighting.leftLum) / 255;
  gctx.save();
  gctx.globalCompositeOperation = 'source-atop';
  const shadeGrad = gctx.createLinearGradient(topCx - topW * 0.5, topY, topCx + topW * 0.5, topY);
  const leftAlpha = lightDiff > 0.04 ? Math.min(0.16, lightDiff * 0.45) : 0.05;
  const rightAlpha = lightDiff < -0.04 ? Math.min(0.16, -lightDiff * 0.45) : 0.05;
  shadeGrad.addColorStop(0, `rgba(15, 14, 13, ${leftAlpha.toFixed(3)})`);
  shadeGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
  shadeGrad.addColorStop(1, `rgba(15, 14, 13, ${rightAlpha.toFixed(3)})`);
  gctx.fillStyle = shadeGrad;
  gctx.fillRect(0, 0, outW, outH);
  gctx.restore();

  // Clip garment cleanly to person silhouette mask + keep head/chin safe when MediaPipe mask is available
  if (maskCache) {
    const personMask = buildPersonMaskCanvas(
      maskCache.data,
      maskCache.width,
      maskCache.height,
      outW,
      outH,
      anchor.chinY
    );
    gctx.save();
    gctx.globalCompositeOperation = 'destination-in';
    gctx.drawImage(personMask, 0, 0, outW, outH);
    gctx.restore();
  } else if (typeof anchor.chinY === 'number') {
    // Even without mask, protect user's face/head above chin line
    const chinPx = Math.max(0, (anchor.chinY / 1000) * outH);
    gctx.clearRect(0, 0, outW, chinPx);
  }

  // 4. Composite soft contact shadow + body-fitted garment onto base photo
  ctx.save();
  ctx.globalAlpha = adj.opacity;
  ctx.shadowColor = 'rgba(18, 17, 15, 0.24)';
  ctx.shadowBlur = Math.max(8, outW * 0.018);
  ctx.shadowOffsetY = Math.max(4, outH * 0.008);
  ctx.drawImage(garmentLayer, 0, 0, outW, outH);
  ctx.restore();

  return {
    resultImageUrl: canvas.toDataURL('image/jpeg', 0.91),
    anchor,
    maskCache,
    detectionSource,
  };
}
