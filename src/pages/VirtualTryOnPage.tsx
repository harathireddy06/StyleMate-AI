import React, { useEffect, useState } from 'react';
import { AlertCircle, Bookmark, Check, CheckCircle2, Image as ImageIcon, RotateCcw, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { validateAndProcessImageUpload, type ProcessedImageUpload } from '../lib/imageUtils';
import {
  composeVirtualTryOn,
  DEFAULT_TRYON_ADJUSTMENTS,
  type PlacementAnchor,
  type TryOnAdjustments,
} from '../lib/virtualTryOnCompositor';
import type { CatalogProduct, GarmentCategory, WardrobeItem } from '../types/stylemate';

interface TryOnStyleAssessment {
  verdict: string;
  colorHarmony: string;
  fitAndProportion: string;
  pairingTips: string[];
  summary: string;
  isAiGenerated: boolean;
}

interface TryOnApiResult {
  status: 'ready' | 'fallback' | 'error';
  provider: string;
  aiImageUrl?: string;
  isAiGeneratedImage: boolean;
  falErrorCode?: 'MISSING_KEY' | 'INSUFFICIENT_BALANCE' | 'INVALID_IMAGE' | 'TIMEOUT' | 'UPSTREAM_ERROR';
  resolvedGarmentDataUrl?: string;
  placement?: PlacementAnchor | null;
  stylingNote?: string;
  styleAssessment?: TryOnStyleAssessment;
  message: string;
  isVisualApproximation: true;
}

interface GeneratedTryOnDisplay {
  resultImageUrl?: string;
  isAiGeneratedImage: boolean;
  detectionSource?: string;
  anchor?: PlacementAnchor;
  maskCache?: { data: Float32Array; width: number; height: number };
  garmentDataUrl: string;
  placement?: PlacementAnchor | null;
  stylingNote?: string;
  styleAssessment?: TryOnStyleAssessment;
  message: string;
  isAssessmentOnlyFallback?: boolean;
}

type GarmentSource = 'upload' | 'wardrobe' | 'catalog';

function mapWardrobeCategory(cat: GarmentCategory): 'tops' | 'bottoms' | 'one-pieces' {
  if (cat === 'Bottom') return 'bottoms';
  if (cat === 'Dress / Ethnic') return 'one-pieces';
  return 'tops';
}

export const VirtualTryOnPage: React.FC = () => {
  const { wardrobe, tryOnResults, saveTryOnResult, deleteTryOnResult } = useAuth();
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);

  const [personPhoto, setPersonPhoto] = useState<string | null>(null);
  const [personUploadMeta, setPersonUploadMeta] = useState<ProcessedImageUpload | null>(null);
  const [personUploadError, setPersonUploadError] = useState<string | null>(null);

  const [garmentSourceTab, setGarmentSourceTab] = useState<GarmentSource>('upload');
  const [selectedSource, setSelectedSource] = useState<GarmentSource>('catalog');
  const [customGarmentPhoto, setCustomGarmentPhoto] = useState<string | null>(null);
  const [customGarmentMeta, setCustomGarmentMeta] = useState<ProcessedImageUpload | null>(null);
  const [garmentUploadError, setGarmentUploadError] = useState<string | null>(null);
  const [customGarmentFilename, setCustomGarmentFilename] = useState<string>('');
  const [garmentPhoto, setGarmentPhoto] = useState<string>(
    '/src/assets/images/product_linen_blazer_1796105333335.jpg'
  );
  const [garmentName, setGarmentName] = useState('Oatmeal Double-Breasted Linen Blazer');
  const [garmentCategory, setGarmentCategory] = useState<'tops' | 'bottoms' | 'one-pieces'>('tops');
  const [tryOnMode, setTryOnMode] = useState<'performance' | 'balanced' | 'quality'>('balanced');
  const [garmentPhotoType, setGarmentPhotoType] = useState<'auto' | 'flat-lay' | 'model'>('flat-lay');
  const [consent, setConsent] = useState(false);

  const [isDraggingGarment, setIsDraggingGarment] = useState(false);
  const [compressingGarment, setCompressingGarment] = useState(false);
  const [compressingPerson, setCompressingPerson] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [result, setResult] = useState<GeneratedTryOnDisplay | null>(null);
  const [adjustments, setAdjustments] = useState<TryOnAdjustments>(DEFAULT_TRYON_ADJUSTMENTS);
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const TRY_ON_CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Dress / Ethnic', 'Outerwear'];
  const wardrobeWithPhotos = wardrobe.filter(
    (w) => Boolean(w.imageUrl && w.imageUrl.trim()) && TRY_ON_CATEGORIES.includes(w.category)
  );

  useEffect(() => {
    apiFetch<{ products: CatalogProduct[] }>('/api/products')
      .then((res) => {
        const tryOnGarments = res.products.filter(
          (p) => Boolean(p.imageUrl) && TRY_ON_CATEGORIES.includes(p.category)
        );
        setCatalogProducts(tryOnGarments);
      })
      .catch(() => {});
  }, []);

  const processPersonFile = async (file: File) => {
    setError(null);
    setPersonUploadError(null);
    setCompressingPerson(true);
    try {
      const processed = await validateAndProcessImageUpload(file, {
        maxDimension: 896,
        quality: 0.86,
        minDimension: 160,
        preserveAlpha: false,
        roleLabel: 'personal photograph',
      });
      setPersonPhoto(processed.dataUrl);
      setPersonUploadMeta(processed);
      setResult(null);
      setSavedSuccess(false);
    } catch (err: unknown) {
      setPersonUploadError(err instanceof Error ? err.message : 'Please upload a clear personal photograph.');
    } finally {
      setCompressingPerson(false);
    }
  };

  const processGarmentFile = async (file: File) => {
    setError(null);
    setGarmentUploadError(null);
    setCompressingGarment(true);
    try {
      const processed = await validateAndProcessImageUpload(file, {
        maxDimension: 896,
        quality: 0.88,
        minDimension: 120,
        preserveAlpha: true,
        roleLabel: 'garment image',
      });
      const cleanName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'Uploaded Garment';
      setCustomGarmentPhoto(processed.dataUrl);
      setCustomGarmentMeta(processed);
      setCustomGarmentFilename(file.name || 'Uploaded garment image');
      setGarmentPhoto(processed.dataUrl);
      setGarmentName(cleanName.slice(0, 140) || 'Uploaded Garment');
      setSelectedSource('upload');
      setGarmentSourceTab('upload');
      setGarmentPhotoType('auto');
      setResult(null);
      setSavedSuccess(false);
    } catch (err: unknown) {
      setGarmentUploadError(err instanceof Error ? err.message : 'Please upload a valid garment image.');
    } finally {
      setCompressingGarment(false);
    }
  };

  const handlePersonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPersonFile(file);
  };

  const handleGarmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processGarmentFile(file);
  };

  const handleGarmentDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingGarment(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processGarmentFile(file);
    }
  };

  const handleGarmentPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    const file = imageItem?.getAsFile();
    if (file) {
      e.preventDefault();
      await processGarmentFile(file);
    }
  };

  const selectCatalogProduct = (p: CatalogProduct) => {
    setGarmentPhoto(p.imageUrl);
    setGarmentName(p.name);
    setGarmentCategory(mapWardrobeCategory(p.category));
    setGarmentPhotoType('flat-lay');
    setSelectedSource('catalog');
    setResult(null);
    setSavedSuccess(false);
  };

  const selectWardrobeItem = (item: WardrobeItem) => {
    if (!item.imageUrl) return;
    setGarmentPhoto(item.imageUrl);
    setGarmentName(item.name);
    setGarmentCategory(mapWardrobeCategory(item.category));
    setGarmentPhotoType('auto');
    setSelectedSource('wardrobe');
    setResult(null);
    setSavedSuccess(false);
  };

  const clearCustomGarment = () => {
    setCustomGarmentPhoto(null);
    setCustomGarmentFilename('');
    if (selectedSource === 'upload') {
      const fallbackProduct = catalogProducts[0];
      if (fallbackProduct) {
        selectCatalogProduct(fallbackProduct);
      } else {
        setGarmentPhoto('');
        setGarmentName('');
      }
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSavedSuccess(false);
    if (!consent) {
      setError('Please check the explicit consent box before submitting your photo.');
      return;
    }
    if (!personPhoto) {
      setError('Please upload a clear photo of yourself first.');
      return;
    }
    if (!garmentPhoto) {
      setError('Please upload a garment image or choose one from your wardrobe or catalogue.');
      return;
    }

    setProcessing(true);
    setProgressNote('Generating virtual try-on via fal.ai FASHN...');
    try {
      const res = await apiFetch<TryOnApiResult>('/api/try-on', {
        method: 'POST',
        body: JSON.stringify({
          personImageDataUrl: personPhoto,
          garmentImageDataUrl: garmentPhoto,
          garmentName: garmentName.trim() || 'Selected Garment',
          garmentCategory,
          tryOnMode,
          garmentPhotoType,
          consentConfirmed: consent,
        }),
      });

      if (res.status === 'error') {
        setError(res.message || 'Please upload a clear photograph and try again.');
        return;
      }

      if (res.status === 'ready' && res.aiImageUrl) {
        setResult({
          resultImageUrl: res.aiImageUrl,
          isAiGeneratedImage: true,
          detectionSource: res.provider || 'fal.ai FASHN Try-On v1.6',
          garmentDataUrl: res.resolvedGarmentDataUrl || garmentPhoto,
          placement: res.placement,
          stylingNote: res.stylingNote,
          styleAssessment: res.styleAssessment,
          message: res.message,
          isAssessmentOnlyFallback: false,
        });
        return;
      }

      // Honest fallback when fal.ai is unconfigured, out of balance, or unavailable:
      // never display fake AI try-on images — show status message + Gemini Vision Style Assessment.
      setResult({
        isAiGeneratedImage: false,
        garmentDataUrl: res.resolvedGarmentDataUrl || garmentPhoto,
        placement: res.placement,
        stylingNote: res.stylingNote,
        styleAssessment: res.styleAssessment,
        message: res.message || 'Virtual try-on is temporarily unavailable. Please try again later.',
        isAssessmentOnlyFallback: true,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Virtual try-on is temporarily unavailable. Please try again later.');
    } finally {
      setProcessing(false);
      setProgressNote('');
    }
  };

  const handleRunContourPreview = async () => {
    if (!result || !personPhoto) return;
    setProcessing(true);
    setProgressNote('Fitting local body-contour preview...');
    try {
      const freshAdj = { ...DEFAULT_TRYON_ADJUSTMENTS };
      setAdjustments(freshAdj);
      const composed = await composeVirtualTryOn({
        personDataUrl: personPhoto,
        garmentDataUrl: result.garmentDataUrl,
        garmentCategory,
        geminiPlacement: result.placement,
        adjustments: freshAdj,
      });
      setResult((prev) =>
        prev
          ? {
              ...prev,
              resultImageUrl: composed.resultImageUrl,
              isAiGeneratedImage: false,
              detectionSource: `Local Contour Approximation · ${composed.detectionSource}`,
              anchor: composed.anchor,
              maskCache: composed.maskCache,
              isAssessmentOnlyFallback: false,
            }
          : prev
      );
    } catch {
      setError('Could not render local body-contour preview for this photograph.');
    } finally {
      setProcessing(false);
      setProgressNote('');
    }
  };

  const applyAdjustmentUpdate = async (next: TryOnAdjustments) => {
    setAdjustments(next);
    if (!result || !personPhoto || !result.anchor) return;
    try {
      const updated = await composeVirtualTryOn({
        personDataUrl: personPhoto,
        garmentDataUrl: result.garmentDataUrl,
        garmentCategory,
        cachedAnchor: result.anchor,
        cachedMask: result.maskCache,
        adjustments: next,
      });
      setResult((prev) =>
        prev
          ? {
              ...prev,
              resultImageUrl: updated.resultImageUrl,
            }
          : prev
      );
      setSavedSuccess(false);
    } catch {
      // Keep current rendered frame on transient adjustment error
    }
  };

  const handleSaveResult = async () => {
    if (!result?.resultImageUrl) return;
    try {
      await saveTryOnResult({
        garmentName: (garmentName.trim() || 'Selected Garment').slice(0, 160),
        garmentCategory,
        resultImageUrl: result.resultImageUrl,
        isVisualApproximation: true,
      });
      setSavedSuccess(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save result.');
    }
  };

  const sourceLabel =
    selectedSource === 'upload'
      ? 'Custom Upload'
      : selectedSource === 'wardrobe'
        ? 'My Wardrobe'
        : 'Sample Catalogue';

  return (
    <div className="space-y-8" onPaste={handleGarmentPaste}>
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 02 · fal.ai FASHN Virtual Try-On</p>
        <h1 className="font-editorial text-3xl font-semibold">Virtual Try-On Studio</h1>
        <p className="text-sm text-[#5C5852]">
          Upload your photograph and pick or upload a garment to generate a realistic try-on image with fal.ai FASHN (v1.6) plus Gemini Vision styling guidance.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
          {/* Step 1: User Photo */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#141413]">1. Upload Your Photograph</label>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg text-xs font-medium cursor-pointer hover:border-[#141413]">
                <Upload className="w-4 h-4" />
                <span>{compressingPerson ? 'Validating Photo...' : personPhoto ? 'Change Your Photo' : 'Upload User Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePersonUpload}
                  className="hidden"
                />
              </label>
              {personPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setPersonPhoto(null);
                    setPersonUploadMeta(null);
                    setPersonUploadError(null);
                    setResult(null);
                  }}
                  className="text-xs text-[#991B1B] underline cursor-pointer"
                >
                  Discard uploaded photo
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#5C5852]">
              Accepted: JPEG, PNG, or WebP · min 160×160 px · max 12MB (front-facing upper or full body works best).
            </p>
            {personUploadError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{personUploadError}</span>
              </div>
            )}
            {personPhoto && (
              <div className="mt-2 flex items-end gap-3">
                <div className="w-36 h-44 rounded-lg overflow-hidden border border-[#E5E0D8] bg-[#FAF9F6]">
                  <img src={personPhoto} alt="Uploaded user" className="w-full h-full object-cover" />
                </div>
                {personUploadMeta && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-1 rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Verified · {personUploadMeta.originalWidth}×{personUploadMeta.originalHeight}px · {personUploadMeta.format}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Garment Selection */}
          <div className="space-y-4 pt-4 border-t border-[#E5E0D8]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#141413]">
                2. Upload or Select Garment Image
              </label>
              <div className="flex items-center border border-[#D9D3C9] rounded-lg overflow-hidden bg-[#FAF9F6] text-xs">
                <button
                  type="button"
                  onClick={() => setGarmentSourceTab('upload')}
                  className={`px-3 py-1.5 font-medium cursor-pointer transition-colors ${
                    garmentSourceTab === 'upload'
                      ? 'bg-[#141413] text-[#FAF9F6]'
                      : 'text-[#3D3A36] hover:text-[#141413]'
                  }`}
                >
                  Upload Garment
                </button>
                <button
                  type="button"
                  onClick={() => setGarmentSourceTab('wardrobe')}
                  className={`px-3 py-1.5 font-medium cursor-pointer border-l border-[#D9D3C9] transition-colors ${
                    garmentSourceTab === 'wardrobe'
                      ? 'bg-[#141413] text-[#FAF9F6]'
                      : 'text-[#3D3A36] hover:text-[#141413]'
                  }`}
                >
                  My Wardrobe ({wardrobeWithPhotos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setGarmentSourceTab('catalog')}
                  className={`px-3 py-1.5 font-medium cursor-pointer border-l border-[#D9D3C9] transition-colors ${
                    garmentSourceTab === 'catalog'
                      ? 'bg-[#141413] text-[#FAF9F6]'
                      : 'text-[#3D3A36] hover:text-[#141413]'
                  }`}
                >
                  Sample Catalogue
                </button>
              </div>
            </div>

            {garmentSourceTab === 'upload' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingGarment(true);
                }}
                onDragLeave={() => setIsDraggingGarment(false)}
                onDrop={handleGarmentDrop}
                className={`rounded-xl border border-dashed p-5 transition-colors ${
                  isDraggingGarment
                    ? 'border-[#141413] bg-[#F3F1ED]'
                    : 'border-[#D9D3C9] bg-[#FAF9F6]'
                }`}
              >
                {customGarmentPhoto ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div
                      onClick={() => {
                        setGarmentPhoto(customGarmentPhoto);
                        setSelectedSource('upload');
                        setResult(null);
                      }}
                      className={`w-28 h-32 shrink-0 rounded-lg overflow-hidden border bg-white cursor-pointer ${
                        selectedSource === 'upload' ? 'border-[#141413] ring-1 ring-[#141413]' : 'border-[#E5E0D8]'
                      }`}
                    >
                      <img
                        src={customGarmentPhoto}
                        alt={garmentName || 'Uploaded custom garment'}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="text-xs font-semibold text-[#141413]">
                        Custom Garment Image Ready
                      </div>
                      <div className="text-xs text-[#5C5852] truncate">
                        {customGarmentFilename || garmentName}
                      </div>
                      {customGarmentMeta && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            Verified · {customGarmentMeta.originalWidth}×{customGarmentMeta.originalHeight}px · {customGarmentMeta.format}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D9D3C9] rounded-lg text-xs font-medium cursor-pointer hover:border-[#141413]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{compressingGarment ? 'Validating...' : 'Replace Garment'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleGarmentUpload}
                            className="hidden"
                          />
                        </label>
                        {selectedSource !== 'upload' && (
                          <button
                            type="button"
                            onClick={() => {
                              setGarmentPhoto(customGarmentPhoto);
                              setSelectedSource('upload');
                              setResult(null);
                            }}
                            className="px-3 py-1.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
                          >
                            Use This Garment
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            clearCustomGarment();
                            setCustomGarmentMeta(null);
                            setGarmentUploadError(null);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-[#991B1B] underline cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center py-4 space-y-2.5">
                    <ImageIcon className="w-6 h-6 text-[#6E5A44]" />
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[#141413]">
                        Drop a clothing photo or screenshot here, or paste with Ctrl+V
                      </p>
                      <p className="text-[11px] text-[#5C5852]">
                        Supports JPEG, PNG (transparent supported), or WebP · min 120×120 px · max 12MB
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#141413] text-[#FAF9F6] rounded-lg text-xs font-medium cursor-pointer hover:bg-[#2C2A28]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{compressingGarment ? 'Validating Image...' : 'Choose Garment Image'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleGarmentUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
                {garmentUploadError && (
                  <div className="mt-3 flex items-start gap-2 p-2.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{garmentUploadError}</span>
                  </div>
                )}
              </div>
            )}

            {garmentSourceTab === 'wardrobe' && (
              <div>
                {wardrobeWithPhotos.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] text-xs text-[#5C5852]">
                    None of your saved wardrobe items currently have a garment photograph attached. Upload photos when adding items in Digital Wardrobe, or use the Upload Garment tab above.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {wardrobeWithPhotos.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => selectWardrobeItem(item)}
                        className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                          selectedSource === 'wardrobe' && garmentPhoto === item.imageUrl
                            ? 'border-[#141413] bg-[#FAF9F6] ring-1 ring-[#141413]'
                            : 'border-[#E5E0D8] bg-white hover:border-[#6E5A44]'
                        }`}
                      >
                        <div className="aspect-[4/3] rounded overflow-hidden bg-[#F3F1ED] mb-1.5">
                          <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="text-[11px] font-medium truncate">{item.name}</div>
                        <div className="text-[10px] text-[#5C5852] truncate">{item.category}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {garmentSourceTab === 'catalog' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {catalogProducts.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => selectCatalogProduct(p)}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      selectedSource === 'catalog' && garmentPhoto === p.imageUrl
                        ? 'border-[#141413] bg-[#FAF9F6] ring-1 ring-[#141413]'
                        : 'border-[#E5E0D8] bg-white hover:border-[#6E5A44]'
                    }`}
                  >
                    <div className="aspect-[4/3] rounded overflow-hidden bg-[#F3F1ED] mb-1.5">
                      <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="text-[11px] font-medium truncate">{p.name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Active Try-On Pair Confirmation */}
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] space-y-2.5">
            <div className="text-[11px] font-semibold text-[#6E5A44]">
              Active Try-On Inputs · {sourceLabel}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-3 p-2 rounded-lg bg-white border border-[#E5E0D8]">
                <div className="w-12 h-14 shrink-0 rounded bg-[#F3F1ED] overflow-hidden flex items-center justify-center">
                  {personPhoto ? (
                    <img src={personPhoto} alt="Your photo" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[10px] text-[#8A837A]">None</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#141413]">Your Photo</div>
                  <div className="text-[11px] text-[#5C5852] truncate">
                    {personPhoto ? 'Ready for pairing' : 'Upload in Step 1'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 p-2 rounded-lg bg-white border border-[#E5E0D8]">
                <div className="w-12 h-14 shrink-0 rounded bg-[#F3F1ED] overflow-hidden flex items-center justify-center">
                  {garmentPhoto ? (
                    <img
                      src={garmentPhoto}
                      alt={garmentName || 'Selected garment'}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-[#8A837A]">None</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#141413] truncate">
                    {garmentName || 'No garment selected'}
                  </div>
                  <div className="text-[11px] text-[#5C5852] truncate">
                    {sourceLabel} · {garmentCategory}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Category, Render Options & Consent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E0D8]">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Garment Category (Model Input)</label>
              <select
                value={garmentCategory}
                onChange={(e) => setGarmentCategory(e.target.value as 'tops' | 'bottoms' | 'one-pieces')}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="tops">Tops / Outerwear / Kurta</option>
                <option value="bottoms">Bottoms / Trousers / Jeans</option>
                <option value="one-pieces">One-Pieces / Dresses</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Selected Garment Name</label>
              <input
                type="text"
                value={garmentName}
                onChange={(e) => setGarmentName(e.target.value)}
                maxLength={140}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Generation Speed / Fidelity</label>
              <select
                value={tryOnMode}
                onChange={(e) => setTryOnMode(e.target.value as 'performance' | 'balanced' | 'quality')}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="performance">Fast Preview (Lowest Latency)</option>
                <option value="balanced">Balanced (Recommended)</option>
                <option value="quality">High Detail (Longer Render)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Garment Image Type</label>
              <select
                value={garmentPhotoType}
                onChange={(e) => setGarmentPhotoType(e.target.value as 'auto' | 'flat-lay' | 'model')}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="auto">Auto-Detect</option>
                <option value="flat-lay">Product Flat-Lay / Ghost Mannequin</option>
                <option value="model">Worn on Model Photo</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-xs text-[#3D3A36] leading-relaxed">
              I explicitly consent to submitting my photo for virtual try-on generation. Uploaded photos are not saved permanently unless I choose &ldquo;Save Result&rdquo;.
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2 p-3.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={processing || compressingGarment || compressingPerson}
            onClick={handleSubmit}
            className="w-full py-2.5 px-5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
          >
            {processing ? progressNote || 'Processing...' : 'Generate Virtual Try-On Preview'}
          </button>
        </div>

        {/* Preview Result Panel */}
        <div className="lg:col-span-5 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#141413]">Try-On Output</h2>

          {!result && !processing && (
            <div className="h-72 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] flex flex-col items-center justify-center p-6 text-center text-xs text-[#5C5852] space-y-2">
              <p>
                Upload your photograph, upload or choose a garment, confirm consent, and generate your visual try-on preview.
              </p>
            </div>
          )}

          {processing && (
            <div className="h-72 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] flex flex-col items-center justify-center p-6 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-[#141413] border-t-transparent rounded-full animate-spin" />
              <div className="text-xs text-[#3D3A36]">{progressNote}</div>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {result.resultImageUrl && !result.isAssessmentOnlyFallback ? (
                <>
                  <div className="rounded-lg overflow-hidden border border-[#E5E0D8] bg-[#F3F1ED]">
                    <img
                      src={result.resultImageUrl}
                      alt={`Virtual try-on result for ${garmentName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto object-cover"
                    />
                  </div>

                  {result.detectionSource && (
                    <div className="text-[11px] font-medium text-[#6E5A44]">
                      {result.isAiGeneratedImage ? result.detectionSource : `Visual Approximation · ${result.detectionSource}`}
                    </div>
                  )}

                  <p className="text-xs text-[#5C5852] leading-relaxed">{result.message}</p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={savedSuccess}
                      onClick={handleSaveResult}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {savedSuccess ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      <span>{savedSuccess ? 'Saved' : 'Save Result'}</span>
                    </button>
                    {!result.isAiGeneratedImage && result.anchor && (
                      <button
                        type="button"
                        onClick={() => setShowAdjustments((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D9D3C9] text-xs font-medium rounded-lg cursor-pointer hover:border-[#141413]"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{showAdjustments ? 'Hide Fit Adjust' : 'Fine-Tune Fit'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setResult(null)}
                      className="px-3.5 py-2 border border-[#D9D3C9] text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Discard
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-3.5 rounded-lg bg-[#FEF9EE] border border-[#EAD49A] text-xs text-[#7A5912] space-y-2.5">
                  <div>
                    <span className="font-semibold">AI Image Unavailable: </span>
                    {result.message}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRunContourPreview()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D9C48A] text-[#5B410B] font-medium rounded-md hover:bg-[#FAF6EA] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Preview Local Body-Contour Fit (Not AI-Generated)</span>
                  </button>
                </div>
              )}

              {result.styleAssessment && (
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                      <Sparkles className="w-3.5 h-3.5 text-[#6E5A44]" />
                      <span>
                        {result.styleAssessment.isAiGenerated
                          ? 'Gemini Vision Style Assessment (Not a Generated AI Photo)'
                          : 'Style Assessment (Not a Generated AI Photo)'}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white border border-[#D9D3C9] text-[#6E5A44]">
                      {result.styleAssessment.verdict}
                    </span>
                  </div>
                  {result.styleAssessment.colorHarmony && (
                    <p className="text-xs text-[#3D3A36] leading-relaxed">
                      <span className="font-semibold text-[#141413]">Colour Harmony: </span>
                      {result.styleAssessment.colorHarmony}
                    </p>
                  )}
                  {result.styleAssessment.fitAndProportion && (
                    <p className="text-xs text-[#3D3A36] leading-relaxed">
                      <span className="font-semibold text-[#141413]">Silhouette &amp; Fit: </span>
                      {result.styleAssessment.fitAndProportion}
                    </p>
                  )}
                  {result.styleAssessment.pairingTips.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-[#141413]">Pairing Tips</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#3D3A36]">
                        {result.styleAssessment.pairingTips.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {showAdjustments && (
                <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#141413]">Live Position &amp; Drape Adjustments</span>
                    <button
                      type="button"
                      onClick={() => void applyAdjustmentUpdate({ ...DEFAULT_TRYON_ADJUSTMENTS })}
                      className="inline-flex items-center gap-1 text-[11px] text-[#6E5A44] hover:text-[#141413] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Vertical ({adjustments.offsetY})</span>
                      <input
                        type="range"
                        min={-150}
                        max={150}
                        value={adjustments.offsetY}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, offsetY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Horizontal ({adjustments.offsetX})</span>
                      <input
                        type="range"
                        min={-150}
                        max={150}
                        value={adjustments.offsetX}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, offsetX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Width ({Math.round(adjustments.scaleW * 100)}%)</span>
                      <input
                        type="range"
                        min={60}
                        max={150}
                        value={Math.round(adjustments.scaleW * 100)}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, scaleW: Number(e.target.value) / 100 })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Length ({Math.round(adjustments.scaleH * 100)}%)</span>
                      <input
                        type="range"
                        min={60}
                        max={150}
                        value={Math.round(adjustments.scaleH * 100)}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, scaleH: Number(e.target.value) / 100 })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Tilt ({adjustments.rotationDeg}°)</span>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        value={adjustments.rotationDeg}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, rotationDeg: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#5C5852]">Opacity ({Math.round(adjustments.opacity * 100)}%)</span>
                      <input
                        type="range"
                        min={70}
                        max={100}
                        value={Math.round(adjustments.opacity * 100)}
                        onChange={(e) => void applyAdjustmentUpdate({ ...adjustments, opacity: Number(e.target.value) / 100 })}
                        className="w-full"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Saved Try-On Previews */}
          {tryOnResults.length > 0 && (
            <div className="pt-4 border-t border-[#E5E0D8] space-y-3">
              <div className="text-xs font-semibold text-[#141413]">Saved Previews ({tryOnResults.length})</div>
              <div className="grid grid-cols-2 gap-3">
                {tryOnResults.map((tr) => (
                  <div key={tr.id} className="border border-[#E5E0D8] rounded-lg overflow-hidden bg-[#FAF9F6]">
                    <img
                      src={tr.resultImageUrl}
                      alt={tr.garmentName}
                      referrerPolicy="no-referrer"
                      className="w-full h-28 object-cover"
                    />
                    <div className="p-2 flex items-center justify-between gap-1">
                      <span className="text-[11px] truncate">{tr.garmentName}</span>
                      <button
                        type="button"
                        onClick={() => deleteTryOnResult(tr.id)}
                        className="text-[#6B665E] hover:text-[#991B1B] cursor-pointer"
                        aria-label="Delete try-on preview"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
