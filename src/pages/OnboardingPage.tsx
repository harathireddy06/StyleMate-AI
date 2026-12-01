import React, { useState } from 'react';
import { Camera, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { analyzePhotoProportionsClient, compressImageToDataUrl } from '../lib/imageUtils';
import type { PhotoProportionAnalysis } from '../types/stylemate';

const STYLE_OPTIONS = ['Minimalist', 'Casual', 'Formal', 'Traditional', 'Streetwear', 'Smart Casual', 'Fusion'];
const COLOR_OPTIONS = ['Black', 'White', 'Cream', 'Ivory', 'Beige', 'Charcoal', 'Navy', 'Emerald', 'Sage', 'Burgundy', 'Brown', 'Indigo'];
const CATEGORY_OPTIONS = ['Top', 'Bottom', 'Dress / Ethnic', 'Outerwear', 'Footwear', 'Accessory'];
const FIT_OPTIONS = ['Relaxed', 'Tailored', 'Regular', 'Oversized', 'Wide-Leg', 'Adjustable'];
const COMFORT_OPTIONS = ['Breathable Fabrics', 'Stretch Waist', 'Natural Cotton/Linen', 'Lightweight Layers', 'Cushioned Footwear'];

interface OnboardingPageProps {
  onComplete: () => void;
}

export const OnboardingPage: React.FC<OnboardingPageProps> = ({ onComplete }) => {
  const { profile, saveProfile } = useAuth();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [genderPreference, setGenderPreference] = useState(profile?.genderPreference || '');
  const [preferredStyles, setPreferredStyles] = useState<string[]>(profile?.preferredStyles || ['Minimalist']);
  const [dislikedStyles, setDislikedStyles] = useState<string[]>(profile?.dislikedStyles || []);

  const [preferredColors, setPreferredColors] = useState<string[]>(profile?.preferredColors || ['Cream', 'Black', 'Navy']);
  const [clothingCategories, setClothingCategories] = useState<string[]>(profile?.clothingCategories || ['Top', 'Bottom', 'Footwear']);
  const [sizeTop, setSizeTop] = useState(profile?.clothingSizes?.top || '');
  const [sizeBottom, setSizeBottom] = useState(profile?.clothingSizes?.bottom || '');
  const [sizeFootwear, setSizeFootwear] = useState(profile?.clothingSizes?.footwear || '');

  const [heightCm, setHeightCm] = useState(profile?.measurements?.heightCm ? String(profile.measurements.heightCm) : '');
  const [chestCm, setChestCm] = useState(profile?.measurements?.chestCm ? String(profile.measurements.chestCm) : '');
  const [waistCm, setWaistCm] = useState(profile?.measurements?.waistCm ? String(profile.measurements.waistCm) : '');
  const [hipCm, setHipCm] = useState(profile?.measurements?.hipCm ? String(profile.measurements.hipCm) : '');

  const [budgetMin, setBudgetMin] = useState(String(profile?.budgetMin ?? 500));
  const [budgetMax, setBudgetMax] = useState(String(profile?.budgetMax ?? 4000));
  const [preferredFits, setPreferredFits] = useState<string[]>(profile?.preferredFits || ['Relaxed']);
  const [comfortPreferences, setComfortPreferences] = useState<string[]>(profile?.comfortPreferences || ['Breathable Fabrics']);
  const [preferredBrands, setPreferredBrands] = useState((profile?.preferredBrands || []).join(', '));
  const [shoppingPreferences, setShoppingPreferences] = useState((profile?.shoppingPreferences || []).join(', '));

  const [photoConsent, setPhotoConsent] = useState(Boolean(profile?.photoConsent));
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoAnalysis, setPhotoAnalysis] = useState<PhotoProportionAnalysis | undefined>(profile?.photoAnalysis);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!photoConsent) {
      setError('Please confirm consent below before uploading a photograph for visual analysis.');
      return;
    }
    setError(null);
    setAnalyzingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.78);
      setPhotoPreview(dataUrl);
      const localResult = await analyzePhotoProportionsClient(dataUrl, true);
      try {
        const aiRes = await apiFetch<{ notes: string[] }>('/api/ai/photo-analysis', {
          method: 'POST',
          body: JSON.stringify({ imageDataUrl: dataUrl, mode: 'proportion', consentConfirmed: true }),
        });
        if (aiRes.notes && aiRes.notes.length > 0) {
          localResult.silhouetteNotes = aiRes.notes;
        }
      } catch {
        // Keep local proportion notes silently if cloud notes fail
      }
      setPhotoAnalysis(localResult);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process photograph.');
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handleFinish = async () => {
    if (!displayName.trim()) {
      setError('Please provide a preferred display name.');
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveProfile({
        displayName: displayName.trim(),
        onboardingCompleted: true,
        genderPreference: genderPreference.trim() || undefined,
        preferredStyles,
        dislikedStyles,
        preferredColors,
        clothingCategories,
        clothingSizes: {
          top: sizeTop.trim() || undefined,
          bottom: sizeBottom.trim() || undefined,
          footwear: sizeFootwear.trim() || undefined,
        },
        measurements: {
          heightCm: heightCm ? Number(heightCm) : undefined,
          chestCm: chestCm ? Number(chestCm) : undefined,
          waistCm: waistCm ? Number(waistCm) : undefined,
          hipCm: hipCm ? Number(hipCm) : undefined,
        },
        budgetMin: Number(budgetMin) || 0,
        budgetMax: Number(budgetMax) || 5000,
        currency: 'INR',
        preferredFits,
        comfortPreferences,
        preferredBrands: preferredBrands.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        shoppingPreferences: shoppingPreferences.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        photoConsent,
        photoAnalysis,
      });
      onComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] py-10 px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#6E5A44]">Personal Style Onboarding · Step {step} of 4</p>
            <h1 className="font-editorial text-3xl font-semibold text-[#141413]">Build Your Style Profile</h1>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            disabled={saving}
            className="text-xs font-medium text-[#5C5852] hover:text-[#141413] underline cursor-pointer"
          >
            Skip optional & finish
          </button>
        </div>

        {/* Step Progress */}
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${s <= step ? 'bg-[#141413]' : 'bg-[#E5E0D8]'}`}
            />
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Preferred Display Name *</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Gender / Section Preference (Optional)</label>
                  <select
                    value={genderPreference}
                    onChange={(e) => setGenderPreference(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  >
                    <option value="">Open / All Sections</option>
                    <option value="Womenswear">Womenswear</option>
                    <option value="Menswear">Menswear</option>
                    <option value="Gender-Neutral / Unisex">Gender-Neutral / Unisex</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Preferred Fashion Styles</label>
                <div className="flex flex-wrap gap-2">
                  {STYLE_OPTIONS.map((style) => (
                    <button
                      type="button"
                      key={style}
                      onClick={() => toggleItem(preferredStyles, setPreferredStyles, style)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        preferredStyles.includes(style)
                          ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                          : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9] hover:border-[#141413]'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Disliked Styles (Optional)</label>
                <div className="flex flex-wrap gap-2">
                  {STYLE_OPTIONS.map((style) => (
                    <button
                      type="button"
                      key={style}
                      onClick={() => toggleItem(dislikedStyles, setDislikedStyles, style)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        dislikedStyles.includes(style)
                          ? 'bg-[#991B1B] text-white border-[#991B1B]'
                          : 'bg-[#FAF9F6] text-[#5C5852] border-[#D9D3C9]'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Preferred Colors</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => toggleItem(preferredColors, setPreferredColors, c)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        preferredColors.includes(c)
                          ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                          : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Clothing Categories</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => toggleItem(clothingCategories, setClothingCategories, cat)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        clothingCategories.includes(cat)
                          ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                          : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Top Size (Optional)</label>
                  <input
                    type="text"
                    value={sizeTop}
                    onChange={(e) => setSizeTop(e.target.value)}
                    placeholder="e.g., M, XL, 40"
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Bottom Size (Optional)</label>
                  <input
                    type="text"
                    value={sizeBottom}
                    onChange={(e) => setSizeBottom(e.target.value)}
                    placeholder="e.g., 30, 34, L"
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Footwear Size (Optional)</label>
                  <input
                    type="text"
                    value={sizeFootwear}
                    onChange={(e) => setSizeFootwear(e.target.value)}
                    placeholder="e.g., UK 8"
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-medium text-[#3D3A36]">Optional Body Measurements (cm)</div>
                <p className="text-xs text-[#6B665E]">
                  Used purely to compare against supplied garment size charts when available. Every body size is styled with confidence.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="Height (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
                  <input type="number" value={chestCm} onChange={(e) => setChestCm(e.target.value)} placeholder="Chest (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
                  <input type="number" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} placeholder="Waist (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
                  <input type="number" value={hipCm} onChange={(e) => setHipCm(e.target.value)} placeholder="Hip (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Typical Minimum Budget (₹)</label>
                  <input
                    type="number"
                    value={budgetMin}
                    onChange={(e) => setBudgetMin(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Typical Maximum Budget (₹)</label>
                  <input
                    type="number"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Preferred Fits</label>
                <div className="flex flex-wrap gap-2">
                  {FIT_OPTIONS.map((f) => (
                    <button
                      type="button"
                      key={f}
                      onClick={() => toggleItem(preferredFits, setPreferredFits, f)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        preferredFits.includes(f)
                          ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                          : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Comfort Preferences</label>
                <div className="flex flex-wrap gap-2">
                  {COMFORT_OPTIONS.map((cp) => (
                    <button
                      type="button"
                      key={cp}
                      onClick={() => toggleItem(comfortPreferences, setComfortPreferences, cp)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        comfortPreferences.includes(cp)
                          ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                          : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
                      }`}
                    >
                      {cp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Preferred Brands (comma-separated, optional)</label>
                  <input
                    type="text"
                    value={preferredBrands}
                    onChange={(e) => setPreferredBrands(e.target.value)}
                    placeholder="e.g., Fabindia, Uniqlo, Zara"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#3D3A36]">Shopping Preferences (optional)</label>
                  <input
                    type="text"
                    value={shoppingPreferences}
                    onChange={(e) => setShoppingPreferences(e.target.value)}
                    placeholder="e.g., Natural fibers, Easy returns"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-[#141413]">Optional Photo Proportion Observations</h2>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  You may optionally upload a clear full-body photo for visual proportion & silhouette observations. Ordinary photographs cannot produce exact body measurements—lighting, camera angle, clothing drape, and pose all affect results.
                </p>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={(e) => setPhotoConsent(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-xs text-[#3D3A36] leading-relaxed">
                  <strong className="font-semibold">Explicit Consent:</strong> I consent to processing this uploaded photograph strictly for my styling profile. My photo is not saved permanently or used to train AI models.
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F3F1ED] border border-[#D9D3C9] rounded-lg text-xs font-medium cursor-pointer hover:bg-[#EAE5DC]">
                  <Camera className="w-4 h-4" />
                  <span>{analyzingPhoto ? 'Analyzing photo...' : 'Upload Optional Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={analyzingPhoto}
                    className="hidden"
                  />
                </label>
                {photoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreview(null);
                      setPhotoAnalysis(undefined);
                    }}
                    className="text-xs text-[#991B1B] underline cursor-pointer"
                  >
                    Discard photo preview
                  </button>
                )}
              </div>

              {photoPreview && photoAnalysis && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-3 border-t border-[#E5E0D8]">
                  <div className="rounded-lg overflow-hidden border border-[#E5E0D8] aspect-[3/4] bg-[#F3F1ED]">
                    <img src={photoPreview} alt="Uploaded preview" className="w-full h-full object-cover" />
                  </div>
                  <div className="sm:col-span-2 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#166534]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Visual Silhouette Summary (Editable)</span>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs text-[#5C5852]">Observed Balance</label>
                      <input
                        type="text"
                        value={photoAnalysis.shoulderToHipBalance}
                        onChange={(e) =>
                          setPhotoAnalysis({ ...photoAnalysis, shoulderToHipBalance: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                      />
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#3D3A36]">
                      {photoAnalysis.silhouetteNotes.map((n, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#6E5A44] mt-0.5 shrink-0" />
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-[#6B665E]">{photoAnalysis.disclaimer}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Navigation Controls */}
          <div className="pt-4 border-t border-[#E5E0D8] flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-4 py-2 text-xs font-medium border border-[#D9D3C9] rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(4, s + 1))}
                className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] cursor-pointer"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving Profile...' : 'Save & Open Dashboard'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
