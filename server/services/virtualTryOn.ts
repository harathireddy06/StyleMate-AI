import fs from 'fs';
import path from 'path';
import {
  analyzeVirtualTryOnPlacement,
  type TryOnPlacementGuidance,
  type TryOnStyleAssessment,
} from './geminiService.ts';

export interface VirtualTryOnInput {
  personImageDataUrl: string;
  garmentImageDataUrl: string;
  garmentName: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  tryOnMode?: 'performance' | 'balanced' | 'quality';
  garmentPhotoType?: 'auto' | 'flat-lay' | 'model';
  consentConfirmed: boolean;
}

export type FalTryOnErrorCode =
  | 'MISSING_KEY'
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_IMAGE'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR';

export interface VirtualTryOnResponse {
  status: 'ready' | 'fallback' | 'error';
  provider: string;
  aiImageUrl?: string;
  isAiGeneratedImage: boolean;
  falErrorCode?: FalTryOnErrorCode;
  resolvedGarmentDataUrl?: string;
  placement?: TryOnPlacementGuidance | null;
  stylingNote?: string;
  styleAssessment?: TryOnStyleAssessment;
  message: string;
  isVisualApproximation: true;
}

const FAL_QUEUE_BASE = 'https://queue.fal.run/fal-ai/fashn/tryon/v1.6';
const VALID_DATA_URL = /^data:image\/(jpeg|jpg|png|webp|gif|bmp|avif);base64,[A-Za-z0-9+/=\s]+$/i;
const VALID_LOCAL_ASSET = /^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/i;
const SAFE_REQUEST_ID = /^[a-zA-Z0-9_-]{8,128}$/;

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

function isAllowedFalOutputUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'fal.media' ||
      host.endsWith('.fal.media') ||
      host === 'fal.run' ||
      host.endsWith('.fal.run') ||
      host === 'storage.googleapis.com'
    );
  } catch {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface FalExecutionResult {
  ok: boolean;
  imageUrl?: string;
  errorCode?: FalTryOnErrorCode;
  userMessage?: string;
}

function classifyFalHttpFailure(status: number, detailText: string): { code: FalTryOnErrorCode; message: string } {
  const lower = detailText.toLowerCase();
  if (
    status === 402 ||
    (status === 403 && /exhausted|balance|credit|locked|billing|top up/i.test(lower)) ||
    /insufficient|balance|exhausted|credit|billing|user is locked/i.test(lower)
  ) {
    return {
      code: 'INSUFFICIENT_BALANCE',
      message: 'Virtual try-on is temporarily unavailable due to a service issue.',
    };
  }
  if (status === 401 || /invalid key|unauthorized|api key/i.test(lower)) {
    return {
      code: 'MISSING_KEY',
      message: 'Virtual try-on is not configured yet.',
    };
  }
  if (
    status === 400 ||
    status === 422 ||
    /invalid image|decode|corrupt|dimension|resolution|pose|no person|aspect ratio/i.test(lower)
  ) {
    return {
      code: 'INVALID_IMAGE',
      message: 'Please upload a clear photograph and try again.',
    };
  }
  return {
    code: 'UPSTREAM_ERROR',
    message: 'Virtual try-on is temporarily unavailable. Please try again later.',
  };
}

async function callFalFashnTryOn(params: {
  personImageDataUrl: string;
  garmentImageDataUrl: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  tryOnMode: 'performance' | 'balanced' | 'quality';
  garmentPhotoType: 'auto' | 'flat-lay' | 'model';
}): Promise<FalExecutionResult> {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey) {
    return {
      ok: false,
      errorCode: 'MISSING_KEY',
      userMessage: 'Virtual try-on is not configured yet.',
    };
  }

  const headers = {
    Authorization: `Key ${falKey}`,
    'Content-Type': 'application/json',
  };

  try {
    const submitRes = await fetch(FAL_QUEUE_BASE, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        model_image: params.personImageDataUrl,
        garment_image: params.garmentImageDataUrl,
        category: params.garmentCategory,
        mode: params.tryOnMode,
        garment_photo_type: params.garmentPhotoType,
      }),
    });

    const submitText = await submitRes.text();
    if (!submitRes.ok) {
      console.error(`fal.ai queue submit failed (HTTP ${submitRes.status}):`, submitText.slice(0, 300));
      const classified = classifyFalHttpFailure(submitRes.status, submitText);
      return {
        ok: false,
        errorCode: classified.code,
        userMessage: classified.message,
      };
    }

    const submitJson = JSON.parse(submitText) as { request_id?: string };
    const requestId = typeof submitJson.request_id === 'string' ? submitJson.request_id.trim() : '';
    if (!SAFE_REQUEST_ID.test(requestId)) {
      console.error('fal.ai returned invalid request_id format.');
      return {
        ok: false,
        errorCode: 'UPSTREAM_ERROR',
        userMessage: 'Virtual try-on is temporarily unavailable. Please try again later.',
      };
    }

    const statusUrl = `${FAL_QUEUE_BASE}/requests/${encodeURIComponent(requestId)}/status`;
    const resultUrl = `${FAL_QUEUE_BASE}/requests/${encodeURIComponent(requestId)}`;
    const deadline = Date.now() + 55_000;

    while (Date.now() < deadline) {
      await sleep(1300);

      const statusRes = await fetch(statusUrl, {
        method: 'GET',
        headers: { Authorization: `Key ${falKey}` },
        signal: AbortSignal.timeout(10000),
      });

      const statusText = await statusRes.text();
      if (!statusRes.ok) {
        console.error(`fal.ai status poll failed (HTTP ${statusRes.status}):`, statusText.slice(0, 250));
        const classified = classifyFalHttpFailure(statusRes.status, statusText);
        return {
          ok: false,
          errorCode: classified.code,
          userMessage: classified.message,
        };
      }

      const statusJson = JSON.parse(statusText) as { status?: string; error?: string };
      if (statusJson.status === 'COMPLETED') {
        const finalRes = await fetch(resultUrl, {
          method: 'GET',
          headers: { Authorization: `Key ${falKey}` },
          signal: AbortSignal.timeout(14000),
        });
        const finalText = await finalRes.text();
        if (!finalRes.ok) {
          console.error(`fal.ai result fetch failed (HTTP ${finalRes.status}):`, finalText.slice(0, 250));
          const classified = classifyFalHttpFailure(finalRes.status, finalText);
          return {
            ok: false,
            errorCode: classified.code,
            userMessage: classified.message,
          };
        }

        const finalJson = JSON.parse(finalText) as {
          images?: Array<{ url?: string }>;
          image?: { url?: string };
          detail?: string;
        };
        const outUrl = finalJson.images?.[0]?.url || finalJson.image?.url || '';
        if (!outUrl || !isAllowedFalOutputUrl(outUrl)) {
          console.error('fal.ai returned missing or unverified output image URL.');
          return {
            ok: false,
            errorCode: 'UPSTREAM_ERROR',
            userMessage: 'Virtual try-on is temporarily unavailable. Please try again later.',
          };
        }

        return {
          ok: true,
          imageUrl: outUrl,
        };
      }

      if (statusJson.status === 'FAILED') {
        const errDetail = statusJson.error || statusText;
        console.error('fal.ai job failed:', errDetail.slice(0, 300));
        const classified = classifyFalHttpFailure(422, errDetail);
        return {
          ok: false,
          errorCode: classified.code,
          userMessage: classified.message,
        };
      }
    }

    console.warn('fal.ai virtual try-on timed out waiting for completion.');
    return {
      ok: false,
      errorCode: 'TIMEOUT',
      userMessage: 'Image generation is taking too long. Please try again.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('fal.ai unexpected error:', msg.slice(0, 250));
    if (/TimeoutError|abort|timed out/i.test(msg)) {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        userMessage: 'Image generation is taking too long. Please try again.',
      };
    }
    return {
      ok: false,
      errorCode: 'UPSTREAM_ERROR',
      userMessage: 'Virtual try-on is temporarily unavailable. Please try again later.',
    };
  }
}

export async function runVirtualTryOn(input: VirtualTryOnInput): Promise<VirtualTryOnResponse> {
  if (!input.consentConfirmed) {
    return {
      status: 'error',
      provider: 'fal.ai FASHN Try-On v1.6',
      isAiGeneratedImage: false,
      message: 'Please confirm photo consent before generating a virtual try-on image.',
      isVisualApproximation: true,
    };
  }

  if (!VALID_DATA_URL.test(input.personImageDataUrl) || input.personImageDataUrl.length < 256) {
    console.warn('Virtual try-on rejected invalid person photograph input.');
    return {
      status: 'error',
      provider: 'fal.ai FASHN Try-On v1.6',
      isAiGeneratedImage: false,
      falErrorCode: 'INVALID_IMAGE',
      message: 'Please upload a clear photograph and try again.',
      isVisualApproximation: true,
    };
  }

  if (!VALID_DATA_URL.test(input.garmentImageDataUrl) && !VALID_LOCAL_ASSET.test(input.garmentImageDataUrl)) {
    console.warn('Virtual try-on rejected invalid garment image input.');
    return {
      status: 'error',
      provider: 'fal.ai FASHN Try-On v1.6',
      isAiGeneratedImage: false,
      falErrorCode: 'INVALID_IMAGE',
      message: 'Please upload a clear garment image and try again.',
      isVisualApproximation: true,
    };
  }

  const resolvedGarmentImage = VALID_LOCAL_ASSET.test(input.garmentImageDataUrl)
    ? resolveLocalAssetAsDataUrl(input.garmentImageDataUrl)
    : input.garmentImageDataUrl;

  if (!resolvedGarmentImage) {
    console.error('Virtual try-on could not resolve garment asset:', input.garmentImageDataUrl.slice(0, 80));
    return {
      status: 'error',
      provider: 'fal.ai FASHN Try-On v1.6',
      isAiGeneratedImage: false,
      falErrorCode: 'INVALID_IMAGE',
      message: 'Please select a valid garment or upload a clear garment photo.',
      isVisualApproximation: true,
    };
  }

  const personParsed = parseDataUrl(input.personImageDataUrl);
  const garmentParsed = parseDataUrl(resolvedGarmentImage);

  const placementPromise: Promise<TryOnPlacementGuidance | null> =
    personParsed && garmentParsed
      ? Promise.race([
          analyzeVirtualTryOnPlacement({
            personMimeType: personParsed.mimeType,
            personData: personParsed.data,
            garmentMimeType: garmentParsed.mimeType,
            garmentData: garmentParsed.data,
            garmentName: input.garmentName,
            garmentCategory: input.garmentCategory,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 11000)),
        ])
      : Promise.resolve(null);

  const falPromise = callFalFashnTryOn({
    personImageDataUrl: input.personImageDataUrl,
    garmentImageDataUrl: resolvedGarmentImage,
    garmentCategory: input.garmentCategory,
    tryOnMode: input.tryOnMode || 'balanced',
    garmentPhotoType: input.garmentPhotoType || 'auto',
  });

  const [falResult, placement] = await Promise.all([falPromise, placementPromise]);

  const fallbackAssessment: TryOnStyleAssessment = {
    verdict: 'Visual Style Assessment',
    colorHarmony: `Check how the colour tone of "${input.garmentName}" contrasts with your current outfit lighting and undertones.`,
    fitAndProportion:
      input.garmentCategory === 'tops'
        ? 'Balance upper-body structure with clean trousers or a tucked waist line so proportions stay grounded.'
        : input.garmentCategory === 'bottoms'
          ? 'Pair the rise and leg width with a fitted or neatly tucked top for clean vertical balance.'
          : 'Keep accessories minimal so the single-piece silhouette remains the focal point.',
    pairingTips: [
      'Front-facing standing photos with clear lighting give the cleanest garment fit.',
      'Pair with neutral footwear to keep colour contrast cohesive.',
    ],
    summary: `Style assessment prepared for "${input.garmentName}" (${input.garmentCategory}).`,
    isAiGenerated: false,
  };

  if (falResult.ok && falResult.imageUrl) {
    return {
      status: 'ready',
      provider: 'fal.ai FASHN Try-On v1.6',
      aiImageUrl: falResult.imageUrl,
      isAiGeneratedImage: true,
      resolvedGarmentDataUrl: resolvedGarmentImage,
      placement,
      stylingNote: placement?.stylingNote,
      styleAssessment: placement?.styleAssessment || fallbackAssessment,
      message: 'AI virtual try-on generated with fal.ai FASHN (v1.6). Review the Style Assessment below for fit and pairing notes.',
      isVisualApproximation: true,
    };
  }

  if (falResult.errorCode === 'INVALID_IMAGE') {
    return {
      status: 'error',
      provider: 'fal.ai FASHN Try-On v1.6',
      isAiGeneratedImage: false,
      falErrorCode: 'INVALID_IMAGE',
      message: falResult.userMessage || 'Please upload a clear photograph and try again.',
      isVisualApproximation: true,
    };
  }

  return {
    status: 'fallback',
    provider: 'fal.ai FASHN Try-On v1.6 (Unavailable · Style Assessment Fallback)',
    isAiGeneratedImage: false,
    falErrorCode: falResult.errorCode || 'UPSTREAM_ERROR',
    resolvedGarmentDataUrl: resolvedGarmentImage,
    placement,
    stylingNote: placement?.stylingNote,
    styleAssessment: placement?.styleAssessment || fallbackAssessment,
    message: falResult.userMessage || 'Virtual try-on is temporarily unavailable. Please try again later.',
    isVisualApproximation: true,
  };
}
