import React, { useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { OutfitCard } from '../components/OutfitCard';
import type { GarmentCategory, GeneratedOutfit, OutfitItemEntry } from '../types/stylemate';

const OCCASIONS = ['College', 'Office', 'Interviews', 'Casual outings', 'Parties', 'Weddings', 'Festivals', 'Travel', 'Formal events'];
const STYLES = ['Minimalist', 'Casual', 'Formal', 'Traditional', 'Streetwear', 'Smart Casual'];
const WEATHER_OPTIONS = ['Mild / Clear', 'Warm / Humid', 'Cool / Evening Breeze', 'Rainy'];

export const OutfitGeneratorPage: React.FC = () => {
  const { profile, savedOutfits, deleteSavedOutfit } = useAuth();
  const [occasion, setOccasion] = useState('Office');
  const [preferredCategory, setPreferredCategory] = useState<'Complete Outfit' | 'Ethnic Complete' | GarmentCategory>('Complete Outfit');
  const [style, setStyle] = useState(profile?.preferredStyles?.[0] || 'Minimalist');
  const [colorsText, setColorsText] = useState((profile?.preferredColors || ['Cream', 'Black']).join(', '));
  const [budget, setBudget] = useState(String(profile?.budgetMax ?? 5000));
  const [fitPreference, setFitPreference] = useState(profile?.preferredFits?.[0] || 'Relaxed');
  const [comfortPreference, setComfortPreference] = useState(profile?.comfortPreferences?.[0] || 'Breathable');
  const [weather, setWeather] = useState('Mild / Clear');
  const [requirements, setRequirements] = useState('');

  const [outfits, setOutfits] = useState<GeneratedOutfit[]>([]);
  const [dislikedIds, setDislikedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (extraDisliked?: string[]) => {
    setLoading(true);
    setError(null);
    try {
      const colors = colorsText.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await apiFetch<{ outfits: GeneratedOutfit[] }>('/api/recommendations/outfits', {
        method: 'POST',
        body: JSON.stringify({
          occasion,
          preferredCategory,
          style,
          colors,
          budget: Number(budget) || undefined,
          fitPreference,
          comfortPreference,
          weather,
          requirements,
          profile,
          dislikedProductIds: extraDisliked || dislikedIds,
        }),
      });
      setOutfits(res.outfits);
      if (res.outfits.length === 0) {
        setError('No complete outfit matched that strict budget. Try increasing your budget slightly.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate outfits.');
    } finally {
      setLoading(false);
    }
  };

  const handleReplaceItem = (outfitId: string, itemIdx: number, replacement: OutfitItemEntry) => {
    setOutfits((prev) =>
      prev.map((o) => {
        if (o.id !== outfitId) return o;
        const nextItems = [...o.items];
        nextItems[itemIdx] = replacement;
        const totalCost = nextItems.reduce((sum, i) => sum + i.price, 0);
        const avgScore = Math.round(nextItems.reduce((sum, i) => sum + i.compatibilityScore, 0) / nextItems.length);
        return {
          ...o,
          items: nextItems,
          totalCost,
          remainingBudget: typeof o.budgetLimit === 'number' ? Math.max(0, o.budgetLimit - totalCost) : undefined,
          compatibilityScore: avgScore,
        };
      })
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 01 · Central Recommendation Engine</p>
        <h1 className="font-editorial text-3xl font-semibold">AI Outfit Generator</h1>
        <p className="text-sm text-[#5C5852]">
          Select your occasion, style, colors, weather, and budget to compose complete outfits with transparent compatibility scores.
        </p>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Occasion</label>
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Outfit Format</label>
            <select
              value={preferredCategory}
              onChange={(e) => setPreferredCategory(e.target.value as 'Complete Outfit' | 'Ethnic Complete' | GarmentCategory)}
              className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
            >
              <option value="Complete Outfit">Complete Western / Fusion Look</option>
              <option value="Ethnic Complete">Complete Ethnic Look</option>
              <option value="Dress / Ethnic">Dress / One-Piece Focus</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Style</label>
            <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Total Budget Cap (₹)</label>
            <input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Colors</label>
            <input type="text" value={colorsText} onChange={(e) => setColorsText(e.target.value)} placeholder="Cream, Navy, Charcoal" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Fit Preference</label>
            <input type="text" value={fitPreference} onChange={(e) => setFitPreference(e.target.value)} placeholder="Relaxed, Tailored" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Comfort Preference</label>
            <input type="text" value={comfortPreference} onChange={(e) => setComfortPreference(e.target.value)} placeholder="Breathable, Stretch" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Weather</label>
            <select value={weather} onChange={(e) => setWeather(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {WEATHER_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <input
            type="text"
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder="Optional notes (e.g., easy walking footwear, breathable cotton)"
            className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
          />
          <div className="flex items-center gap-3 shrink-0">
            {outfits.length > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleGenerate()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#F3F1ED] border border-[#D9D3C9] text-xs font-medium rounded-lg hover:bg-[#EAE5DC] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => handleGenerate()}
              className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Composing Outfits...' : 'Generate Outfits'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-sm text-[#991B1B]">{error}</div>
      )}

      {outfits.length > 0 && (
        <div className="space-y-6">
          {outfits.map((outfit) => (
            <OutfitCard
              key={outfit.id}
              outfit={outfit}
              sourceFeature="AI Outfit Generator"
              onReplaceItem={handleReplaceItem}
              onDislikeItem={(pid) => {
                const next = [...dislikedIds, pid];
                setDislikedIds(next);
              }}
            />
          ))}
        </div>
      )}

      {/* Saved Outfits List */}
      <div className="pt-4 border-t border-[#E5E0D8] space-y-4">
        <h2 className="font-editorial text-2xl font-semibold">Saved Outfits ({savedOutfits.length})</h2>
        {savedOutfits.length === 0 ? (
          <p className="text-sm text-[#5C5852]">Outfits you save will remain stored to your account across sessions.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedOutfits.map((saved) => (
              <div key={saved.id} className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs text-[#6E5A44]">
                    {saved.occasion} · {saved.sourceFeature || 'Saved Look'}
                  </div>
                  <div className="text-base font-semibold text-[#141413]">{saved.title}</div>
                  <div className="text-xs text-[#5C5852]">
                    {saved.items.map((i) => i.name).join(' + ')}
                  </div>
                  <div className="text-xs font-mono-num text-[#141413] pt-1">
                    Total: ₹{saved.totalCost.toLocaleString('en-IN')} · Score: {saved.compatibilityScore}/100
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteSavedOutfit(saved.id)}
                  className="p-2 text-[#6B665E] hover:text-[#991B1B] cursor-pointer"
                  aria-label="Delete saved outfit"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
