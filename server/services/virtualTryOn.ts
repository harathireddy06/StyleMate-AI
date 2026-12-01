import fs from 'fs';
import path from 'path';
import {
  analyzeTryOnSuitability,
  type TryOnPostureColorInput,
  type TryOnSuitabilityReport,
} from './geminiService.ts';

export interface VirtualTryOnInput {
  personImageDataUrl: string;
  garmentImageDataUrl: string;
  garmentName: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  consentConfirmed: boolean;
  metrics?: TryOnPostureColorInput;
}

export interface VirtualTryOnResponse {
  status: 'ready' | 'error';
  provider: string;
  suitabilityReport?: TryOnSuitabilityReport;
  metrics?: TryOnPostureColorInput;
  message: string;
}

const VALID_DATA_URL = /^data:image\/(jpeg|jpg|png|webp|gif|bmp|avif);base64,[A-Za-z0-9+/=\s]+$/i;
const VALID_LOCAL_ASSET = /^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/i;

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([\s\S]+)$/i);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { mimeType, data };
}

function resolveLocalAssetAsDataUrl(assetUrl: string): string | null {
  if (!VALID_LOCAL_ASSET.test(assetUrl)) return null;
  const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  const filename = path.basename(assetUrl);
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const buf = fs.readFileSync(resolved);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function sanitizeMetrics(raw?: TryOnPostureColorInput): TryOnPostureColorInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const clamp = (n: unknown, def: number, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
  const temp = (v: unknown): 'Warm' | 'Cool' | 'Neutral' =>
    v === 'Warm' || v === 'Cool' || v === 'Neutral' ? v : 'Neutral';
  const bright = (v: unknown): 'Light' | 'Medium' | 'Deep' =>
    v === 'Light' || v === 'Medium' || v === 'Deep' ? v : 'Medium';

  return {
    personDetected: Boolean(raw.personDetected),
    framing:
      raw.framing === 'Full Body' || raw.framing === 'Upper Body / Torso' || raw.framing === 'Close Crop'
        ? raw.framing
        : 'Upper Body / Torso',
    stance: raw.stance === 'Three-Quarter Angle' ? 'Three-Quarter Angle' : 'Front-Facing',
    shoulderTiltDeg: clamp(raw.shoulderTiltDeg, 0, -25, 25),
    torsoLeanDeg: clamp(raw.torsoLeanDeg, 0, -25, 25),
    shoulderToHipRatio: clamp(raw.shoulderToHipRatio, 1.1, 0.75, 1.6),
    garmentDominantHex:
      typeof raw.garmentDominantHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.garmentDominantHex)
        ? raw.garmentDominantHex
        : '#7A7267',
    garmentColorName:
      typeof raw.garmentColorName === 'string' && raw.garmentColorName.trim()
        ? raw.garmentColorName.trim().slice(0, 60)
        : 'Balanced Tone',
    garmentTemperature: temp(raw.garmentTemperature),
    garmentBrightness: bright(raw.garmentBrightness),
    personLightingBrightness:
      raw.personLightingBrightness === 'Bright' ||
      raw.personLightingBrightness === 'Dim' ||
      raw.personLightingBrightness === 'Balanced'
        ? raw.personLightingBrightness
        : 'Balanced',
    personToneTemperature: temp(raw.personToneTemperature),
  };
}

function buildSignalBasedSuitabilityReport(
  input: VirtualTryOnInput,
  m?: TryOnPostureColorInput
): TryOnSuitabilityReport {
  const gTemp = m?.garmentTemperature || 'Neutral';
  const pTemp = m?.personToneTemperature || 'Neutral';
  const gColor = m?.garmentColorName || 'selected shade';
  const gBright = m?.garmentBrightness || 'Medium';

  // Color harmony score from temperature alignment & neutral versatility
  let colorScore = 76;
  let colorRelationNote = `The garment's ${gColor.toLowerCase()} tone pairs reliably across everyday skin undertones.`;
  if (gTemp === 'Neutral' || pTemp === 'Neutral') {
    colorScore = 86;
    colorRelationNote = `${gColor} acts as a versatile ${gTemp.toLowerCase()} anchor that harmonizes smoothly with your ${pTemp.toLowerCase()} photo tone without washing you out.`;
  } else if (gTemp === pTemp) {
    colorScore = 91;
    colorRelationNote = `Both your photo's ${pTemp.toLowerCase()} tone and this garment's ${gTemp.toLowerCase()} ${gColor.toLowerCase()} shade share the same temperature family, creating effortless natural harmony.`;
  } else {
    colorScore = 71;
    colorRelationNote = `This ${gTemp.toLowerCase()} ${gColor.toLowerCase()} garment introduces contrast against your ${pTemp.toLowerCase()} tone—adding a bridge layer or accessories in neutral cream/charcoal keeps the look balanced.`;
  }

  if (m?.personLightingBrightness === 'Dim' && gBright === 'Deep') {
    colorScore = Math.max(62, colorScore - 5);
  } else if (m?.personLightingBrightness === 'Bright' && gBright === 'Deep') {
    colorScore = Math.min(95, colorScore + 3);
  }

  // Posture & silhouette score from MediaPipe Pose alignment & framing
  const detected = Boolean(m?.personDetected);
  const absTilt = Math.abs(m?.shoulderTiltDeg ?? 0);
  const absLean = Math.abs(m?.torsoLeanDeg ?? 0);
  const ratio = m?.shoulderToHipRatio ?? 1.12;

  let postureFitScore = detected ? 84 : 74;
  if (detected && absTilt <= 4.5 && absLean <= 5) {
    postureFitScore += 6;
  } else if (absTilt > 10 || absLean > 10) {
    postureFitScore -= 5;
  }
  if (input.garmentCategory === 'bottoms' && m?.framing === 'Close Crop') {
    postureFitScore -= 8;
  }
  postureFitScore = Math.max(60, Math.min(96, postureFitScore));

  const overallScore = Math.round(colorScore * 0.5 + postureFitScore * 0.5);
  const verdict =
    overallScore >= 86
      ? 'Excellent Match'
      : overallScore >= 76
        ? 'Strong Match'
        : 'Good Match · Style With Contrast';

  const stanceText = m
    ? `${m.stance.toLowerCase()} ${m.framing.toLowerCase()} stance (${absTilt}° shoulder slope, ${absLean}° torso alignment)`
    : 'natural upright stance';

  let silhouetteNote = '';
  if (input.garmentCategory === 'tops') {
    silhouetteNote =
      ratio >= 1.2
        ? 'With broader shoulder structure relative to the waist, relaxed seams or a clean V/open neckline help maintain balanced upper-body proportion.'
        : 'The shoulder-to-hip alignment supports crisp shoulder seams, clean lapels, or neatly tucked upper-body silhouettes.';
  } else if (input.garmentCategory === 'bottoms') {
    silhouetteNote =
      m?.framing === 'Full Body'
        ? 'Your full-body stance lets tailored rise and leg drape elongate cleanly from waist to ankle.'
        : 'Pair mid-to-high rise cuts with a defined waistline so upper-to-lower proportions remain crisp.';
  } else {
    silhouetteNote =
      'A continuous single-piece line works smoothly with your torso alignment, especially when anchored around the natural waist.';
  }

  const postureSummary = `Detected a ${stanceText}. ${silhouetteNote}`;
  const colorAnalysis = `${colorRelationNote} (${gBright} luminance garment evaluated against ${m?.personLightingBrightness.toLowerCase() || 'balanced'} ambient photo lighting.)`;

  const suitabilityExplanation =
    overallScore >= 85
      ? `"${input.garmentName}" suits you very well (${overallScore}% match): its ${gColor.toLowerCase()} palette complements your photo tone and the ${input.garmentCategory} cut aligns naturally with your posture.`
      : `"${input.garmentName}" is a ${verdict.toLowerCase()} (${overallScore}% match) for your posture and tone, working best when paired with complementary neutral layers or clean waist definition.`;

  const pairingTips = [
    gTemp !== pTemp && gTemp !== 'Neutral' && pTemp !== 'Neutral'
      ? 'Use a neutral scarf, collar, or inner tee near your face to bridge warm and cool contrast smoothly.'
      : `Keep accents minimal in ivory, tan, or charcoal so the ${gColor.toLowerCase()} tone stands out cleanly.`,
    input.garmentCategory === 'tops'
      ? 'Pair with structured straight-leg trousers or dark denim to balance shoulder and hem lines.'
      : input.garmentCategory === 'bottoms'
        ? 'Half-tuck a fitted or breathable shirt at the waist to emphasize vertical posture.'
        : 'Finish with clean-lined footwear to keep the vertical drape uninterrupted.',
  ];

  return {
    overallScore,
    colorScore,
    postureFitScore,
    verdict,
    postureSummary,
    colorAnalysis,
    suitabilityExplanation,
    pairingTips,
    isAiGenerated: false,
  };
}

export async function runVirtualTryOn(input: VirtualTryOnInput): Promise<VirtualTryOnResponse> {
  if (!input.consentConfirmed) {
    return {
      status: 'error',
      provider: 'MediaPipe Pose + Gemini Vision Compatibility',
      message: 'Please confirm photo consent before running posture and colour analysis.',
    };
  }

  if (!VALID_DATA_URL.test(input.personImageDataUrl) || input.personImageDataUrl.length < 256) {
    console.warn('Compatibility analysis rejected invalid person photograph input.');
    return {
      status: 'error',
      provider: 'MediaPipe Pose + Gemini Vision Compatibility',
      message: 'Please upload a clear photograph and try again.',
    };
  }

  if (!VALID_DATA_URL.test(input.garmentImageDataUrl) && !VALID_LOCAL_ASSET.test(input.garmentImageDataUrl)) {
    console.warn('Compatibility analysis rejected invalid garment image input.');
    return {
      status: 'error',
      provider: 'MediaPipe Pose + Gemini Vision Compatibility',
      message: 'Please upload a clear garment image and try again.',
    };
  }

  const resolvedGarmentImage = VALID_LOCAL_ASSET.test(input.garmentImageDataUrl)
    ? resolveLocalAssetAsDataUrl(input.garmentImageDataUrl)
    : input.garmentImageDataUrl;

  if (!resolvedGarmentImage) {
    console.error('Compatibility analysis could not resolve garment asset:', input.garmentImageDataUrl.slice(0, 80));
    return {
      status: 'error',
      provider: 'MediaPipe Pose + Gemini Vision Compatibility',
      message: 'Please select a valid garment or upload a clear garment photo.',
    };
  }

  const cleanMetrics = sanitizeMetrics(input.metrics);
  const personParsed = parseDataUrl(input.personImageDataUrl);
  const garmentParsed = parseDataUrl(resolvedGarmentImage);

  let aiReport: TryOnSuitabilityReport | null = null;
  if (personParsed && garmentParsed) {
    aiReport = await Promise.race([
      analyzeTryOnSuitability({
        personMimeType: personParsed.mimeType,
        personData: personParsed.data,
        garmentMimeType: garmentParsed.mimeType,
        garmentData: garmentParsed.data,
        garmentName: input.garmentName,
        garmentCategory: input.garmentCategory,
        metrics: cleanMetrics,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000)),
    ]);
  }

  const report = aiReport || buildSignalBasedSuitabilityReport(input, cleanMetrics);

  return {
    status: 'ready',
    provider: report.isAiGenerated
      ? 'MediaPipe Pose + Gemini Vision Compatibility'
      : 'MediaPipe Pose + Pixel Colour Compatibility',
    suitabilityReport: report,
    metrics: cleanMetrics,
    message: report.isAiGenerated
      ? 'Posture, silhouette, and colour harmony analysed using your uploaded photo and selected garment (no image generated).'
      : 'Posture and colour compatibility calculated from your pose geometry and sampled palette tones (no image generated).',
  };
}
