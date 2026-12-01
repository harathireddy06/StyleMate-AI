import type { ColorProfile, PhotoProportionAnalysis } from '../types/stylemate';

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/gif',
]);
const ACCEPTED_EXT = /\.(jpe?g|png|webp|avif|bmp|gif)$/i;

export interface ProcessedImageUpload {
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  format: string;
  sizeKb: number;
}

export function validateImageFile(file: File, maxMb = 12): string | null {
  if (!file || file.size === 0) {
    return 'The selected file is empty. Please choose a valid photograph.';
  }
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    return 'SVG vector files are not supported for try-on. Please upload a JPEG, PNG, or WebP photo.';
  }
  const isImage =
    ACCEPTED_TYPES.has(mime) ||
    (mime.startsWith('image/') && mime !== 'image/svg+xml') ||
    ACCEPTED_EXT.test(file.name);
  if (!isImage) {
    return 'Unsupported file type. Please upload a JPEG, PNG, or WebP photograph.';
  }
  if (file.size < 1024) {
    return 'This image file appears incomplete or too small. Please upload a clear photograph.';
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `Image exceeds the ${maxMb}MB size limit. Please choose a smaller file.`;
  }
  return null;
}

function checkImageHasVisualDetail(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const sampleW = Math.min(32, width);
  const sampleH = Math.min(32, height);
  const temp = document.createElement('canvas');
  temp.width = sampleW;
  temp.height = sampleH;
  const tctx = temp.getContext('2d');
  if (!tctx) return true;
  tctx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);
  const data = tctx.getImageData(0, 0, sampleW, sampleH).data;

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 20) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }
  return maxLum - minLum >= 10;
}

export async function validateAndProcessImageUpload(
  file: File,
  options?: {
    maxDimension?: number;
    quality?: number;
    minDimension?: number;
    preserveAlpha?: boolean;
    roleLabel?: string;
  }
): Promise<ProcessedImageUpload> {
  const maxDimension = options?.maxDimension ?? 896;
  const quality = options?.quality ?? 0.86;
  const minDimension = options?.minDimension ?? 160;
  const preserveAlpha = options?.preserveAlpha ?? false;
  const roleLabel = options?.roleLabel ?? 'photograph';

  const fileError = validateImageFile(file);
  if (fileError) throw new Error(fileError);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Unable to read your ${roleLabel}. Please try another file.`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`Invalid or corrupted ${roleLabel}. Please upload a clear JPEG, PNG, or WebP image.`));
      img.onload = () => {
        if (img.width < minDimension || img.height < minDimension) {
          reject(
            new Error(
              `Image resolution (${img.width}×${img.height}px) is too low for accurate fitting. Please upload a clearer ${roleLabel} at least ${minDimension}×${minDimension}px.`
            )
          );
          return;
        }
        const aspectRatio = img.width / Math.max(1, img.height);
        if (aspectRatio > 4 || aspectRatio < 0.25) {
          reject(
            new Error(
              `Image proportions (${img.width}×${img.height}px) look like a narrow banner or strip. Please upload a standard portrait or square ${roleLabel}.`
            )
          );
          return;
        }

        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser image processing is unavailable.'));
          return;
        }

        const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
        const keepPngAlpha = preserveAlpha && isPng;
        if (!keepPngAlpha) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        if (!checkImageHasVisualDetail(ctx, width, height)) {
          reject(new Error(`This ${roleLabel} looks blank or single-coloured. Please upload a clear photo.`));
          return;
        }

        const dataUrl = keepPngAlpha
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
        const approxKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));

        resolve({
          dataUrl,
          width,
          height,
          originalWidth: img.width,
          originalHeight: img.height,
          format: keepPngAlpha ? 'PNG' : 'JPEG',
          sizeKb: approxKb,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 768,
  quality = 0.8
): Promise<string> {
  const processed = await validateAndProcessImageUpload(file, {
    maxDimension,
    quality,
    minDimension: 80,
    preserveAlpha: false,
    roleLabel: 'photograph',
  });
  return processed.dataUrl;
}

export async function analyzeImageColorProfile(dataUrl: string): Promise<ColorProfile> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Failed to decode image for color sampling.'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 96;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      // Sample center region (skin/upper-garment/face area) to avoid background dominance
      const start = Math.floor(size * 0.2);
      const span = Math.floor(size * 0.6);
      const pixels = ctx.getImageData(start, start, span, span).data;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let lumMin = 255;
      let lumMax = 0;
      let count = 0;

      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        rSum += r;
        gSum += g;
        bSum += b;
        if (lum < lumMin) lumMin = lum;
        if (lum > lumMax) lumMax = lum;
        count += 1;
      }

      const avgR = rSum / count;
      const avgG = gSum / count;
      const avgB = bSum / count;
      const warmthIndex = avgR - avgB;
      const contrastSpread = lumMax - lumMin;

      const undertone: ColorProfile['undertone'] =
        warmthIndex > 18 ? 'Warm' : warmthIndex < 4 ? 'Cool' : 'Neutral';

      const contrast: ColorProfile['contrast'] =
        contrastSpread > 175 ? 'High' : contrastSpread > 115 ? 'Medium' : 'Soft';

      let season = 'Neutral Balanced';
      let bestColors = ['Ivory', 'Charcoal', 'Navy', 'Sage', 'Taupe'];
      let accentColors = ['Emerald', 'Burgundy', 'Sand'];
      let avoidColors = ['Neon Yellow'];

      if (undertone === 'Warm' && contrast !== 'Soft') {
        season = 'Warm Autumn';
        bestColors = ['Cream', 'Oatmeal', 'Espresso', 'Olive', 'Forest Green', 'Tan'];
        accentColors = ['Gold', 'Burgundy', 'Sage'];
        avoidColors = ['Icy Blue', 'Stark Neon'];
      } else if (undertone === 'Warm' && contrast === 'Soft') {
        season = 'Warm Spring';
        bestColors = ['Ivory', 'Camel', 'Sand', 'Sage', 'Warm Navy'];
        accentColors = ['Gold', 'Champagne'];
        avoidColors = ['Harsh Charcoal'];
      } else if (undertone === 'Cool' && contrast === 'High') {
        season = 'Cool Winter';
        bestColors = ['Black', 'White', 'Charcoal', 'Navy', 'Emerald', 'Burgundy'];
        accentColors = ['Silver', 'Indigo'];
        avoidColors = ['Orange-Tan'];
      } else if (undertone === 'Cool') {
        season = 'Soft Summer';
        bestColors = ['Slate', 'Grey', 'Off-White', 'Navy', 'Sage', 'Indigo'];
        accentColors = ['Silver', 'Burgundy'];
        avoidColors = ['Mustard'];
      }

      resolve({
        season,
        undertone,
        contrast,
        bestColors,
        accentColors,
        avoidColors,
        lightingNote:
          'Estimated from pixel luminance and RGB warmth in the uploaded photo. Warm indoor bulbs, shadows, camera white balance, and makeup can shift results — adjust your palette manually anytime.',
        analyzedAt: new Date().toISOString(),
        isManualOverride: false,
      });
    };
    img.src = dataUrl;
  });
}

export async function analyzePhotoProportionsClient(
  dataUrl: string,
  consentGiven: boolean
): Promise<PhotoProportionAnalysis> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Unable to read image dimensions.'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 120;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, 120, 160);
      const data = ctx.getImageData(0, 0, 120, 160).data;

      // Measure silhouette horizontal edge spread at upper-torso (~35%) and lower-torso (~58%) bands
      const measureBandWidth = (yStart: number, yEnd: number) => {
        let activeCols = 0;
        let rows = 0;
        for (let y = yStart; y < yEnd; y++) {
          let leftEdge = 120;
          let rightEdge = 0;
          const bgR = data[y * 120 * 4];
          const bgG = data[y * 120 * 4 + 1];
          const bgB = data[y * 120 * 4 + 2];
          for (let x = 8; x < 112; x++) {
            const idx = (y * 120 + x) * 4;
            const diff =
              Math.abs(data[idx] - bgR) + Math.abs(data[idx + 1] - bgG) + Math.abs(data[idx + 2] - bgB);
            if (diff > 45) {
              if (x < leftEdge) leftEdge = x;
              if (x > rightEdge) rightEdge = x;
            }
          }
          if (rightEdge > leftEdge) {
            activeCols += rightEdge - leftEdge;
            rows += 1;
          }
        }
        return rows > 0 ? activeCols / rows : 50;
      };

      const upperWidth = measureBandWidth(45, 65);
      const lowerWidth = measureBandWidth(82, 104);
      const ratio = Number((upperWidth / Math.max(1, lowerWidth)).toFixed(2));

      let balance = 'Balanced Proportions';
      if (ratio > 1.12) balance = 'Broad-Shoulder / Tapered Silhouette';
      else if (ratio < 0.88) balance = 'Defined-Waist / Lower-Volume Silhouette';

      resolve({
        estimatedFrame: `Aspect ratio ${img.width}x${img.height} visual framing`,
        shoulderToHipBalance: balance,
        silhouetteNotes: [
          'Visual contrast framing suggests structured layers or balanced mid-rise silhouettes work harmoniously.',
          'Exact body measurements cannot be derived from ordinary photographs — enter optional manual measurements in your profile for size-chart comparison.',
        ],
        disclaimer:
          'Photo proportion observations are visual estimates affected by pose, clothing drape, lighting, and camera lens perspective.',
        consentGiven,
        analyzedAt: new Date().toISOString(),
      });
    };
    img.src = dataUrl;
  });
}
