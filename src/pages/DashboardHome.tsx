import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import { GarmentVisual } from '../components/GarmentVisual';
import type { AppPage, CatalogProduct } from '../types/stylemate';

interface DashboardHomeProps {
  onNavigate: (page: AppPage) => void;
}

const FEATURE_SHORTCUTS: Array<{ page: AppPage; title: string; subtitle: string }> = [
  { page: 'outfit-generator', title: 'AI Outfit Generator', subtitle: 'Occasion, weather & budget outfits' },
  { page: 'virtual-try-on', title: 'Virtual Try-On', subtitle: 'fal.ai visual approximation preview' },
  { page: 'digital-wardrobe', title: 'Digital Wardrobe', subtitle: 'Manage clothes you already own' },
  { page: 'style-existing', title: 'Style Existing Clothes', subtitle: 'Zero-purchase closet combinations' },
  { page: 'compatibility-score', title: 'Compatibility Score', subtitle: '6-factor transparent breakdown' },
  { page: 'color-analysis', title: 'Personal Color Analysis', subtitle: 'Lighting-aware palette analyzer' },
  { page: 'fashion-chatbot', title: 'AI Fashion Chatbot', subtitle: 'Natural-language personal stylist' },
  { page: 'budget-planner', title: 'Budget Outfit Planner', subtitle: 'Strict total-cost outfit builds' },
  { page: 'occasion-look', title: 'Occasion Complete Look', subtitle: 'College, office, wedding & more' },
  { page: 'review-summarizer', title: 'Review Summarizer', subtitle: 'Fabric, comfort & sizing warnings' },
];

export const DashboardHome: React.FC<DashboardHomeProps> = ({ onNavigate }) => {
  const { profile, wardrobe, savedOutfits, savedProducts } = useAuth();
  const [recommendedProducts, setRecommendedProducts] = useState<CatalogProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ products: CatalogProduct[] }>('/api/products?sortBy=rating')
      .then((res) => {
        if (active) {
          setRecommendedProducts(res.products.slice(0, 4));
        }
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Compute real profile completion percentage
  const checkpoints = [
    Boolean(profile?.displayName),
    Boolean(profile?.preferredStyles && profile.preferredStyles.length > 0),
    Boolean(profile?.preferredColors && profile.preferredColors.length > 0),
    Boolean(profile?.budgetMax),
    Boolean(profile?.clothingSizes?.top || profile?.clothingSizes?.bottom),
    Boolean(profile?.measurements?.heightCm || profile?.measurements?.chestCm),
    Boolean(profile?.colorProfile?.season),
    wardrobe.length > 0,
  ];
  const completionPct = Math.round((checkpoints.filter(Boolean).length / checkpoints.length) * 100);

  return (
    <div className="space-y-10">
      {/* Welcome & Profile Summary */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#6E5A44]">Personal Style Studio</p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
            Welcome back, {profile?.displayName || 'StyleMate Member'}
          </h1>
          <p className="text-sm text-[#5C5852]">
            {profile?.preferredStyles?.length
              ? `Styles: ${profile.preferredStyles.join(' · ')}`
              : 'Add your preferred styles in My Profile'}
            {' · '}
            {profile?.colorProfile?.season
              ? `Color Palette: ${profile.colorProfile.season}`
              : 'Color Analysis pending'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 shrink-0">
          <div>
            <div className="text-xs text-[#6B665E]">Profile Completion</div>
            <div className="text-2xl font-semibold font-mono-num text-[#141413]">{completionPct}%</div>
          </div>
          <div className="h-10 w-px bg-[#E5E0D8]" />
          <div>
            <div className="text-xs text-[#6B665E]">Target Budget Cap</div>
            <div className="text-2xl font-semibold font-mono-num text-[#141413]">
              ₹{(profile?.budgetMax ?? 5000).toLocaleString('en-IN')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('outfit-generator')}
            className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Generate Today&apos;s Outfit
          </button>
        </div>
      </div>

      {/* Overview Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('digital-wardrobe')}
          className="bg-white border border-[#E5E0D8] rounded-xl p-5 text-left hover:border-[#141413] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6B665E]">Digital Wardrobe</div>
          <div className="mt-1 text-2xl font-semibold font-mono-num">{wardrobe.length} items</div>
          <div className="mt-2 text-xs text-[#6E5A44]">Open closet &rarr;</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('outfit-generator')}
          className="bg-white border border-[#E5E0D8] rounded-xl p-5 text-left hover:border-[#141413] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6B665E]">Saved Outfits</div>
          <div className="mt-1 text-2xl font-semibold font-mono-num">{savedOutfits.length} looks</div>
          <div className="mt-2 text-xs text-[#6E5A44]">View looks &rarr;</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('discover-products')}
          className="bg-white border border-[#E5E0D8] rounded-xl p-5 text-left hover:border-[#141413] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6B665E]">Saved Products</div>
          <div className="mt-1 text-2xl font-semibold font-mono-num">{savedProducts.length} saved</div>
          <div className="mt-2 text-xs text-[#6E5A44]">Browse catalogue &rarr;</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="bg-white border border-[#E5E0D8] rounded-xl p-5 text-left hover:border-[#141413] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6B665E]">Color Profile</div>
          <div className="mt-1 text-lg font-semibold truncate">
            {profile?.colorProfile?.season || 'Not Analyzed'}
          </div>
          <div className="mt-2 text-xs text-[#6E5A44]">Review profile &rarr;</div>
        </button>
      </div>

      {/* Quick Access to All 10 Features */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-semibold">All Styling Tools</h2>
          <button
            type="button"
            onClick={() => onNavigate('discover-products')}
            className="text-xs font-medium text-[#6E5A44] hover:text-[#141413] cursor-pointer"
          >
            Open Product Discovery &rarr;
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {FEATURE_SHORTCUTS.map((feat) => (
            <button
              type="button"
              key={feat.page}
              onClick={() => onNavigate(feat.page)}
              className="bg-white border border-[#E5E0D8] rounded-xl p-4 text-left hover:border-[#141413] transition-colors flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-[#141413]">{feat.title}</div>
                <div className="text-xs text-[#5C5852] mt-1">{feat.subtitle}</div>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-medium text-[#6E5A44]">
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Saved Outfits Preview + Recommended Sample Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-editorial text-2xl font-semibold">Your Saved Outfits</h2>
          {savedOutfits.length === 0 ? (
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-3">
              <p className="text-sm text-[#5C5852]">
                No saved outfits yet. Generate your first look using the AI Outfit Generator or Style My Existing Clothes.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('outfit-generator')}
                className="px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
              >
                Create First Outfit
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {savedOutfits.slice(0, 3).map((outfit) => (
                <div key={outfit.id} className="bg-white border border-[#E5E0D8] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#141413] truncate">{outfit.title}</h3>
                    <span className="text-xs font-mono-num text-[#6E5A44] shrink-0">
                      {outfit.compatibilityScore}/100
                    </span>
                  </div>
                  <div className="text-xs text-[#5C5852]">
                    {outfit.occasion} · {outfit.items.length} pieces · ₹{outfit.totalCost.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold">Recommended Catalogue Pieces</h2>
            <span className="text-xs text-[#6B665E]">Demonstration Sample Catalogue</span>
          </div>

          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-60 bg-[#F3F1ED] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {recommendedProducts.map((p) => (
                <div key={p.id} className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden group">
                  <GarmentVisual
                    imageUrl={p.imageUrl}
                    svgSilhouette={p.svgSilhouette}
                    name={p.name}
                    colors={p.colors}
                    className="w-full h-44"
                  />
                  <div className="p-4 space-y-1.5">
                    <div className="text-xs text-[#6B665E]">
                      {p.brand} · {p.category}
                    </div>
                    <div className="text-sm font-semibold text-[#141413] truncate">{p.name}</div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-sm font-mono-num font-semibold">
                        ₹{p.price.toLocaleString('en-IN')}
                      </span>
                      <a
                        href={p.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#6E5A44] hover:text-[#141413]"
                      >
                        <span>View Store</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
