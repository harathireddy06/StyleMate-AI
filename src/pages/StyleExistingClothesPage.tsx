import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { GarmentVisual } from '../components/GarmentVisual';
import { OutfitCard } from '../components/OutfitCard';
import type { AppPage, GarmentCategory, GeneratedOutfit } from '../types/stylemate';

interface StyleExistingClothesPageProps {
  onNavigate: (page: AppPage) => void;
}

const OCCASIONS = ['College', 'Office', 'Casual outings', 'Parties', 'Weddings', 'Festivals', 'Travel', 'Formal events'];
const STYLES = ['Casual', 'Minimalist', 'Formal', 'Traditional', 'Streetwear', 'Smart Casual'];
const COMFORT_OPTIONS = ['Any Comfort', 'Breathable / Light', 'Relaxed / Loose', 'Structured / Tailored', 'Warm / Cozy'];
const QUICK_COLORS = ['Black', 'White', 'Cream', 'Navy', 'Beige', 'Sage', 'Maroon', 'Gold'];

function categoryFallbackSilhouette(cat: GarmentCategory): string {
  if (cat === 'Bottom') return 'trousers';
  if (cat === 'Footwear') return 'loafer';
  if (cat === 'Outerwear') return 'jacket';
  if (cat === 'Dress / Ethnic') return 'dress';
  if (cat === 'Accessory') return 'bag';
  return 'shirt';
}

export const StyleExistingClothesPage: React.FC<StyleExistingClothesPageProps> = ({ onNavigate }) => {
  const { wardrobe, profile } = useAuth();
  const [occasion, setOccasion] = useState('College');
  const [style, setStyle] = useState('Casual');
  const [weather, setWeather] = useState('Mild / Clear');
  const [comfortPreference, setComfortPreference] = useState('Any Comfort');
  const [colorInput, setColorInput] = useState('');
  const [includeIds, setIncludeIds] = useState<string[]>([]);
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [outfits, setOutfits] = useState<GeneratedOutfit[]>([]);
  const [missingNotice, setMissingNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleInclude = (id: string) => {
    setExcludeIds((prev) => prev.filter((x) => x !== id));
    setIncludeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleExclude = (id: string) => {
    setIncludeIds((prev) => prev.filter((x) => x !== id));
    setExcludeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleQuickColor = (color: string) => {
    const existing = colorInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const exists = existing.some((c) => c.toLowerCase() === color.toLowerCase());
    const next = exists
      ? existing.filter((c) => c.toLowerCase() !== color.toLowerCase())
      : [...existing, color];
    setColorInput(next.join(', '));
  };

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setMissingNotice(null);
    try {
      const preferredColors = colorInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await apiFetch<{
        outfits: GeneratedOutfit[];
        noMatchMessage?: string;
        missingCategoryNotice?: string;
      }>('/api/recommendations/wardrobe-outfits', {
        method: 'POST',
        body: JSON.stringify({
          wardrobe,
          occasion,
          style,
          preferredColors,
          weather,
          comfortPreference: comfortPreference === 'Any Comfort' ? undefined : comfortPreference,
          includeIds,
          excludeIds,
          profile,
        }),
      });
      setOutfits(res.outfits);
      if (res.missingCategoryNotice) {
        setMissingNotice(res.missingCategoryNotice);
      }
      if (res.outfits.length === 0) {
        setError(
          res.noMatchMessage ||
            'No suitable outfit found in your wardrobe for this occasion and style. Try changing your requirements or adding more clothes to your wardrobe.'
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to style wardrobe items.');
    } finally {
      setLoading(false);
    }
  };

  const activeColorSet = new Set(
    colorInput
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
  );

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 04 · Zero-Purchase Closet Styling</p>
        <h1 className="font-editorial text-3xl font-semibold">Style My Existing Clothes</h1>
        <p className="text-sm text-[#5C5852]">
          Create cohesive outfits exclusively from suitable items saved in your Digital Wardrobe—no new shopping required.
        </p>
      </div>

      {wardrobe.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-8 space-y-4">
          <h2 className="text-base font-semibold">Add items to your Digital Wardrobe first</h2>
          <p className="text-sm text-[#5C5852]">
            Save garments you already own (tops, bottoms, ethnic wear, and footwear) so StyleMate AI can build combinations from your real closet.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('digital-wardrobe')}
            className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
          >
            Go to Digital Wardrobe
          </button>
        </div>
      ) : (
        <>
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#3D3A36]">Occasion</label>
                <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                  {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#3D3A36]">Target Style</label>
                <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                  {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#3D3A36]">Weather</label>
                <select value={weather} onChange={(e) => setWeather(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                  <option value="Mild / Clear">Mild / Clear</option>
                  <option value="Warm / Humid">Warm / Humid</option>
                  <option value="Cool / Breezy">Cool / Breezy</option>
                  <option value="Rainy / Monsoon">Rainy / Monsoon</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#3D3A36]">Comfort Preference</label>
                <select value={comfortPreference} onChange={(e) => setComfortPreference(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                  {COMFORT_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#3D3A36]">Preferred Colours (optional)</label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COLORS.map((color) => {
                    const active = activeColorSet.has(color.toLowerCase());
                    return (
                      <button
                        type="button"
                        key={color}
                        onClick={() => toggleQuickColor(color)}
                        className={`px-2.5 py-0.5 text-[11px] rounded border cursor-pointer ${
                          active
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
                        }`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                type="text"
                value={colorInput}
                onChange={(e) => setColorInput(e.target.value)}
                placeholder="e.g., Black, Cream, Sage (leave blank to evaluate all wardrobe colours)"
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#3D3A36]">
                Choose pieces to Include or Exclude ({wardrobe.length} items in closet)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {wardrobe.map((item) => {
                  const isInc = includeIds.includes(item.id);
                  const isExc = excludeIds.includes(item.id);
                  return (
                    <div key={item.id} className="p-2.5 rounded-lg border border-[#E5E0D8] bg-[#FAF9F6] flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GarmentVisual
                          imageUrl={item.imageUrl}
                          svgSilhouette={categoryFallbackSilhouette(item.category)}
                          name={item.name}
                          colors={item.colors}
                          className="w-11 h-11 rounded-md border border-[#E5E0D8] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{item.name}</div>
                          <div className="text-[11px] text-[#5C5852] truncate">
                            {item.category} · {item.style} · {item.colors.join(', ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleInclude(item.id)}
                          className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                            isInc ? 'bg-[#141413] text-white border-[#141413]' : 'bg-white text-[#3D3A36] border-[#D9D3C9]'
                          }`}
                        >
                          Include
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExclude(item.id)}
                          className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                            isExc ? 'bg-[#991B1B] text-white border-[#991B1B]' : 'bg-white text-[#3D3A36] border-[#D9D3C9]'
                          }`}
                        >
                          Exclude
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGenerate}
              className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Analyzing Your Wardrobe...' : 'Generate Outfits from My Closet'}
            </button>
          </div>

          {missingNotice && (
            <div className="p-4 rounded-xl bg-[#FEF9EE] border border-[#EAD49A] text-sm text-[#7A5912] flex items-start gap-2.5">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{missingNotice}</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-sm text-[#991B1B]">{error}</div>
          )}

          {outfits.length > 0 && (
            <div className="space-y-6">
              {outfits.map((outfit) => (
                <OutfitCard key={outfit.id} outfit={outfit} sourceFeature="Style My Existing Clothes" />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
