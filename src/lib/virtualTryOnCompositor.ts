import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export interface PostureColorMetrics {
  personDetected: boolean;
  framing: 'Full Body' | 'Upper Body / Torso' | 'Close Crop';
  stance: 'Front-Facing' | 'Three-Quarter Angle';
  shoulderTiltDeg: number;
  torsoLeanDeg: number;
  shoulderToHipRatio: number;
  garmentDominantHex: string;
  garmentColorName: string;
  garmentTemperature: 'Warm' | 'Cool' | 'Neutral';
  garmentBrightness: 'Light' | 'Medium' | 'Deep';
  personLightingBrightness: 'Bright' | 'Balanced' | 'Dim';
  personToneTemperature: 'Warm' | 'Cool' | 'Neutral';
}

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
          outputSegmentationMasks: false,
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
    img.onerror = () => reject(new Error('Could not decode image for compatibility analysis.'));
    img.src = src;
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

function classifyColor(r: number, g: number, b: number): {
  name: string;
  temperature: 'Warm' | 'Cool' | 'Neutral';
  brightness: 'Light' | 'Medium' | 'Deep';
} {
  const { h, s, l } = rgbToHsl(r, g, b);
  const brightness: 'Light' | 'Medium' | 'Deep' = l >= 70 ? 'Light' : l <= 32 ? 'Deep' : 'Medium';

  if (s < 14) {
    if (l >= 82) return { name: 'Ivory / White', temperature: 'Neutral', brightness };
    if (l <= 24) return { name: 'Charcoal / Black', temperature: 'Neutral', brightness };
    return { name: r > b + 6 ? 'Warm Stone / Taupe' : 'Slate Grey', temperature: r > b + 8 ? 'Warm' : 'Neutral', brightness };
  }

  const warmHue = h <= 65 || h >= 315;
  const coolHue = h >= 140 && h <= 285;
  const temperature: 'Warm' | 'Cool' | 'Neutral' = warmHue ? 'Warm' : coolHue ? 'Cool' : 'Neutral';

  let name = 'Balanced Tone';
  if (h < 18 || h >= 340) name = l < 35 ? 'Burgundy / Wine' : s > 50 ? 'Crimson / Coral Red' : 'Terracotta / Rose';
  else if (h < 45) name = l > 68 ? 'Beige / Champagne' : s > 48 ? 'Rust / Amber' : 'Camel / Espresso';
  else if (h < 72) name = l > 68 ? 'Buttercream / Sand' : 'Mustard / Olive Gold';
  else if (h < 160) name = l < 35 ? 'Forest / Emerald Green' : 'Sage / Olive Green';
  else if (h < 200) name = 'Teal / Aqua';
  else if (h < 255) name = l < 35 ? 'Navy / Midnight Blue' : 'Cobalt / Sky Blue';
  else if (h < 315) name = l < 38 ? 'Plum / Aubergine' : 'Lavender / Violet';
  else name = 'Blush / Berry';

  return { name, temperature, brightness };
}

function sampleGarmentColor(garmentImg: HTMLImageElement): {
  hex: string;
  name: string;
  temperature: 'Warm' | 'Cool' | 'Neutral';
  brightness: 'Light' | 'Medium' | 'Deep';
} {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { hex: '#8C7D70', name: 'Warm Neutral', temperature: 'Neutral', brightness: 'Medium' };
  }

  ctx.drawImage(garmentImg, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Estimate border background color to exclude flat-lay backdrops
  const corners = [
    [2, 2],
    [size - 3, 2],
    [2, size - 3],
    [size - 3, size - 3],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * size + cx) * 4;
    if (data[idx + 3] > 200) {
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
      bgCount++;
    }
  }
  const hasSolidBg = bgCount >= 3;
  if (hasSolidBg) {
    bgR /= bgCount;
    bgG /= bgCount;
    bgB /= bgCount;
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  // Sample central region (20%..80%) excluding transparent or background-matching pixels
  for (let y = Math.floor(size * 0.2); y < Math.floor(size * 0.8); y += 2) {
    for (let x = Math.floor(size * 0.22); x < Math.floor(size * 0.78); x += 2) {
      const idx = (y * size + x) * 4;
      if (data[idx + 3] < 80) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (hasSolidBg) {
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist < 42) continue;
      }
      sumR += r;
      sumG += g;
      sumB += b;
      count++;
    }
  }

  if (count < 12) {
    // Fallback: sample very center 25% regardless of bg match
    sumR = 0;
    sumG = 0;
    sumB = 0;
    count = 0;
    for (let y = Math.floor(size * 0.35); y < Math.floor(size * 0.65); y += 2) {
      for (let x = Math.floor(size * 0.35); x < Math.floor(size * 0.65); x += 2) {
        const idx = (y * size + x) * 4;
        if (data[idx + 3] < 60) continue;
        sumR += data[idx];
        sumG += data[idx + 1];
        sumB += data[idx + 2];
        count++;
      }
    }
  }

  if (count === 0) {
    return { hex: '#7A7267', name: 'Neutral Stone', temperature: 'Neutral', brightness: 'Medium' };
  }

  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const info = classifyColor(avgR, avgG, avgB);
  return {
    hex: rgbToHex(avgR, avgG, avgB),
    name: info.name,
    temperature: info.temperature,
    brightness: info.brightness,
  };
}

function samplePersonLightingAndTone(
  personImg: HTMLImageElement,
  lm?: NormalizedLandmark[]
): { lighting: 'Bright' | 'Balanced' | 'Dim'; toneTemperature: 'Warm' | 'Cool' | 'Neutral' } {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { lighting: 'Balanced', toneTemperature: 'Neutral' };

  ctx.drawImage(personImg, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Sample region around face/upper chest using landmarks when detected
  let cx = 0.5;
  let cy = 0.25;
  if (lm && lm[0] && (lm[0].visibility ?? 0.8) > 0.35) {
    cx = Math.max(0.2, Math.min(0.8, lm[0].x));
    cy = Math.max(0.12, Math.min(0.7, lm[0].y));
  }

  const x0 = Math.max(0, Math.floor((cx - 0.12) * size));
  const x1 = Math.min(size - 1, Math.ceil((cx + 0.12) * size));
  const y0 = Math.max(0, Math.floor((cy - 0.08) * size));
  const y1 = Math.min(size - 1, Math.ceil((cy + 0.14) * size));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLum = 0;
  let n = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * size + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      sumLum += 0.299 * r + 0.587 * g + 0.114 * b;
      n++;
    }
  }

  if (n === 0) return { lighting: 'Balanced', toneTemperature: 'Neutral' };
  const avgLum = sumLum / n;
  const avgR = sumR / n;
  const avgG = sumG / n;
  const avgB = sumB / n;

  const lighting: 'Bright' | 'Balanced' | 'Dim' = avgLum >= 165 ? 'Bright' : avgLum <= 82 ? 'Dim' : 'Balanced';
  const warmScore = avgR - avgB;
  const toneTemperature: 'Warm' | 'Cool' | 'Neutral' =
    warmScore >= 24 && avgG >= avgB + 6 ? 'Warm' : warmScore <= 10 ? 'Cool' : 'Neutral';

  return { lighting, toneTemperature };
}

export async function analyzePostureAndColor(params: {
  personDataUrl: string;
  garmentDataUrl: string;
}): Promise<PostureColorMetrics> {
  const [personImg, garmentImg] = await Promise.all([
    loadImageElement(params.personDataUrl),
    loadImageElement(params.garmentDataUrl),
  ]);

  const garmentColor = sampleGarmentColor(garmentImg);

  let lm: NormalizedLandmark[] | undefined;
  try {
    const landmarker = await getPoseLandmarker();
    if (landmarker) {
      const detection = landmarker.detect(personImg);
      lm = detection.landmarks?.[0];
    }
  } catch {
    lm = undefined;
  }

  const personSample = samplePersonLightingAndTone(personImg, lm);

  if (!lm || lm.length < 25) {
    return {
      personDetected: false,
      framing: 'Upper Body / Torso',
      stance: 'Front-Facing',
      shoulderTiltDeg: 0,
      torsoLeanDeg: 0,
      shoulderToHipRatio: 1.12,
      garmentDominantHex: garmentColor.hex,
      garmentColorName: garmentColor.name,
      garmentTemperature: garmentColor.temperature,
      garmentBrightness: garmentColor.brightness,
      personLightingBrightness: personSample.lighting,
      personToneTemperature: personSample.toneTemperature,
    };
  }

  const ls = lm[11];
  const rs = lm[12];
  const lh = lm[23];
  const rh = lm[24];
  const lk = lm[25];
  const rk = lm[26];
  const la = lm[27];
  const ra = lm[28];

  const imgW = personImg.naturalWidth || personImg.width || 720;
  const imgH = personImg.naturalHeight || personImg.height || 960;

  const shoulderVisible = (ls.visibility ?? 1) > 0.35 && (rs.visibility ?? 1) > 0.35;
  const hipVisible = (lh.visibility ?? 1) > 0.25 && (rh.visibility ?? 1) > 0.25;
  const ankleVisible = Boolean(la && ra && (la.visibility ?? 0) > 0.25 && (ra.visibility ?? 0) > 0.25);
  const kneeVisible = Boolean(lk && rk && (lk.visibility ?? 0) > 0.25 && (rk.visibility ?? 0) > 0.25);

  const framing: PostureColorMetrics['framing'] =
    ankleVisible || kneeVisible ? 'Full Body' : hipVisible ? 'Upper Body / Torso' : 'Close Crop';

  const shoulderSpan = Math.max(0.05, Math.abs(ls.x - rs.x));
  const hipSpan = hipVisible ? Math.max(0.04, Math.abs(lh.x - rh.x)) : shoulderSpan * 0.88;
  const shoulderToHipRatio = Number(Math.max(0.75, Math.min(1.6, shoulderSpan / hipSpan)).toFixed(2));

  // Shoulder tilt angle relative to horizontal
  const rawTiltRad = Math.atan2((ls.y - rs.y) * imgH, (ls.x - rs.x) * imgW);
  let shoulderTiltDeg = (rawTiltRad * 180) / Math.PI;
  if (shoulderTiltDeg > 90) shoulderTiltDeg -= 180;
  if (shoulderTiltDeg < -90) shoulderTiltDeg += 180;
  shoulderTiltDeg = Number(Math.max(-25, Math.min(25, shoulderTiltDeg)).toFixed(1));

  // Torso vertical lean angle between shoulder midpoint and hip midpoint
  const shoulderMidX = ((ls.x + rs.x) / 2) * imgW;
  const shoulderMidY = ((ls.y + rs.y) / 2) * imgH;
  const hipMidX = hipVisible ? ((lh.x + rh.x) / 2) * imgW : shoulderMidX;
  const hipMidY = hipVisible ? ((lh.y + rh.y) / 2) * imgH : shoulderMidY + shoulderSpan * imgH;
  const torsoLeanDeg = hipVisible
    ? Number(Math.max(-25, Math.min(25, (Math.atan2(shoulderMidX - hipMidX, Math.max(10, hipMidY - shoulderMidY)) * 180) / Math.PI)).toFixed(1))
    : 0;

  // Estimate front-facing vs angled stance from depth difference & normalized shoulder span
  const zDiff = Math.abs((ls.z ?? 0) - (rs.z ?? 0));
  const stance: PostureColorMetrics['stance'] =
    zDiff > 0.14 || shoulderSpan < 0.16 ? 'Three-Quarter Angle' : 'Front-Facing';

  return {
    personDetected: shoulderVisible || hipVisible,
    framing,
    stance,
    shoulderTiltDeg,
    torsoLeanDeg,
    shoulderToHipRatio,
    garmentDominantHex: garmentColor.hex,
    garmentColorName: garmentColor.name,
    garmentTemperature: garmentColor.temperature,
    garmentBrightness: garmentColor.brightness,
    personLightingBrightness: personSample.lighting,
    personToneTemperature: personSample.toneTemperature,
  };
}
