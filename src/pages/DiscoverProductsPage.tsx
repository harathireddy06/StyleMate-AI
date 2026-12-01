import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, ExternalLink, Search, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { GarmentVisual } from '../components/GarmentVisual';
import type { CatalogProduct } from '../types/stylemate';

interface AdapterInfo {
  id: string;
  storeName: string;
  isLiveFeed: boolean;
  description: string;
}

export const DiscoverProductsPage: React.FC = () => {
  const { savedProducts, toggleSaveProduct } = useAuth();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [hasLiveSources, setHasLiveSources] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [clothingType, setClothingType] = useState('All');
  const [style, setStyle] = useState('All');
  const [color, setColor] = useState('All');
  const [store, setStore] = useState('All');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<'relevance' | 'price-asc' | 'price-desc' | 'rating'>('relevance');

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('query', query.trim());
      if (category !== 'All') params.set('category', category);
      if (clothingType !== 'All') params.set('clothingType', clothingType);
      if (style !== 'All') params.set('style', style);
      if (color !== 'All') params.set('color', color);
      if (store !== 'All') params.set('store', store);
      if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
      params.set('sortBy', sortBy);

      const res = await apiFetch<{
        products: CatalogProduct[];
        adapters: AdapterInfo[];
        hasLiveSources: boolean;
      }>(`/api/products?${params.toString()}`);

      setProducts(res.products);
      setAdapters(res.adapters);
      setHasLiveSources(res.hasLiveSources);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load product discovery catalogue.');
    } finally {
      setLoading(false);
    }
  }, [query, category, clothingType, style, color, store, maxPrice, sortBy]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const handleToggleSave = async (p: CatalogProduct) => {
    try {
      await toggleSaveProduct({
        productId: p.id,
        name: p.name,
        brand: p.brand,
        storeName: p.storeName,
        price: p.price,
        currency: p.currency,
        productUrl: p.productUrl,
        imageUrl: p.imageUrl || undefined,
        category: p.category,
        isDemoData: p.isDemoData,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update saved items.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Multi-Store Product Discovery</p>
        <h1 className="font-editorial text-3xl font-semibold">Discover Products</h1>
        <p className="text-sm text-[#5C5852]">
          Search and filter deduplicated clothing across modular store adapters.{' '}
          {!hasLiveSources && (
            <span className="font-medium text-[#141413]">
              Live affiliate feeds are not connected yet—items below are clearly labelled Sample Catalogue data.
            </span>
          )}
        </p>
      </div>

      {/* Store Adapters Summary */}
      {adapters.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {adapters.map((a) => (
            <div key={a.id} className="bg-white border border-[#E5E0D8] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#141413]">{a.storeName}</span>
                <span className="text-[11px] font-mono-num text-[#6E5A44]">
                  {a.isLiveFeed ? 'Live Feed' : 'Sample Data'}
                </span>
              </div>
              <p className="text-xs text-[#5C5852]">{a.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#6B665E] absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search garment, brand, color..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Categories</option>
          <option value="Top">Top</option>
          <option value="Bottom">Bottom</option>
          <option value="Dress / Ethnic">Dress / Ethnic</option>
          <option value="Outerwear">Outerwear</option>
          <option value="Footwear">Footwear</option>
          <option value="Accessory">Accessory</option>
        </select>
        <select value={clothingType} onChange={(e) => setClothingType(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Garment Types</option>
          <option value="Shirts">Shirts</option>
          <option value="T-Shirts">T-Shirts</option>
          <option value="Blouse">Blouses</option>
          <option value="Jeans">Jeans</option>
          <option value="Trousers">Trousers &amp; Chinos</option>
          <option value="Skirts">Skirts</option>
          <option value="Dresses">Dresses &amp; Jumpsuits</option>
          <option value="Kurtas">Kurtas &amp; Anarkalis</option>
          <option value="Sarees">Sarees</option>
          <option value="Footwear">Footwear</option>
          <option value="Outerwear">Outerwear</option>
          <option value="Accessory">Accessories</option>
        </select>
        <select value={style} onChange={(e) => setStyle(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Styles</option>
          <option value="Minimalist">Minimalist</option>
          <option value="Casual">Casual</option>
          <option value="Formal">Formal</option>
          <option value="Traditional">Traditional</option>
          <option value="Streetwear">Streetwear</option>
          <option value="Smart Casual">Smart Casual</option>
        </select>
        <select value={color} onChange={(e) => setColor(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Colors</option>
          <option value="Ivory">Ivory / Cream</option>
          <option value="Beige">Beige / Sand</option>
          <option value="Black">Black / Charcoal</option>
          <option value="Navy">Navy / Indigo</option>
          <option value="Emerald">Emerald / Sage</option>
          <option value="Burgundy">Burgundy / Maroon</option>
          <option value="Brown">Brown / Tan</option>
        </select>
        <input
          type="number"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Max ₹"
          className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num"
        />
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'relevance' | 'price-asc' | 'price-desc' | 'rating')}
          className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
        >
          <option value="relevance">Sort: Relevance</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
          <option value="rating">Highest Rated</option>
        </select>
      </div>

      {adapters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStore('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              store === 'All' ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]' : 'bg-white text-[#5C5852] border-[#D9D3C9]'
            }`}
          >
            All Sources
          </button>
          {adapters.map((a) => (
            <button
              type="button"
              key={a.id}
              onClick={() => setStore(a.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                store === a.id ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]' : 'bg-white text-[#5C5852] border-[#D9D3C9]'
              }`}
            >
              {a.storeName}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-sm text-[#991B1B]">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 bg-[#F3F1ED] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-10 text-center text-sm text-[#5C5852]">
          No catalogue products matched your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {products.map((p) => {
            const isSaved = savedProducts.some((sp) => sp.productId === p.id);
            return (
              <div key={p.id} className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden flex flex-col justify-between group">
                <div>
                  <GarmentVisual
                    imageUrl={p.imageUrl}
                    svgSilhouette={p.svgSilhouette}
                    name={p.name}
                    colors={p.colors}
                    className="w-full h-48"
                  />
                  <div className="p-4 space-y-1.5">
                    <div className="text-[11px] text-[#6B665E]">
                      {p.brand} · {p.clothingType} · {p.colors.slice(0, 2).join('/')}
                    </div>
                    <h3 className="text-sm font-semibold text-[#141413] line-clamp-2">{p.name}</h3>
                    {p.description && (
                      <p className="text-[11px] text-[#5C5852] line-clamp-2 leading-relaxed">{p.description}</p>
                    )}
                    <div className="text-[11px] text-[#6E5A44] truncate">{p.storeName}</div>
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-mono-num font-semibold text-[#141413]">
                          ₹{p.price.toLocaleString('en-IN')}
                        </span>
                        {p.originalPrice && (
                          <span className="text-xs font-mono-num text-[#6B665E] line-through">
                            ₹{p.originalPrice.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      {p.rating && (
                        <span className="inline-flex items-center gap-1 text-xs font-mono-num text-[#3D3A36]">
                          <Star className="w-3 h-3 fill-[#6E5A44] text-[#6E5A44]" />
                          {p.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6B665E]">
                      Sizes: {p.availableSizes.join(', ')}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-[#E5E0D8] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleSave(p)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                      isSaved ? 'text-[#141413]' : 'text-[#5C5852] hover:text-[#141413]'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#141413]' : ''}`} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                  <a
                    href={p.productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#6E5A44] hover:text-[#141413]"
                  >
                    <span>Open Store</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
