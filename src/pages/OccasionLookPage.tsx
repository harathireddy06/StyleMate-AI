import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { OutfitCard } from '../components/OutfitCard';
import type { GeneratedOutfit, OutfitItemEntry } from '../types/stylemate';

const OCCASION_CARDS = [
  'College',
  'Office',
  'Interviews',
  'Parties',
  'Weddings',
  'Festivals',
  'Casual outings',
  'Travel',
  'Formal events',
  'Traditional occasions',
];

const WEATHER_OPTIONS = ['Mild / Clear', 'Warm / Humid', 'Cool / Evening Breeze', 'Rainy'];

export const OccasionLookPage: React.FC = () => {
  const { profile } = useAuth();
  const [occasion, setOccasion] = useState('Weddings');
  const [style, setStyle] = useState('Traditional');
  const [weather, setWeather] = useState('Mild / Clear');
  const [budget, setBudget] = useState('6500');
  const [outfits, setOutfits] = useState<GeneratedOutfit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectOccasion = (occ: string) => {
    setOccasion(occ);
    if (['Weddings', 'Festivals', 'Traditional occasions'].includes(occ)) {
      setStyle('Traditional');
      setBudget('6500');
    } else if (['Office', 'Interviews', 'Formal events'].includes(occ)) {
      setStyle('Formal');
      setBudget('5500');
    } else if (['Parties'].includes(occ)) {
      setStyle('Smart Casual');
      setBudget('4800');
    } else {
      setStyle('Casual');
      setBudget('3200');
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const isEthnic = ['Weddings', 'Festivals', 'Traditional occasions'].includes(occasion);
      const res = await apiFetch<{ outfits: GeneratedOutfit[] }>('/api/recommendations/outfits', {
        method: 'POST',
        body: JSON.stringify({
          occasion,
          style,
          weather,
          preferredCategory: isEthnic ? 'Ethnic Complete' : 'Complete Outfit',
          budget: Number(budget) || undefined,
          profile,
        }),
      });
      setOutfits(res.outfits);
      if (res.outfits.length === 0) {
        setError('No complete look matched that budget cap. Try increasing your budget.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not build occasion look.');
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
        <p className="text-xs font-medium text-[#6E5A44]">Feature 09 · Complete Occasion Styling</p>
        <h1 className="font-editorial text-3xl font-semibold">Occasion-Based Complete Look</h1>
        <p className="text-sm text-[#5C5852]">
          Pick an upcoming event to generate a head-to-toe outfit—including clothing, footwear, and accessories—with swap alternatives.
        </p>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#3D3A36]">Select Occasion</div>
          <div className="flex flex-wrap gap-2">
            {OCCASION_CARDS.map((occ) => (
              <button
                type="button"
                key={occ}
                onClick={() => handleSelectOccasion(occ)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  occasion === occ
                    ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                    : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9] hover:border-[#141413]'
                }`}
              >
                {occ}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Style</label>
            <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              <option value="Traditional">Traditional</option>
              <option value="Minimalist">Minimalist</option>
              <option value="Formal">Formal</option>
              <option value="Casual">Casual</option>
              <option value="Streetwear">Streetwear</option>
              <option value="Smart Casual">Smart Casual</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Weather</label>
            <select value={weather} onChange={(e) => setWeather(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {WEATHER_OPTIONS.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Budget Cap (₹)</label>
            <input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Curating Complete Look...' : `Create ${occasion} Look`}
          </button>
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
              sourceFeature={`Occasion Look (${occasion})`}
              onReplaceItem={handleReplaceItem}
            />
          ))}
        </div>
      )}
    </div>
  );
};
