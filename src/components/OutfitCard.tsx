import React, { useState } from 'react';
import { Bookmark, Check, ExternalLink, RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { GeneratedOutfit, OutfitItemEntry } from '../types/stylemate';
import { GarmentVisual } from './GarmentVisual';
import { apiFetch } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';

interface OutfitCardProps {
  outfit: GeneratedOutfit;
  sourceFeature: string;
  onReplaceItem?: (outfitId: string, itemIndex: number, replacement: OutfitItemEntry) => void;
  onDislikeItem?: (productId: string) => void;
}

function categoryFallbackSilhouette(cat: OutfitItemEntry['category']): string {
  if (cat === 'Bottom') return 'trousers';
  if (cat === 'Footwear') return 'loafer';
  if (cat === 'Outerwear') return 'jacket';
  if (cat === 'Dress / Ethnic') return 'dress';
  if (cat === 'Accessory') return 'bag';
  return 'shirt';
}

export const OutfitCard: React.FC<OutfitCardProps> = ({
  outfit,
  sourceFeature,
  onReplaceItem,
  onDislikeItem,
}) => {
  const { profile, saveOutfit, submitFeedback } = useAuth();
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [liked, setLiked] = useState<'like' | 'dislike' | null>(null);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [alternatives, setAlternatives] = useState<OutfitItemEntry[]>([]);
  const [loadingAlt, setLoadingAlt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const id = await saveOutfit({
        title: outfit.title,
        occasion: outfit.occasion,
        style: outfit.style,
        sourceFeature,
        items: outfit.items,
        totalCost: outfit.totalCost,
        compatibilityScore: outfit.compatibilityScore,
        explanation: outfit.explanation,
        rating: liked || 'neutral',
      });
      setSavedId(id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save outfit.');
    } finally {
      setSaving(false);
    }
  };

  const handleFeedback = async (sentiment: 'like' | 'dislike') => {
    setLiked(sentiment);
    try {
      await submitFeedback('outfit', outfit.id, sentiment, `${outfit.occasion} / ${outfit.style}`);
      if (sentiment === 'dislike' && onDislikeItem && outfit.items[0]) {
        onDislikeItem(outfit.items[0].productId);
      }
    } catch {
      // Non-blocking feedback logging
    }
  };

  const handleOpenReplace = async (index: number) => {
    if (replacingIndex === index) {
      setReplacingIndex(null);
      return;
    }
    const item = outfit.items[index];
    if (item.isFromWardrobe) return;
    setReplacingIndex(index);
    setLoadingAlt(true);
    setError(null);
    try {
      const remainingHeadroom =
        typeof outfit.budgetLimit === 'number'
          ? outfit.budgetLimit - (outfit.totalCost - item.price)
          : undefined;
      const res = await apiFetch<{ alternatives: OutfitItemEntry[] }>('/api/recommendations/alternatives', {
        method: 'POST',
        body: JSON.stringify({
          category: item.category,
          excludeIds: outfit.items.map((i) => i.productId),
          occasion: outfit.occasion,
          style: outfit.style,
          maxPrice: remainingHeadroom,
          profile,
        }),
      });
      setAlternatives(res.alternatives);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load replacement options.');
    } finally {
      setLoadingAlt(false);
    }
  };

  return (
    <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E0D8]">
        <div>
          <div className="text-xs text-[#6E5A44]">
            {outfit.occasion} · {outfit.style}
            {outfit.isDemoData ? ' · Sample Catalogue Data' : ' · Personal Wardrobe'}
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#141413] mt-0.5">{outfit.title}</h3>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-[11px] text-[#6B665E]">Compatibility</div>
            <div className="text-lg font-semibold font-mono-num text-[#141413]">
              {outfit.compatibilityScore}/100
            </div>
          </div>
          <div className="h-8 w-px bg-[#E5E0D8]" />
          <div className="text-right">
            <div className="text-[11px] text-[#6B665E]">Total Cost</div>
            <div className="text-lg font-semibold font-mono-num text-[#141413]">
              {outfit.totalCost === 0 ? '₹0 (Owned)' : `₹${outfit.totalCost.toLocaleString('en-IN')}`}
            </div>
            {typeof outfit.remainingBudget === 'number' && (
              <div className="text-[11px] font-mono-num text-[#166534]">
                ₹{outfit.remainingBudget.toLocaleString('en-IN')} remaining
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
      )}

      {/* Items Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {outfit.items.map((item, idx) => (
          <div key={`${item.productId}-${idx}`} className="border border-[#E5E0D8] rounded-lg overflow-hidden flex flex-col justify-between bg-[#FAF9F6] group">
            <div>
              <GarmentVisual
                imageUrl={item.imageUrl}
                svgSilhouette={item.svgSilhouette || categoryFallbackSilhouette(item.category)}
                name={item.name}
                colors={item.colors}
                className="w-full h-40"
              />
              <div className="p-3.5 space-y-1">
                <div className="text-[11px] text-[#6B665E]">
                  {item.category} · {item.compatibilityScore}/100 match
                </div>
                <div className="text-sm font-semibold text-[#141413] line-clamp-2">{item.name}</div>
                <div className="text-xs text-[#5C5852]">
                  {item.brand} · {item.storeName}
                </div>
              </div>
            </div>

            <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E5E0D8]/70 flex items-center justify-between gap-2">
              <span className="text-xs font-mono-num font-semibold text-[#141413]">
                {item.isFromWardrobe ? 'Owned' : `₹${item.price.toLocaleString('en-IN')}`}
              </span>
              <div className="flex items-center gap-2">
                {!item.isFromWardrobe && onReplaceItem && (
                  <button
                    type="button"
                    onClick={() => handleOpenReplace(idx)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C5852] hover:text-[#141413] cursor-pointer"
                    title="Replace this item"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Swap</span>
                  </button>
                )}
                {item.productUrl && (
                  <a
                    href={item.productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E5A44] hover:text-[#141413]"
                  >
                    <span>Shop</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Item Replacement Drawer */}
      {replacingIndex !== null && onReplaceItem && (
        <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#D9D3C9] space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-[#141413]">
              Replacement alternatives for {outfit.items[replacingIndex]?.category}
            </div>
            <button
              type="button"
              onClick={() => setReplacingIndex(null)}
              className="text-xs text-[#5C5852] hover:text-[#141413] cursor-pointer"
            >
              Close
            </button>
          </div>
          {loadingAlt ? (
            <div className="text-xs text-[#5C5852]">Finding compatible alternatives...</div>
          ) : alternatives.length === 0 ? (
            <div className="text-xs text-[#5C5852]">
              No alternative items found within your remaining budget for this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {alternatives.map((alt) => (
                <button
                  type="button"
                  key={alt.productId}
                  onClick={() => {
                    onReplaceItem(outfit.id, replacingIndex, alt);
                    setReplacingIndex(null);
                  }}
                  className="p-3 bg-white border border-[#E5E0D8] rounded-lg text-left hover:border-[#141413] transition-colors space-y-1 cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[#141413] truncate">{alt.name}</div>
                  <div className="text-[11px] text-[#5C5852]">
                    ₹{alt.price.toLocaleString('en-IN')} · {alt.compatibilityScore}/100
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Styling Explanation & Actions */}
      <div className="pt-2 space-y-3">
        <p className="text-sm text-[#3D3A36] leading-relaxed">{outfit.explanation}</p>
        {outfit.colorHarmonyNote && (
          <p className="text-xs text-[#5C5852]">{outfit.colorHarmonyNote}</p>
        )}

        <div className="pt-3 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleFeedback('like')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                liked === 'like'
                  ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                  : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Like</span>
            </button>
            <button
              type="button"
              onClick={() => handleFeedback('dislike')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                liked === 'dislike'
                  ? 'bg-[#991B1B] text-white border-[#991B1B]'
                  : 'bg-[#FAF9F6] text-[#3D3A36] border-[#D9D3C9]'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Dislike</span>
            </button>
          </div>

          <button
            type="button"
            disabled={saving || Boolean(savedId)}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
          >
            {savedId ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span>{savedId ? 'Saved to Profile' : saving ? 'Saving...' : 'Save Outfit'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
