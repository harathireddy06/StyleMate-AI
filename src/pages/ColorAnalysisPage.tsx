import React, { useState } from 'react';
import { Camera, Check, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { analyzeImageColorProfile, compressImageToDataUrl } from '../lib/imageUtils';
import type { ColorProfile } from '../types/stylemate';

const COLOR_CHIPS: Array<{ name: string; hex: string }> = [
  { name: 'Cream', hex: '#F3EAD8' },
  { name: 'Ivory', hex: '#F5F0E1' },
  { name: 'Oatmeal', hex: '#D6C8B4' },
  { name: 'Sand', hex: '#C9B99F' },
  { name: 'Black', hex: '#141413' },
  { name: 'Charcoal', hex: '#36393D' },
  { name: 'Navy', hex: '#1F2D46' },
  { name: 'Indigo', hex: '#2E4369' },
  { name: 'Emerald', hex: '#1E5B45' },
  { name: 'Forest Green', hex: '#244A39' },
  { name: 'Sage', hex: '#8FA08B' },
  { name: 'Olive', hex: '#68734A' },
  { name: 'Burgundy', hex: '#6E2634' },
  { name: 'Espresso', hex: '#3E2723' },
  { name: 'Tan', hex: '#C18B5B' },
  { name: 'Grey', hex: '#8C9096' },
  { name: 'White', hex: '#F7F6F2' },
  { name: 'Gold', hex: '#C49A45' },
];

export const ColorAnalysisPage: React.FC = () => {
  const { profile, saveProfile } = useAuth();
  const [consent, setConsent] = useState(Boolean(profile?.photoConsent));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [colorProfile, setColorProfile] = useState<ColorProfile>(
    profile?.colorProfile || {
      season: 'Neutral Balanced',
      undertone: 'Neutral',
      contrast: 'Medium',
      bestColors: ['Ivory', 'Charcoal', 'Navy', 'Sage'],
      accentColors: ['Emerald', 'Burgundy'],
      avoidColors: [],
      lightingNote:
        'You can upload a natural-light photo for automated pixel color sampling or manually choose your preferred palette below.',
    }
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!consent) {
      setError('Please confirm consent below before analyzing a photograph.');
      return;
    }
    setError(null);
    setSavedNotice(false);
    setAnalyzing(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.8);
      setPreviewUrl(dataUrl);
      const cvProfile = await analyzeImageColorProfile(dataUrl);
      try {
        const aiNotes = await apiFetch<{ notes: string[]; undertoneHint?: ColorProfile['undertone'] }>(
          '/api/ai/photo-analysis',
          {
            method: 'POST',
            body: JSON.stringify({ imageDataUrl: dataUrl, mode: 'color', consentConfirmed: true }),
          }
        );
        if (aiNotes.undertoneHint) {
          cvProfile.undertone = aiNotes.undertoneHint;
        }
        if (aiNotes.notes?.length) {
          cvProfile.lightingNote = `${cvProfile.lightingNote} ${aiNotes.notes[0]}`;
        }
      } catch {
        // Keep local CV pixel output cleanly
      }
      setColorProfile(cvProfile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to analyze photo.');
    } finally {
      setAnalyzing(false);
    }
  };

  const togglePaletteColor = (name: string) => {
    setSavedNotice(false);
    const exists = colorProfile.bestColors.includes(name);
    setColorProfile({
      ...colorProfile,
      isManualOverride: true,
      bestColors: exists
        ? colorProfile.bestColors.filter((c) => c !== name)
        : [...colorProfile.bestColors, name].slice(0, 12),
    });
  };

  const handleSavePalette = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveProfile({
        colorProfile,
        preferredColors: colorProfile.bestColors,
        photoConsent: consent,
      });
      setSavedNotice(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save color palette.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 06 · Computer Vision Color Analysis</p>
        <h1 className="font-editorial text-3xl font-semibold">Personal Color Analysis</h1>
        <p className="text-sm text-[#5C5852]">
          Explore tones that harmonize with your wardrobe. Camera white balance, indoor lighting, and makeup affect automated readings—adjust your palette manually anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#141413]">
              <Sun className="w-4 h-4 text-[#6E5A44]" />
              <span>Suitable Lighting Instructions</span>
            </div>
            <ul className="text-xs text-[#5C5852] space-y-1">
              <li>1. Stand facing soft indirect daylight near a window.</li>
              <li>2. Avoid strong yellow indoor bulbs or tinted filters.</li>
              <li>3. Wear a neutral top if possible for clearer color balance.</li>
            </ul>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#3D3A36] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I consent to client-side pixel color analysis (and optional AI lighting notes). Photos are not stored permanently.
            </span>
          </label>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer hover:bg-[#2C2A28]">
            <Camera className="w-4 h-4" />
            <span>{analyzing ? 'Analyzing Photo Colors...' : 'Upload Optional Photograph'}</span>
            <input type="file" accept="image/*" onChange={handlePhotoUpload} disabled={analyzing} className="hidden" />
          </label>

          {previewUrl && (
            <div className="space-y-2">
              <div className="aspect-[4/3] rounded-lg overflow-hidden border border-[#E5E0D8] bg-[#F3F1ED]">
                <img src={previewUrl} alt="Color analysis preview" className="w-full h-full object-cover" />
              </div>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-xs text-[#991B1B] underline cursor-pointer"
              >
                Remove preview photo
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Suggested Season</label>
              <select
                value={colorProfile.season}
                onChange={(e) => setColorProfile({ ...colorProfile, season: e.target.value, isManualOverride: true })}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="Warm Autumn">Warm Autumn</option>
                <option value="Warm Spring">Warm Spring</option>
                <option value="Cool Winter">Cool Winter</option>
                <option value="Soft Summer">Soft Summer</option>
                <option value="Neutral Balanced">Neutral Balanced</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Undertone Estimate</label>
              <select
                value={colorProfile.undertone}
                onChange={(e) =>
                  setColorProfile({
                    ...colorProfile,
                    undertone: e.target.value as ColorProfile['undertone'],
                    isManualOverride: true,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="Warm">Warm</option>
                <option value="Cool">Cool</option>
                <option value="Neutral">Neutral</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Contrast Level</label>
              <select
                value={colorProfile.contrast}
                onChange={(e) =>
                  setColorProfile({
                    ...colorProfile,
                    contrast: e.target.value as ColorProfile['contrast'],
                    isManualOverride: true,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Soft">Soft</option>
              </select>
            </div>
          </div>

          <p className="text-xs text-[#5C5852] leading-relaxed bg-[#FAF9F6] p-3.5 rounded-lg border border-[#E5E0D8]">
            {colorProfile.lightingNote}
          </p>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#141413]">
              Select & Customize Your Best Clothing Palette ({colorProfile.bestColors.length} selected)
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {COLOR_CHIPS.map((chip) => {
                const active = colorProfile.bestColors.includes(chip.name);
                return (
                  <button
                    type="button"
                    key={chip.name}
                    onClick={() => togglePaletteColor(chip.name)}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active ? 'border-[#141413] bg-[#FAF9F6]' : 'border-[#E5E0D8] bg-white'
                    }`}
                  >
                    <div
                      className="w-full h-7 rounded border border-[#141413]/15 mb-1.5 flex items-center justify-center"
                      style={{ backgroundColor: chip.hex }}
                    >
                      {active && (
                        <Check
                          className={`w-3.5 h-3.5 ${
                            ['Cream', 'Ivory', 'White', 'Oatmeal', 'Sand'].includes(chip.name)
                              ? 'text-[#141413]'
                              : 'text-white'
                          }`}
                        />
                      )}
                    </div>
                    <div className="text-[11px] font-medium truncate">{chip.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[#5C5852]">
              Complementary accents: {colorProfile.accentColors.join(', ') || 'Emerald, Gold'}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePalette}
              className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : savedNotice ? 'Palette Saved' : 'Save Color Palette'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
