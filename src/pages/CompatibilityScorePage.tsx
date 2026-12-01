import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Lightbulb, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { GarmentVisual } from '../components/GarmentVisual';
import type { CatalogProduct, CompatibilityBreakdown, GarmentCategory } from '../types/stylemate';

const OCCASIONS = ['Office', 'College', 'Interviews', 'Casual outings', 'Parties', 'Weddings', 'Festivals', 'Travel', 'Formal events'];
const STYLES = ['Minimalist', 'Casual', 'Formal', 'Traditional', 'Streetwear', 'Smart Casual'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Dress / Ethnic', 'Outerwear', 'Footwear', 'Accessory'];

function categoryToSilhouette(cat: GarmentCategory): string {
  if (cat === 'Bottom') return 'trousers';
  if (cat === 'Footwear') return 'loafer';
  if (cat === 'Outerwear') return 'jacket';
  if (cat === 'Dress / Ethnic') return 'dress';
  if (cat === 'Accessory') return 'bag';
  return 'shirt';
}

interface ComboSelectionItem {
  key: string;
  source: 'wardrobe' | 'catalog';
  label: string;
  category: GarmentCategory;
  productId?: string;
  wardrobeItem?: Record<string, unknown>;
}

export const CompatibilityScorePage: React.FC = () => {
  const { profile, wardrobe } = useAuth();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [mode, setMode] = useState<'catalog' | 'wardrobe' | 'custom' | 'outfit'>('catalog');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedWardrobeId, setSelectedWardrobeId] = useState('');
  const [occasion, setOccasion] = useState('Office');
  const [style, setStyle] = useState(profile?.preferredStyles?.[0] || 'Minimalist');
  const [preferredColorsInput, setPreferredColorsInput] = useState((profile?.preferredColors || []).join(', '));
  const [weather, setWeather] = useState('Mild / Clear');
  const [budgetMax, setBudgetMax] = useState(String(profile?.budgetMax ?? 4000));

  // Custom garment state (no fake default [occasion] injection!)
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<GarmentCategory>('Top');
  const [customStyle, setCustomStyle] = useState('Casual');
  const [customColors, setCustomColors] = useState('Black, Cream');
  const [customPrice, setCustomPrice] = useState('1800');
  const [customFit, setCustomFit] = useState('');
  const [customOccasions, setCustomOccasions] = useState('');

  // Outfit Combination mode state
  const [comboItems, setComboItems] = useState<ComboSelectionItem[]>([]);
  const [comboPickType, setComboPickType] = useState<'catalog' | 'wardrobe'>('catalog');
  const [comboPickId, setComboPickId] = useState('');

  const [result, setResult] = useState<{ productName: string; breakdown: CompatibilityBreakdown } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ products: CatalogProduct[] }>('/api/products')
      .then((res) => {
        setProducts(res.products);
        if (res.products[0]) {
          setSelectedProductId(res.products[0].id);
          setComboPickId(res.products[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedWardrobeId && wardrobe[0]) {
      setSelectedWardrobeId(wardrobe[0].id);
    }
  }, [wardrobe, selectedWardrobeId]);

  const selectedCatalogProduct = products.find((p) => p.id === selectedProductId);
  const selectedWardrobeItem = wardrobe.find((w) => w.id === selectedWardrobeId);

  const handleAddToCombo = () => {
    if (comboPickType === 'catalog') {
      const prod = products.find((p) => p.id === (comboPickId || selectedProductId));
      if (!prod) return;
      const key = `cat:${prod.id}`;
      if (comboItems.some((c) => c.key === key)) return;
      setComboItems((prev) => [
        ...prev,
        {
          key,
          source: 'catalog',
          label: `${prod.name} (${prod.category})`,
          category: prod.category,
          productId: prod.id,
        },
      ]);
    } else {
      const item = wardrobe.find((w) => w.id === (comboPickId || selectedWardrobeId));
      if (!item) return;
      const key = `ward:${item.id}`;
      if (comboItems.some((c) => c.key === key)) return;
      setComboItems((prev) => [
        ...prev,
        {
          key,
          source: 'wardrobe',
          label: `${item.name} (${item.category})`,
          category: item.category,
          wardrobeItem: item as unknown as Record<string, unknown>,
        },
      ]);
    }
  };

  const handleEvaluate = async () => {
    setLoading(true);
    setError(null);
    try {
      const preferredColors = preferredColorsInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      let body: Record<string, unknown>;
      if (mode === 'catalog') {
        body = {
          productId: selectedProductId,
          occasion,
          style,
          preferredColors,
          weather,
          budgetMax: Number(budgetMax) || undefined,
          profile,
        };
      } else if (mode === 'wardrobe') {
        if (!selectedWardrobeItem) {
          setError('Please add an item to your Digital Wardrobe first or switch to Catalogue Product.');
          setLoading(false);
          return;
        }
        body = {
          wardrobeItem: selectedWardrobeItem,
          occasion,
          style,
          preferredColors,
          weather,
          budgetMax: Number(budgetMax) || undefined,
          profile,
        };
      } else if (mode === 'outfit') {
        if (comboItems.length < 2) {
          setError('Add at least 2 garments to evaluate a full outfit combination.');
          setLoading(false);
          return;
        }
        body = {
          items: comboItems.map((c) =>
            c.productId ? { productId: c.productId } : { wardrobeItem: c.wardrobeItem }
          ),
          occasion,
          style,
          preferredColors,
          weather,
          budgetMax: Number(budgetMax) || undefined,
          profile,
        };
      } else {
        const parsedCustomOccasions = customOccasions
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);
        body = {
          customGarment: {
            name: customName.trim() || 'Custom Garment',
            category: customCategory,
            style: customStyle.trim(),
            colors: customColors.split(',').map((c) => c.trim()).filter(Boolean),
            occasions: parsedCustomOccasions.length > 0 ? parsedCustomOccasions : undefined,
            price: Number(customPrice) || 0,
            fit: customFit.trim() || undefined,
          },
          occasion,
          style,
          preferredColors,
          weather,
          budgetMax: Number(budgetMax) || undefined,
          profile,
        };
      }

      const res = await apiFetch<{ productName: string; breakdown: CompatibilityBreakdown }>(
        '/api/recommendations/compatibility',
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      );
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to calculate compatibility score.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 05 · Transparent Weighted Scoring</p>
        <h1 className="font-editorial text-3xl font-semibold">Clothing Compatibility Score</h1>
        <p className="text-sm text-[#5C5852]">
          Evaluate single garments or complete multi-item outfits using weighted Occasion (30%), Style (25%), Colour (20%), Category (10%), Fit (10%), and Comfort (5%).
        </p>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2 p-1 bg-[#F3F1ED] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setMode('catalog')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'catalog' ? 'bg-white text-[#141413] shadow-sm' : 'text-[#5C5852]'
            }`}
          >
            Catalogue Product
          </button>
          <button
            type="button"
            onClick={() => setMode('wardrobe')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'wardrobe' ? 'bg-white text-[#141413] shadow-sm' : 'text-[#5C5852]'
            }`}
          >
            My Wardrobe ({wardrobe.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('outfit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'outfit' ? 'bg-white text-[#141413] shadow-sm' : 'text-[#5C5852]'
            }`}
          >
            Outfit Combination ({comboItems.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'custom' ? 'bg-white text-[#141413] shadow-sm' : 'text-[#5C5852]'
            }`}
          >
            Custom Garment
          </button>
        </div>

        {mode === 'catalog' ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {selectedCatalogProduct && (
              <GarmentVisual
                imageUrl={selectedCatalogProduct.imageUrl}
                svgSilhouette={selectedCatalogProduct.svgSilhouette || categoryToSilhouette(selectedCatalogProduct.category)}
                name={selectedCatalogProduct.name}
                colors={selectedCatalogProduct.colors}
                className="w-20 h-20 rounded-lg border border-[#E5E0D8] shrink-0"
              />
            )}
            <div className="flex-1 space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Product to Score</label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category} · {p.style} · ₹{p.price.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : mode === 'wardrobe' ? (
          wardrobe.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] text-xs text-[#5C5852]">
              No items in your Digital Wardrobe yet. Add items in Digital Wardrobe or switch to Catalogue Product.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {selectedWardrobeItem && (
                <GarmentVisual
                  imageUrl={selectedWardrobeItem.imageUrl}
                  svgSilhouette={categoryToSilhouette(selectedWardrobeItem.category)}
                  name={selectedWardrobeItem.name}
                  colors={selectedWardrobeItem.colors}
                  className="w-20 h-20 rounded-lg border border-[#E5E0D8] shrink-0"
                />
              )}
              <div className="flex-1 space-y-1.5">
                <label className="block text-xs font-medium text-[#3D3A36]">Wardrobe Item to Score</label>
                <select
                  value={selectedWardrobeId}
                  onChange={(e) => setSelectedWardrobeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
                >
                  {wardrobe.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.category} · {w.style} · {w.colors.join(', ')})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )
        ) : mode === 'outfit' ? (
          <div className="space-y-3 p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8]">
            <div className="text-xs font-medium text-[#3D3A36]">
              Build an Outfit Combination (pick 2 or more pieces from Catalogue or Wardrobe)
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={comboPickType}
                onChange={(e) => {
                  const nextType = e.target.value as 'catalog' | 'wardrobe';
                  setComboPickType(nextType);
                  setComboPickId(nextType === 'catalog' ? products[0]?.id || '' : wardrobe[0]?.id || '');
                }}
                className="px-3 py-2 text-xs bg-white border border-[#D9D3C9] rounded-lg"
              >
                <option value="catalog">From Catalogue</option>
                <option value="wardrobe" disabled={wardrobe.length === 0}>
                  From My Wardrobe ({wardrobe.length})
                </option>
              </select>
              <select
                value={comboPickId}
                onChange={(e) => setComboPickId(e.target.value)}
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#D9D3C9] rounded-lg"
              >
                {comboPickType === 'catalog'
                  ? products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.category} · {p.colors.join('/')})
                      </option>
                    ))
                  : wardrobe.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.category} · {w.colors.join('/')})
                      </option>
                    ))}
              </select>
              <button
                type="button"
                onClick={handleAddToCombo}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#141413] text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Piece</span>
              </button>
            </div>
            {comboItems.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {comboItems.map((ci) => (
                  <span
                    key={ci.key}
                    className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-[#D9D3C9] rounded-lg text-xs"
                  >
                    <span>{ci.label}</span>
                    <button
                      type="button"
                      onClick={() => setComboItems((prev) => prev.filter((x) => x.key !== ci.key))}
                      className="text-[#991B1B] cursor-pointer"
                      aria-label={`Remove ${ci.label}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input type="text" value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Garment name (e.g. Cotton Kurta)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            <select value={customCategory} onChange={(e) => setCustomCategory(e.target.value as GarmentCategory)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={customStyle} onChange={(e) => setCustomStyle(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input type="text" value={customColors} onChange={(e) => setCustomColors(e.target.value)} placeholder="Colors (e.g. Black, Cream)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            <input type="text" value={customOccasions} onChange={(e) => setCustomOccasions(e.target.value)} placeholder="Intended occasions (optional, e.g. College, Casual)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={customFit} onChange={(e) => setCustomFit(e.target.value)} placeholder="Fit (optional)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
              <input type="number" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} placeholder="Price (₹)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Target Occasion</label>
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
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Colours</label>
            <input type="text" value={preferredColorsInput} onChange={(e) => setPreferredColorsInput(e.target.value)} placeholder="e.g. Black, Ivory" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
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
            <label className="block text-xs font-medium text-[#3D3A36]">Budget Cap (₹)</label>
            <input type="number" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleEvaluate}
          className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Calculating...' : mode === 'outfit' ? 'Score Outfit Combination' : 'Calculate Compatibility Score'}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-sm text-[#991B1B]">{error}</div>
      )}

      {result && (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E0D8]">
            <div>
              <div className="text-xs text-[#6E5A44]">Compatibility Evaluation</div>
              <h2 className="font-editorial text-2xl font-semibold mt-0.5">{result.productName}</h2>
              <p className="text-xs text-[#5C5852] mt-1">{result.breakdown.explanation}</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-[#6B665E]">Overall Score</div>
              <div className="text-4xl font-semibold font-mono-num text-[#141413]">
                {result.breakdown.overallScore}
                <span className="text-base text-[#6B665E]">/100</span>
              </div>
            </div>
          </div>

          {/* Highlighted Core Sub-Scores */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] flex items-center justify-between">
              <span className="text-xs font-medium text-[#5C5852]">Occasion Match</span>
              <span className="text-base font-semibold font-mono-num text-[#141413]">
                {result.breakdown.occasionScore ?? '—'}/100
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] flex items-center justify-between">
              <span className="text-xs font-medium text-[#5C5852]">Style Match</span>
              <span className="text-base font-semibold font-mono-num text-[#141413]">
                {result.breakdown.styleScore ?? '—'}/100
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] flex items-center justify-between">
              <span className="text-xs font-medium text-[#5C5852]">Colour Match</span>
              <span className="text-base font-semibold font-mono-num text-[#141413]">
                {result.breakdown.colorScore ?? '—'}/100
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.breakdown.factors.map((f) => (
              <div key={f.name} className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#141413]">{f.name}</span>
                  <span className="text-xs font-mono-num text-[#3D3A36]">
                    {f.score}/100 · Weight {Math.round(f.weight * 100)}% · {f.status}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#E5E0D8] rounded-full overflow-hidden">
                  <div className="h-full bg-[#141413]" style={{ width: `${f.score}%` }} />
                </div>
                <p className="text-xs text-[#5C5852]">{f.detail}</p>
              </div>
            ))}
          </div>

          {result.breakdown.suggestions && result.breakdown.suggestions.length > 0 && (
            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#D9D3C9] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#141413]">
                <Lightbulb className="w-4 h-4 text-[#6E5A44]" />
                <span>Suggestions to Improve Compatibility</span>
              </div>
              <ul className="space-y-1 text-xs text-[#3D3A36] list-disc pl-5">
                {result.breakdown.suggestions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {result.breakdown.missingInformation.length > 0 && (
            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#D9D3C9] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6E5A44]">
                <Info className="w-4 h-4" />
                <span>Missing Information Noted</span>
              </div>
              <ul className="space-y-1 text-xs text-[#5C5852]">
                {result.breakdown.missingInformation.map((m) => (
                  <li key={m} className="flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-[#6E5A44] shrink-0" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-start gap-2 text-xs text-[#5C5852] pt-2 border-t border-[#E5E0D8]">
            <CheckCircle2 className="w-4 h-4 text-[#6E5A44] shrink-0 mt-0.5" />
            <span>{result.breakdown.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
};
