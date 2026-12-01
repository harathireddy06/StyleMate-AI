import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Palette,
  PersonStanding,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { validateAndProcessImageUpload, type ProcessedImageUpload } from '../lib/imageUtils';
import { analyzePostureAndColor, type PostureColorMetrics } from '../lib/virtualTryOnCompositor';
import type { CatalogProduct, GarmentCategory, WardrobeItem } from '../types/stylemate';

interface TryOnSuitabilityReport {
  overallScore: number;
  colorScore: number;
  postureFitScore: number;
  verdict: string;
  postureSummary: string;
  colorAnalysis: string;
  suitabilityExplanation: string;
  pairingTips: string[];
  isAiGenerated: boolean;
}

interface CompatibilityApiResult {
  status: 'ready' | 'error';
  provider: string;
  suitabilityReport?: TryOnSuitabilityReport;
  metrics?: PostureColorMetrics;
  message: string;
}

type GarmentSource = 'upload' | 'wardrobe' | 'catalog';

function mapWardrobeCategory(cat: GarmentCategory): 'tops' | 'bottoms' | 'one-pieces' {
  if (cat === 'Bottom') return 'bottoms';
  if (cat === 'Dress / Ethnic') return 'one-pieces';
  return 'tops';
}

export const VirtualTryOnPage: React.FC = () => {
  const { wardrobe } = useAuth();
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
  const [consent, setConsent] = useState(false);

  const [isDraggingGarment, setIsDraggingGarment] = useState(false);
  const [compressingGarment, setCompressingGarment] = useState(false);
  const [compressingPerson, setCompressingPerson] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [report, setReport] = useState<CompatibilityApiResult | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setReport(null);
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
      setReport(null);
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
    setSelectedSource('catalog');
    setReport(null);
  };

  const selectWardrobeItem = (item: WardrobeItem) => {
    if (!item.imageUrl) return;
    setGarmentPhoto(item.imageUrl);
    setGarmentName(item.name);
    setGarmentCategory(mapWardrobeCategory(item.category));
    setSelectedSource('wardrobe');
    setReport(null);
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

  const handleAnalyze = async () => {
    setError(null);
    if (!consent) {
      setError('Please confirm photo consent before analysing your photograph.');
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
    setProgressNote('Measuring posture alignment & colour palette...');
    try {
      let metrics: PostureColorMetrics | undefined;
      try {
        metrics = await analyzePostureAndColor({
          personDataUrl: personPhoto,
          garmentDataUrl: garmentPhoto,
        });
      } catch {
        metrics = undefined;
      }

      setProgressNote('Evaluating outfit suitability with StyleMate Vision...');
      const res = await apiFetch<CompatibilityApiResult>('/api/try-on', {
        method: 'POST',
        body: JSON.stringify({
          personImageDataUrl: personPhoto,
          garmentImageDataUrl: garmentPhoto,
          garmentName: garmentName.trim() || 'Selected Garment',
          garmentCategory,
          consentConfirmed: consent,
          metrics,
        }),
      });

      if (res.status !== 'ready' || !res.suitabilityReport) {
        setError(res.message || 'Please upload a clear photograph and try again.');
        return;
      }

      setReport(res);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not analyse posture and colour compatibility right now. Please try again.'
      );
    } finally {
      setProcessing(false);
      setProgressNote('');
    }
  };

  const sourceLabel =
    selectedSource === 'upload'
      ? 'Custom Upload'
      : selectedSource === 'wardrobe'
        ? 'My Wardrobe'
        : 'Sample Catalogue';

  const suitability = report?.suitabilityReport;
  const metrics = report?.metrics;

  return (
    <div className="space-y-8" onPaste={handleGarmentPaste}>
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 02 · Posture &amp; Colour Compatibility Analyser</p>
        <h1 className="font-editorial text-3xl font-semibold">Posture &amp; Colour Suitability Studio</h1>
        <p className="text-sm text-[#5C5852]">
          Upload your photograph and pick or upload a garment to analyse posture alignment, silhouette fit, and colour harmony—telling you how well it will suit you without generating altered photos.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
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
                    setReport(null);
                  }}
                  className="text-xs text-[#991B1B] underline cursor-pointer"
                >
                  Discard uploaded photo
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#5C5852]">
              Accepted: JPEG, PNG, or WebP · min 160×160 px · max 12MB (well-lit standing or upper-body photo works best).
            </p>
            {personUploadError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{personUploadError}</span>
              </div>
            )}
            {personPhoto && (
              <div className="mt-2 flex items-end gap-3">
                <div className="w-32 h-40 rounded-lg overflow-hidden border border-[#E5E0D8] bg-[#FAF9F6]">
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
                2. Upload or Select Garment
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
                        setReport(null);
                      }}
                      className={`w-24 h-28 shrink-0 rounded-lg overflow-hidden border bg-white cursor-pointer ${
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
                              setReport(null);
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
                        Supports JPEG, PNG, or WebP · min 120×120 px · max 12MB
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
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

          {/* Active Pair + Category */}
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] space-y-2.5">
            <div className="text-[11px] font-semibold text-[#6E5A44]">
              Active Analysis Pair · {sourceLabel}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-3 p-2 rounded-lg bg-white border border-[#E5E0D8]">
                <div className="w-11 h-14 shrink-0 rounded bg-[#F3F1ED] overflow-hidden flex items-center justify-center">
                  {personPhoto ? (
                    <img src={personPhoto} alt="Your photo" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[10px] text-[#8A837A]">None</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#141413]">Your Photo</div>
                  <div className="text-[11px] text-[#5C5852] truncate">
                    {personPhoto ? 'Ready for posture & tone check' : 'Upload in Step 1'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 p-2 rounded-lg bg-white border border-[#E5E0D8]">
                <div className="w-11 h-14 shrink-0 rounded bg-[#F3F1ED] overflow-hidden flex items-center justify-center">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E5E0D8]">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Garment Category</label>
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
              <label className="block text-xs font-medium text-[#3D3A36]">Garment Name</label>
              <input
                type="text"
                value={garmentName}
                onChange={(e) => setGarmentName(e.target.value)}
                maxLength={140}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              />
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
              I explicitly consent to submitting my photograph for posture alignment and colour compatibility analysis. No altered or generated photo of me will be created or stored permanently.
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
            onClick={handleAnalyze}
            className="w-full py-2.5 px-5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
          >
            {processing ? progressNote || 'Analysing Compatibility...' : 'Analyse Posture & Colour Compatibility'}
          </button>
        </div>

        {/* Compatibility Report Panel */}
        <div className="lg:col-span-6 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#141413]">Posture &amp; Colour Suitability Report</h2>
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded bg-[#FAF9F6] border border-[#D9D3C9] text-[#5C5852]">
              Compatibility Analysis · No Image Generated
            </span>
          </div>

          {!suitability && !processing && (
            <div className="h-80 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="flex items-center gap-3 text-[#6E5A44]">
                <PersonStanding className="w-5 h-5" />
                <Palette className="w-5 h-5" />
              </div>
              <p className="text-xs text-[#5C5852] max-w-sm leading-relaxed">
                Upload your photo, choose or upload a garment, confirm consent, and run the analyser to get a detailed posture alignment score, colour harmony breakdown, and styling verdict.
              </p>
            </div>
          )}

          {processing && (
            <div className="h-80 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] flex flex-col items-center justify-center p-8 text-center space-y-2.5">
              <div className="w-6 h-6 border-2 border-[#141413] border-t-transparent rounded-full animate-spin" />
              <div className="text-xs text-[#3D3A36]">{progressNote}</div>
            </div>
          )}

          {suitability && (
            <div className="space-y-5">
              {/* Overall Suitability Banner */}
              <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-[#6E5A44]">Overall Suitability Verdict</div>
                    <div className="text-lg font-editorial font-semibold text-[#141413]">{suitability.verdict}</div>
                  </div>
                  <div className="px-3.5 py-2 rounded-lg bg-[#141413] text-[#FAF9F6] text-right">
                    <div className="text-[10px] uppercase tracking-wider opacity-80">Suitability</div>
                    <div className="text-xl font-semibold leading-tight">{suitability.overallScore}%</div>
                  </div>
                </div>

                <p className="text-xs text-[#3D3A36] leading-relaxed">{suitability.suitabilityExplanation}</p>

                {/* Dual Sub-scores */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-white border border-[#E5E0D8] space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                        <PersonStanding className="w-3.5 h-3.5 text-[#6E5A44]" />
                        Posture &amp; Fit
                      </span>
                      <span className="font-semibold text-[#141413]">{suitability.postureFitScore}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#ECE7DF] overflow-hidden">
                      <div
                        className="h-full bg-[#141413] rounded-full transition-all"
                        style={{ width: `${suitability.postureFitScore}%` }}
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-white border border-[#E5E0D8] space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                        <Palette className="w-3.5 h-3.5 text-[#6E5A44]" />
                        Colour Harmony
                      </span>
                      <span className="font-semibold text-[#141413]">{suitability.colorScore}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#ECE7DF] overflow-hidden">
                      <div
                        className="h-full bg-[#6E5A44] rounded-full transition-all"
                        style={{ width: `${suitability.colorScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Posture & Drape Section */}
              <div className="p-4 rounded-xl bg-white border border-[#E5E0D8] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                    <PersonStanding className="w-4 h-4 text-[#6E5A44]" />
                    <span>Posture &amp; Silhouette Alignment</span>
                  </div>
                  {metrics && (
                    <div className="flex flex-wrap gap-1.5 text-[10px] text-[#5C5852]">
                      <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E0D8]">
                        {metrics.framing}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E0D8]">
                        {metrics.stance}
                      </span>
                      {metrics.personDetected && (
                        <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E0D8]">
                          Tilt {metrics.shoulderTiltDeg}°
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#3D3A36] leading-relaxed">{suitability.postureSummary}</p>
              </div>

              {/* Colour Harmony Section */}
              <div className="p-4 rounded-xl bg-white border border-[#E5E0D8] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                    <Palette className="w-4 h-4 text-[#6E5A44]" />
                    <span>Colour &amp; Undertone Compatibility</span>
                  </div>
                  {metrics && (
                    <div className="flex items-center gap-2 text-[10px] text-[#5C5852]">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E0D8]">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: metrics.garmentDominantHex }}
                        />
                        {metrics.garmentColorName} ({metrics.garmentTemperature})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E0D8]">
                        Photo tone: {metrics.personToneTemperature}
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#3D3A36] leading-relaxed">{suitability.colorAnalysis}</p>
              </div>

              {/* Pairing & Styling Tips */}
              {suitability.pairingTips.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E5E0D8] space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                    <Sparkles className="w-3.5 h-3.5 text-[#6E5A44]" />
                    <span>Styling Tips for Your Posture &amp; Palette</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-[#3D3A36]">
                    {suitability.pairingTips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#5C5852]">
                  {report.provider}
                </span>
                <button
                  type="button"
                  onClick={() => setReport(null)}
                  className="px-3.5 py-1.5 border border-[#D9D3C9] text-xs font-medium rounded-lg cursor-pointer hover:border-[#141413]"
                >
                  Clear Report
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
