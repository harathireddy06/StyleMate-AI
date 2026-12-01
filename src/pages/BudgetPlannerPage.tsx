import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { OutfitCard } from '../components/OutfitCard';
import type { GarmentCategory, GeneratedOutfit, OutfitItemEntry } from '../types/stylemate';

export const BudgetPlannerPage: React.FC = () => {
  const { profile } = useAuth();
  const [budget, setBudget] = useState('2500');
  const [preferredCategory, setPreferredCategory] = useState<'Complete Outfit' | 'Ethnic Complete' | GarmentCategory>('Complete Outfit');
  const [occasion, setOccasion] = useState('College');
  const [style, setStyle] = useState('Casual');
  const [colors, setColors] = useState('White, Indigo, Sage');
  const [outfits, setOutfits] = useState<GeneratedOutfit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePlan = async () => {
    const numericBudget = Number(budget);
    if (!numericBudget || numericBudget < 400) {
      setError('Please enter a budget of at least ₹400.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ outfits: GeneratedOutfit[] }>('/api/recommendations/outfits', {
        method: 'POST',
        body: JSON.stringify({
          budget: numericBudget,
          preferredCategory,
          occasion,
          style,
          colors: colors.split(',').map((s) => s.trim()).filter(Boolean),
          profile,
        }),
      });
      setOutfits(res.outfits);
      if (res.outfits.length === 0) {
        setError(`No complete combination fits under ₹${numericBudget.toLocaleString('en-IN')} right now. Try raising the budget slightly.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to plan budget outfit.');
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
        return {
          ...o,
          items: nextItems,
          totalCost,
          remainingBudget: typeof o.budgetLimit === 'number' ? Math.max(0, o.budgetLimit - totalCost) : undefined,
        };
      })
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 08 · Strict Budget Enforcement</p>
        <h1 className="font-editorial text-3xl font-semibold">Budget-Based Outfit Planner</h1>
        <p className="text-sm text-[#5C5852]">
          Enter your maximum spending limit to build complete outfits that never exceed your budget. Prices shown below come from Sample Catalogue demonstration data.
        </p>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Total Budget (₹) *</label>
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Category</label>
            <select
              value={preferredCategory}
              onChange={(e) => setPreferredCategory(e.target.value as 'Complete Outfit' | 'Ethnic Complete' | GarmentCategory)}
              className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
            >
              <option value="Complete Outfit">Complete Outfit</option>
              <option value="Ethnic Complete">Ethnic Complete</option>
              <option value="Dress / Ethnic">Dress / Ethnic Focus</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Occasion</label>
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              <option value="College">College</option>
              <option value="Casual outings">Casual outings</option>
              <option value="Office">Office</option>
              <option value="Travel">Travel</option>
              <option value="Parties">Parties</option>
              <option value="Festivals">Festivals</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Style</label>
            <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              <option value="Casual">Casual</option>
              <option value="Minimalist">Minimalist</option>
              <option value="Smart Casual">Smart Casual</option>
              <option value="Streetwear">Streetwear</option>
              <option value="Traditional">Traditional</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Color Preferences</label>
            <input type="text" value={colors} onChange={(e) => setColors(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handlePlan}
          className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Planning Within Budget...' : 'Build Outfits Within Budget'}
        </button>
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
              sourceFeature="Budget-Based Outfit Planner"
              onReplaceItem={handleReplaceItem}
            />
          ))}
        </div>
      )}
    </div>
  );
};
